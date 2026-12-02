// src/app/api/admin/albums/route.ts
//
// POST multipart/form-data — 관리자(로그인 + profiles.role = admin)만
//   cover: File (새 앨범은 필수, 이미 있는 slug 를 고칠 때는 생략하면 기존 커버 유지)
//   payload: JSON string (아래 shape)

import { processCover } from "@/lib/admin/cover";
import { adminGuard, serviceClient } from "@/lib/admin/auth";
import { revalidateAlbum } from "@/lib/revalidateAlbum";
import { slugify } from "@/lib/slug";

export const runtime = "nodejs";

const supabase = serviceClient();

// side 로 disc 추정: A,B -> 1 / C,D -> 2 / E,F -> 3 ...
const discFromSide = (side: string) =>
  Math.floor((side.charCodeAt(0) - 65) / 2) + 1;

const YT_ID = /^[A-Za-z0-9_-]+$/;

// slug 에 들어가면 안 되는 빈칸: 공백 · 탭 · 줄바꿈(\s) + 눈에 안 보이는 폭 0 문자
const SPACE = "[\\s\\u200B-\\u200D\\u2060\\uFEFF]";
const EDGE_SPACE = new RegExp(`^${SPACE}+|${SPACE}+$`, "g");
const INNER_SPACE = new RegExp(SPACE);

// 플레이리스트 링크를 넣어도 list= 값만 뽑아낸다
// https://www.youtube.com/watch?v=xxx&list=OLAK5uy_...&index=2 → OLAK5uy_...
function toPlaylistId(value?: string | null) {
  if (!value) return null;
  const v = value.trim();
  try {
    return new URL(v).searchParams.get("list");
  } catch {
    return YT_ID.test(v) ? v : null;
  }
}

// 영상 링크를 넣어도 영상 ID만 뽑아낸다
// https://www.youtube.com/watch?v=xxx / https://youtu.be/xxx → xxx
function toVideoId(value?: string | null) {
  if (!value) return null;
  const v = value.trim();
  try {
    const url = new URL(v);
    if (url.hostname === "youtu.be") return url.pathname.slice(1) || null;
    return url.searchParams.get("v");
  } catch {
    return YT_ID.test(v) ? v : null;
  }
}

async function upsertArtist(rawName: string) {
  const name = String(rawName ?? "").trim();
  const slug = slugify(name);
  // 슬러그가 비면 서로 다른 아티스트가 한 줄로 합쳐지므로 저장하지 않는다
  if (!slug) throw new Error(`Couldn’t make a slug for artist “${name}”. Use letters, numbers or Hangul.`);
  const { data, error } = await supabase
    .from("artists")
    .upsert({ slug, name }, { onConflict: "slug" })
    .select("id")
    .single();
  if (error) throw new Error(`Couldn’t save artist (${name}): ${error.message}`);
  return data.id as string;
}

export async function POST(req: Request) {
  try {
    const denied = await adminGuard();
    if (denied) return denied;
    const form = await req.formData();

    const payload = JSON.parse(String(form.get("payload") ?? "{}"));
    const cover = form.get("cover");

    // slug 는 그대로 페이지 주소가 됨 → 앞뒤에 딸려 온 공백 · 탭 · 줄바꿈(붙여 넣을 때 생김)은 잘라내고, 가운데에 있으면 거절
    //  (2026-12-02: 끝에 탭이 붙은 slug 가 저장되어 그 앨범 페이지가 열리지 않았음)
    payload.slug = String(payload.slug ?? "").replace(EDGE_SPACE, "");
    if (!payload.slug || !payload.title || !payload.artists?.length) {
      return Response.json(
        { error: "Slug, title and artist are required." },
        { status: 400 },
      );
    }
    if (INNER_SPACE.test(payload.slug)) {
      return Response.json(
        { error: `The slug “${payload.slug}” has a space in it. Use hyphens instead, like “artist-album-title”.` },
        { status: 400 },
      );
    }
    // 앨범을 저장하기 전에 막는다 (뒤에서 실패하면 앨범만 반쯤 저장됨)
    const badArtist = payload.artists.find((n: string) => !slugify(String(n ?? "")));
    if (badArtist !== undefined) {
      return Response.json(
        { error: `Check the artist name “${badArtist}”. Use letters, numbers or Hangul.` },
        { status: 400 },
      );
    }
    let coverFile: File | null = cover instanceof File && cover.size > 0 ? cover : null;
    // 요청자가 올린 커버로 등록 (request-covers 버킷에서 가져옴)
    if (!coverFile && payload.requestCoverPath) {
      const { data: blob, error: dlErr } = await supabase.storage.from("request-covers").download(String(payload.requestCoverPath));
      if (dlErr || !blob) return Response.json({ error: "Couldn’t load the cover attached to the request. Please upload one." }, { status: 400 });
      coverFile = new File([await blob.arrayBuffer()], "request-cover", { type: blob.type || "image/jpeg" });
    }
    const hasCover = !!coverFile;
    const { data: existing } = await supabase
      .from("albums").select("id, status").eq("slug", payload.slug).maybeSingle();
    if (!hasCover && !existing) {
      return Response.json(
        { error: "Choose a cover image." },
        { status: 400 },
      );
    }

    const releaseDate: string | null = payload.releaseDate || null;
    const releaseYear = releaseDate
      ? Number(releaseDate.slice(0, 4))
      : Number(payload.releaseYear);
    if (!releaseYear) {
      return Response.json(
        { error: "Release year is required." },
        { status: 400 },
      );
    }

    // 링크 형태가 잘못됐으면 커버를 올리기 전에 막는다
    const playlistId = toPlaylistId(payload.youtubePlaylistId);
    if (payload.youtubePlaylistId && !playlistId) {
      return Response.json(
        { error: "Check the YouTube playlist link or ID." },
        { status: 400 },
      );
    }

    // 커버를 새로 올렸을 때만 이미지 처리 (수정에서 생략하면 기존 커버·대표색 유지)
    const image = coverFile ? await processCover(supabase, coverFile, payload.slug) : {};

    const { data: row, error } = await supabase
      .from("albums")
      .upsert(
        {
          slug: payload.slug,
          title: payload.title,
          release_date: releaseDate,
          release_year: releaseYear,
          format: payload.format || "LP",
          rpm: payload.rpm ?? 33,
          label: payload.label || null,
          catalog_no: payload.catalogNo || null,
          is_reissue: !!payload.isReissue,
          description: payload.description || null,
          youtube_playlist_id: playlistId,
          status: payload.status || existing?.status || "published",
          ...image,
        },
        { onConflict: "slug" },
      )
      .select("id")
      .single();
    if (error) throw new Error(`Couldn’t save the album: ${error.message}`);

    const albumId = row.id as string;

    // 아티스트
    const artistIds: string[] = [];
    for (const name of payload.artists)
      artistIds.push(await upsertArtist(name));

    await supabase.from("album_artists").delete().eq("album_id", albumId);
    await supabase.from("album_artists").insert(
      artistIds.map((id, i) => ({
        album_id: albumId,
        artist_id: id,
        position: i,
      })),
    );

    // 장르
    await supabase.from("album_genres").delete().eq("album_id", albumId);
    if (payload.genres?.length) {
      const { data: genres } = await supabase
        .from("genres")
        .select("id, slug")
        .in("slug", payload.genres);
      if (genres?.length) {
        await supabase
          .from("album_genres")
          .insert(genres.map((g) => ({ album_id: albumId, genre_id: g.id })));
      }
    }

    // 트랙 — side 안에서 순서대로 side_position 부여
    await supabase.from("tracks").delete().eq("album_id", albumId);
    if (payload.tracks?.length) {
      const counter: Record<string, number> = {};
      const rows = payload.tracks.map((t: any) => {
        const disc = t.disc ?? discFromSide(t.side);
        const key = `${disc}-${t.side}`;
        counter[key] = (counter[key] ?? 0) + 1;
        return {
          album_id: albumId,
          disc_no: disc,
          side: t.side,
          side_position: counter[key],
          title: t.title,
          duration_sec: t.duration ?? null,
          youtube_video_id: toVideoId(t.youtubeId),
        };
      });
      const { error: tErr } = await supabase.from("tracks").insert(rows);
      if (tErr) throw new Error(`Couldn’t save tracks: ${tErr.message}`);
    }

    revalidateAlbum(payload.slug);
    return Response.json({
      ok: true,
      id: albumId,
      slug: payload.slug,
      coverColor: (image as { cover_color?: string }).cover_color ?? null,
      trackCount: payload.tracks?.length ?? 0,
    });
  } catch (e: any) {
    return Response.json(
      { error: e.message ?? "Unknown error" },
      { status: 500 },
    );
  }
}
