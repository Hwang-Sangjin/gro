// src/lib/albums.js
// 서버 컴포넌트와 클라이언트 컴포넌트가 같이 쓰는 앨범 조회 함수

export const PAGE_SIZE = 24;

const STORAGE_BASE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/album-covers`;

export function coverUrl(path) {
  return path ? `${STORAGE_BASE}/${path}` : null;
}

// 무작위 순서용 seed — Digging 에 들어올 때마다 새로 만들어 순서가 매번 달라짐
export const newShuffleSeed = () => Math.random().toString(36).slice(2, 10);

// created_at · release_year: 카드 NEW IN 스티커와 캡션의 연도용 (2026-11-20)
const CARD_COLUMNS = "id, slug, title, artist_names, thumb_path, cover_color, created_at, release_year";

// 새로 들어온 판 (NEW IN): 들어온 지 NEW_DAYS 안 — 카드 스티커 · Digging 의 "New in" 탭 · Crate 표시가 같은 기준
export const NEW_DAYS = 14;   // (2026-11-27 45 → 14: 판을 매일 올리게 되어 New in 이 너무 커짐. 이 값 한 곳만 바꾸면 됨)
const newSince = () => new Date(Date.now() - NEW_DAYS * 864e5).toISOString();
// Digging 의 한 묶음과 같은 모양으로 돌려줌 (최근 들어온 순 · 더 받을 것 없음)
export async function fetchNewIn(supabase) {
  const { data, error } = await supabase.from("albums").select(CARD_COLUMNS)
    .eq("status", "published").gte("created_at", newSince()).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(60);
  if (error) throw error;
  return { items: data ?? [], hasMore: false, cursor: null, seed: null };
}
export async function countNewIn(supabase) {
  const { count, error } = await supabase.from("albums").select("id", { count: "exact", head: true }).eq("status", "published").gte("created_at", newSince());
  if (error) throw error;
  return count ?? 0;
}

// 앨범 상세 아래 "Keep digging" 에 걸 판: 같은 아티스트 먼저(최대 RELATED_ARTIST 장), 나머지는 같은 장르에서
//  - 고르는 순서를 이 앨범의 slug 로 섞음 → 앨범마다 다른 판이 걸려 모든 판이 골고루 링크되고, 같은 앨범에서는 늘 같은 판 (페이지 캐시 · 검색엔진에 그대로)
//  - 장르가 둘이면 번갈아 가며 고름
//  - 못 읽으면 빈 목록 (구역만 안 나옴, 앨범 페이지는 그대로)
export const RELATED_COUNT = 4;
const RELATED_ARTIST = 2;
// 문자열 → 숫자 (FNV-1a). 같은 글자면 늘 같은 값
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export async function fetchRelatedAlbums(supabase, { id, slug, artistNames, genreIds = [] }) {
  const sameArtist = artistNames && !/^various artists$/i.test(artistNames.trim());   // 편집 음반끼리는 같은 아티스트가 아님
  const [artist, ...genres] = await Promise.all([
    sameArtist
      ? supabase.from("albums").select(CARD_COLUMNS).eq("status", "published").eq("artist_names", artistNames).neq("id", id).limit(24)
      : { data: [] },
    // 자기 자신 + 아티스트 쪽에서 이미 고른 판이 섞여 올 수 있어 넉넉히
    ...genreIds.slice(0, 3).map((g) => supabase.rpc("digging_shuffle", { p_seed: slug, p_offset: 0, p_genre_id: String(g), p_limit: RELATED_COUNT + RELATED_ARTIST + 1 }).select(CARD_COLUMNS)),
  ].map((q) => Promise.resolve(q).then((r) => r.data ?? [], () => [])));
  const picked = artist.sort((a, b) => hash(slug + a.slug) - hash(slug + b.slug)).slice(0, RELATED_ARTIST);
  const seen = new Set([id, ...picked.map((a) => a.id)]);
  for (let i = 0; picked.length < RELATED_COUNT && genres.some((list) => i < list.length); i++) {
    for (const list of genres) {
      const a = list[i];
      if (!a || seen.has(a.id) || picked.length >= RELATED_COUNT) continue;
      seen.add(a.id); picked.push(a);
    }
  }
  return picked;
}

// Digging 의 정렬 (2026-11-22): 기본은 섞은 순서(shuffle). 나머지는 표에서 바로 순서대로 읽음 (fetchSortedPage)
export const DIGGING_SORTS = [
  { key: "shuffle", name: "Shuffled" },
  { key: "new", name: "Newest in" },
  { key: "year", name: "Release year" },
  { key: "artist", name: "Artist A–Z" },
];
// 정렬된 한 묶음: fetchDiggingPage 와 같은 모양 (cursor = 몇 개째부터) + sort (DiggingGrid 가 다음 묶음을 같은 순서로 받으려고)
export async function fetchSortedPage(supabase, { sort, cursor = null, genreId = null } = {}) {
  const from = typeof cursor === "number" ? cursor : 0;
  let q = supabase.from("albums").select(genreId == null ? CARD_COLUMNS : `${CARD_COLUMNS}, album_genres!inner(genre_id)`).eq("status", "published");
  if (genreId != null) q = q.eq("album_genres.genre_id", genreId);
  if (sort === "new") q = q.order("created_at", { ascending: false });
  else if (sort === "year") q = q.order("release_year", { ascending: false, nullsFirst: false }).order("title");
  else q = q.order("artist_names").order("title");
  const { data, error } = await q.order("id").range(from, from + PAGE_SIZE);   // PAGE_SIZE + 1 개 (다음 묶음이 있는지 보려고)
  if (error) throw error;
  const hasMore = data.length > PAGE_SIZE;
  const items = (hasMore ? data.slice(0, PAGE_SIZE) : data).map(({ album_genres, ...a }) => a);
  return { items, hasMore, cursor: from + items.length, seed: null, sort };
}

// PAGE_SIZE + 1 개를 요청해서 "다음 페이지가 있는지" 를 판단한다
// - seed 가 있으면 무작위 순서(digging_shuffle, cursor = 몇 개째부터)
// - 그 함수가 아직 DB 에 없으면 예전 순서(digging_page, cursor = 날짜·id)로 자동 전환 → 결과의 seed 가 null
export async function fetchDiggingPage(
  supabase,
  { cursor = null, genreId = null, seed = null } = {},
) {
  if (seed) {
    const offset = typeof cursor === "number" ? cursor : 0;
    const { data, error } = await supabase.rpc("digging_shuffle", {
      p_seed: seed,
      p_offset: offset,
      p_genre_id: genreId == null ? null : String(genreId),
      p_limit: PAGE_SIZE + 1,
    }).select(CARD_COLUMNS);
    if (!error) {
      const hasMore = data.length > PAGE_SIZE;
      const items = hasMore ? data.slice(0, PAGE_SIZE) : data;
      return { items, hasMore, cursor: offset + items.length, seed };
    }
    // PGRST202 = 함수가 없음 (SQL 을 아직 실행하지 않음) → 예전 순서로
    if (error.code !== "PGRST202") throw error;
  }

  const { data, error } = await supabase.rpc("digging_page", {
    p_cursor_date: cursor?.date ?? null,
    p_cursor_id: cursor?.id ?? null,
    p_genre_id: genreId,
    p_limit: PAGE_SIZE + 1,
  });

  if (error) throw error;

  const hasMore = data.length > PAGE_SIZE;
  const items = hasMore ? data.slice(0, PAGE_SIZE) : data;
  const last = items.at(-1);

  return {
    items,
    hasMore,
    cursor: last ? { date: last.sort_date, id: last.id } : null,
    seed: null,
  };
}
