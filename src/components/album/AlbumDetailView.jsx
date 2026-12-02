"use client";
import { SLEEVE_DEPTH, sleeveColors } from "./sleeveDepth";

import { useCallback, useEffect, useRef, useState } from "react";
import { useIntro } from "@/components/intro/intro-context";
import YouTubeAlbumPlayer from "./YouTubeAlbumPlayer";
import ShelfButtons from "./ShelfButtons";
import AlbumBackLink from "@/components/albums/AlbumBackLink";
import AlbumGrid from "@/components/albums/AlbumGrid";
import Link from "next/link";
import { getAlbumTheme, getFooterPalette } from "@/lib/album-theme";
import { isNeutral, roomColor } from "@/components/albums/crate/listenPalette";
import { sampleAccent } from "./AlbumGrainient";
import PageShell from "@/components/layout/PageShell";
import SiteFooter from "@/components/layout/SiteFooter";
import dynamic from "next/dynamic";
import { setNowSpinning } from "@/lib/nowSpinning";

// 판 · 배경은 Listen 보기와 같은 것 (2026-11-30 사용자 요청. 그 전: 잉크 드로잉 판 AlbumVinyl · 흐르는 그라디언트 AlbumGrainient)
const AlbumRecord = dynamic(() => import("./AlbumRecord"), { ssr: false });
const DISC_SWAP_MS = 650; // LP 교체: 판이 슬리브로 들어가는 시간
const ListenFluid = dynamic(() => import("@/components/albums/crate/ListenFluid"), { ssr: false });

// ── 등장 애니메이션 (커버 이동 전환이 끝난 뒤 show) ──
const EASE = "ease-[cubic-bezier(.22,1,.36,1)]";
// 글자가 마스크 아래에서 올라옴 (Home 제목과 같은 방식)
function Rise({ show, delay = 0, className = "", children }) {
  return (
    <span className={`block overflow-y-clip pb-[.1em] ${className}`}>
      <span data-show={show} style={{ transitionDelay: show ? `${delay}ms` : "0ms" }}
        className={`block transition-transform duration-[1100ms] ${EASE} data-[show=false]:translate-y-[110%] motion-reduce:transition-none motion-reduce:data-[show=false]:translate-y-0`}>
        {children}
      </span>
    </span>
  );
}
// 살짝 떠오르며 나타남
function Fade({ show, delay = 0, className = "", children }) {
  return (
    <div data-show={show} style={{ transitionDelay: show ? `${delay}ms` : "0ms" }}
      className={`transition-[opacity,translate] duration-[900ms] ${EASE} data-[show=false]:translate-y-4 data-[show=false]:opacity-0 motion-reduce:transition-none motion-reduce:data-[show=false]:translate-y-0 ${className}`}>
      {children}
    </div>
  );
}
const duration = sec => sec == null ? "—" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

// Presentational only: complete URLs and camelCase props come from the page.
// related: 아래 "Keep digging" 에 걸 판 (카드 한 장의 칸 그대로: lib/albums fetchRelatedAlbums)
export default function AlbumDetailView({ album, related = [] }) {
  const art = useRef(null);
  const { done } = useIntro();
  const [discReady, setDiscReady] = useState(false);
  useEffect(() => {
    setDiscReady(false);
    if (!done) return;
    let frame = 0;
    let settleFrame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(settleFrame);
      const d = document.documentElement.dataset;
      // 크레이트는 착지(crate:land)한 순간부터 판을 꺼내기 시작
      if ((d.crateTransition === "true" && d.crateLanded !== "true") || d.albumTransition === "true") return;
      frame = requestAnimationFrame(() => {
        settleFrame = requestAnimationFrame(() => setDiscReady(true));
      });
    };
    const observer = new MutationObserver(check);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-crate-transition", "data-crate-landed", "data-album-transition"] });
    check();
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(settleFrame); observer.disconnect(); };
  }, [done, album.slug]);
  // 커버와 판은 따로 움직임: 마우스가 올라간 쪽만 자기 중심 기준(-1…1)으로 기울고, 다른 쪽은 평평하게 돌아감
  // 판은 둥근 판 위(반지름 안)에 있을 때만 — 네모 칸의 빈 모서리에선 반응하지 않음
  const coverBox = useRef(null);
  const discBox = useRef(null);
  const lean = useRef({ x: 0, y: 0 });
  const along = (el, event) => {
    const box = el.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * 2 - 1, (event.clientY - box.top) / box.height * 2 - 1];
  };
  const setCover = (x, y) => {
    art.current?.style.setProperty("--cover-rx", `${-y * 7}deg`);
    art.current?.style.setProperty("--cover-ry", `${x * 7}deg`);
  };
  // light: 커서가 판 위 (예전 잉크 판의 커서 조명용 — 지금 판은 쓰지 않음)
  const setDisc = (x, y, light = false) => {
    if (lean.current.x === x && lean.current.y === y && lean.current.light === light) return;
    lean.current.x = x; lean.current.y = y; lean.current.light = light;
    lean.current.wake?.();
  };
  function tilt(event) {
    if (event.pointerType === "touch" || !discReady || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const onCover = coverBox.current?.contains(event.target);
    if (onCover) { const [x, y] = along(coverBox.current, event); setCover(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))); }
    else setCover(0, 0);
    const [dx, dy] = discBox.current && !onCover ? along(discBox.current, event) : [9, 9];
    if (Math.hypot(dx, dy) <= 1) setDisc(dx, dy, true); else setDisc(0, 0);
  }
  function resetTilt() { setCover(0, 0); setDisc(0, 0); }
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [track, setTrack] = useState(null);   // 재생목록에서 몇 번째 곡인지 (배경이 곡이 바뀌는 순간 한 번 퍼짐)
  // 판의 자리 (화면 px): 재생 중에는 배경의 흐름이 판 둘레에서 흘러나옴
  const discSource = useCallback(() => {
    const box = discBox.current?.getBoundingClientRect();
    return box?.width ? { x: box.left + box.width / 2, y: box.top + box.height / 2, r: box.width * 0.48 } : null;
  }, []);
  // 재생 중이면 헤더에 "Now spinning — 앨범" 표시. 페이지를 떠나도 재생은 멈추므로 언마운트 때 지움
  useEffect(() => {
    setNowSpinning(playing ? { slug: album.slug, title: album.title, artist: album.artistNames } : null);
  }, [playing, album.slug, album.title, album.artistNames]);
  useEffect(() => () => setNowSpinning(null), []);
  const [selectedSide, setSelectedSide] = useState(null);
  const [sidePicked, setSidePicked] = useState(false); // 첫 등장 이후 사이드를 바꿨는지 (트랙 행 지연 계산용)
  const sides = [...new Set((album.tracks || []).map(track => `${track.discNo}:${track.side}`))];
  const activeSide = sides.includes(selectedSide) ? selectedSide : sides[0];
  const visibleTracks = (album.tracks || []).filter(track => `${track.discNo}:${track.side}` === activeSide);
  // 사이드 → 판 상태. 같은 LP 안에서 몇 번째 면인지로 앞(0)/뒤(1)
  const activeDisc = activeSide?.split(":")[0] ?? null;
  const activeFace = activeSide ? Math.max(0, sides.filter(side => side.split(":")[0] === activeDisc).indexOf(activeSide)) % 2 : 0;
  // 화면의 판: 같은 LP면 바로 face만 바꿔 뒤집고, 다른 LP면 슬리브에 넣었다가(swapping) 가려진 순간 바꿔 다시 꺼냄
  const [shownDisc, setShownDisc] = useState({ disc: activeDisc, face: activeFace, snap: true });
  const [swapping, setSwapping] = useState(false);
  useEffect(() => {
    if (shownDisc.disc === activeDisc) {
      setSwapping(false);
      if (shownDisc.face !== activeFace) setShownDisc({ disc: activeDisc, face: activeFace, snap: false });
      return;
    }
    setSwapping(true);
    const swap = setTimeout(() => setShownDisc({ disc: activeDisc, face: activeFace, snap: true }), DISC_SWAP_MS);
    return () => clearTimeout(swap);
  }, [activeDisc, activeFace, shownDisc.disc, shownDisc.face]);
  // 바탕색: Listen 보기와 같은 색 규칙 (listenPalette.roomColor — 밝기 · 채도 한계, 브랜드 톤, 무채색 커버는 커버 그림의 강조색에서 색상을 빌림)
  const [accent, setAccent] = useState(null);
  useEffect(() => {
    setAccent(null);
    if (!isNeutral(album.coverColor)) return;
    let alive = true;
    sampleAccent(album.thumbUrl || album.coverUrl).then((a) => { if (alive && a) setAccent(a); });
    return () => { alive = false; };
  }, [album.coverColor, album.thumbUrl, album.coverUrl]);
  const room = roomColor(album.coverColor, accent);
  const theme = getAlbumTheme(room);
  const color = theme.background;
  const ink = theme.foreground;
  const sleeve = sleeveColors(album.coverColor);
  useEffect(() => {
    const layer = art.current?.closest(".ct-page");
    layer?.style.setProperty("--ct-header-bg", color);
    layer?.style.setProperty("--ct-header-fg", ink);
    return () => {
      layer?.style.removeProperty("--ct-header-bg");
      layer?.style.removeProperty("--ct-header-fg");
    };
  }, [ink, color]);
  return (
    <PageShell className="album-detail-page paper-textured" footer={false}>
      {/* 배경: 커버 색 위에 커버·판 뒤 은은한 빛 + 아래로 갈수록 살짝 어두워짐. 맨 위는 헤더와 같은 단색이라 이음새가 없음 */}
      <div className="album-detail-surface relative isolate" style={{
        paddingBottom: 0,
        backgroundColor: color, color: ink, "--album-muted": theme.muted,
        backgroundImage: `radial-gradient(ellipse min(62vw, 900px) 480px at 50% 470px, color-mix(in oklab, ${color} 84%, #fff) 0%, color-mix(in oklab, ${color} 94%, #fff) 38%, transparent 72%), linear-gradient(to bottom, ${color} 0, ${color} 360px, color-mix(in oklab, ${color} 84%, #000) 100%)`,
      }}>
        {/* 흐르는 배경: Listen 보기와 같은 것 (바탕색의 세 층 + 마우스를 따라 소용돌이치는 자국). 커버 이동 전환이 끝난 뒤 켜짐.
            화면 크기 캔버스가 페이지 안에서 sticky로 따라다니고, 헤더 아래에서 서서히 나타남 */}
        {discReady && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-20">
            <ListenFluid on color={color} ink={ink} playing={playing && !swapping} track={track} source={discSource} className="sticky top-0 h-svh w-full opacity-0 transition-opacity duration-1000 data-[ready=true]:opacity-100 [mask-image:linear-gradient(to_bottom,transparent_0,transparent_90px,#000_300px)]" />
          </div>
        )}
        {/* 종이 질감 (Home·Digging·헤더와 같은 이미지·세기) */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-(image:--paper-texture-image) bg-[length:var(--paper-texture-size)_var(--paper-texture-size)] bg-repeat opacity-(--paper-texture-opacity) mix-blend-soft-light" />
        <div className="mx-auto w-full max-w-[1200px]">
        <Fade show={discReady} className="mb-10">
          <AlbumBackLink slug={album.slug} />
        </Fade>
        <div className="album-listening-stage" onPointerMove={tilt} onPointerLeave={resetTilt} onPointerCancel={resetTilt}>
          <div ref={coverBox} data-album-cover={album.slug} className="album-listening-cover relative aspect-square">
            <div ref={art} className="album-cover-tilt absolute inset-0 shadow-2xl" style={{ backgroundColor: color }}>
            {/* 슬리브 두께 (Digging·이동 전환과 같은 비율·색) */}
            <span aria-hidden="true" className="pointer-events-none absolute bottom-full left-0 w-full origin-bottom-left -skew-x-45" style={{ height: SLEEVE_DEPTH, backgroundColor: sleeve.top }} />
            <span aria-hidden="true" className="pointer-events-none absolute left-full top-0 h-full origin-top-left -skew-y-45" style={{ width: SLEEVE_DEPTH, backgroundColor: sleeve.side }} />
            <div className="absolute inset-0 overflow-hidden">
            <div className="absolute inset-0 flex items-center justify-center border border-current/20 text-sm">No cover image</div>
            {album.thumbUrl && <img src={album.thumbUrl} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" onError={event => { event.currentTarget.style.visibility = "hidden"; }} />}
            {album.coverUrl && !failed && <img src={album.coverUrl} alt={`${album.title} album cover`} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} className="absolute inset-0 h-full w-full object-cover" style={{ opacity: loaded ? 1 : 0 }} />}
            </div>
            </div>
          </div>
          <div ref={discBox} className="album-record-slide" data-ready={discReady} aria-hidden="true"
            style={{
              transform: discReady && !swapping ? "translateX(0)" : "translateX(-85.185185%)",
              // LP 교체 때 들어가는 동작은 짧게, 나오는 동작은 원래 속도(1.15s)로
              transitionDuration: swapping ? `${DISC_SWAP_MS}ms` : undefined,
            }}>
          {/* Listen 보기와 같은 판 (실제 같은 vinyl · 커버 색 라벨). 재생하면 앨범 RPM으로 돎 */}
          <div className="absolute inset-0" data-playing={playing}>
            <AlbumRecord title={album.title} artist={album.artistNames} color={album.coverColor || color}
              rpm={[33, 45, 78].includes(album.rpm) ? album.rpm : 33.333} playing={playing}
              face={shownDisc.face} snap={shownDisc.snap} lean={lean} />
          </div>
          </div>
        </div>
        <div className="album-detail-columns mt-14 md:mt-20">
          {/* 구분선이 왼쪽에서 그어짐 */}
          <span aria-hidden="true" data-show={discReady}
            className={`block h-px origin-left bg-current/25 transition-transform duration-[1200ms] ${EASE} data-[show=false]:scale-x-0 motion-reduce:transition-none`} />
          <div className="grid items-start gap-16 pt-10 md:grid-cols-[1.2fr_1fr] md:gap-20 md:pt-12">
          <div className="flex min-w-0 flex-col gap-16">
            <section aria-label="Album details">
              <Fade show={discReady} delay={150}>
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium uppercase tracking-[.24em] text-[var(--album-muted)]">
                  {[album.format, album.releaseYear, album.label].filter(Boolean).map((item, i) => (
                    <span key={i} className="flex items-center gap-3">{i > 0 && <span aria-hidden="true" className="h-px w-4 bg-current/50" />}{item}</span>
                  ))}
                </p>
              </Fade>
              <h1 data-album-heading tabIndex={-1} className="album-detail-title mt-5 break-words text-[clamp(44px,6.4vw,96px)] leading-[.92] outline-none">
                <Rise show={discReady} delay={220}>{album.title}</Rise>
              </h1>
              <p className="mt-4 text-[clamp(20px,2vw,28px)] font-medium tracking-[-.015em]">
                <Rise show={discReady} delay={340}>{album.artistNames || "Unknown artist"}</Rise>
              </p>
              {album.description && <Fade show={discReady} delay={460}>
                <p lang="ko" className="mt-6 max-w-xl whitespace-pre-line text-[15px] leading-7 text-[var(--album-muted)]">{album.description}</p>
              </Fade>}
              <Fade show={discReady} delay={500}>
                <ShelfButtons albumId={album.id} slug={album.slug} ink={ink} color={color} />
              </Fade>
            </section>
            <Fade show={discReady} delay={520}>
            <section aria-label="Tracklist">
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-current/25 pb-5">
                <div className="flex items-baseline gap-4">
                  <h2 className="text-[11px] font-medium uppercase tracking-[.24em]">Tracklist</h2>
                  {visibleTracks.length > 0 && <span className="text-[11px] uppercase tracking-[.18em] tabular-nums text-[var(--album-muted)]">
                    {visibleTracks.length} tracks · {duration(visibleTracks.reduce((sum, track) => sum + (track.durationSec || 0), 0))}
                  </span>}
                </div>
                {sides.length > 1 && <div className="flex flex-wrap gap-2" aria-label="Choose a side">
                  {sides.map(side => {
                    const [disc, face] = side.split(":");
                    const multi = new Set((album.tracks || []).map(track => track.discNo)).size > 1;
                    return <button key={side} type="button" aria-pressed={side === activeSide}
                      onClick={() => { setSelectedSide(side); setSidePicked(true); }}
                      className="min-h-10 rounded-full border border-current/30 px-4 text-[13px] tracking-[.04em] transition-colors hover:border-current focus-visible:outline-2 focus-visible:outline-offset-4"
                      style={side === activeSide ? { backgroundColor: ink, color, borderColor: ink } : undefined}>
                      {multi && <span className="mr-1.5 opacity-60">LP{disc}</span>}Side {face}
                    </button>;
                  })}
                </div>}
              </div>
              {album.tracks?.length ? <ol key={activeSide}>
                {visibleTracks.map((track, i) => <li key={`${track.discNo}-${track.side}-${track.position}`}
                  className={`group grid grid-cols-[3rem_1fr_auto] items-baseline gap-4 border-b border-current/15 py-5 ${discReady ? "animate-track-in motion-reduce:animate-none" : "opacity-0"}`}
                  style={{ animationDelay: `${(sidePicked ? 0 : 700) + i * 70}ms` }}>
                  <span className="text-[13px] tabular-nums text-[var(--album-muted)] transition-colors group-hover:text-current">{track.side}{track.position}</span>
                  <span className="min-w-0 break-words text-[clamp(17px,1.45vw,21px)] leading-snug tracking-[-.01em] transition-transform duration-300 group-hover:translate-x-1">{track.title}</span>
                  <span className="text-[13px] tabular-nums text-[var(--album-muted)]">{duration(track.durationSec)}</span>
                </li>)}
              </ol> : <p className="pt-5 text-[15px] text-[var(--album-muted)]">{album.tracksUnavailable ? "Couldn’t load the tracklist." : "No tracklist yet."}</p>}
            </section>
            </Fade>
          </div>
          <Fade show={discReady} delay={620} className="min-w-0">
            <YouTubeAlbumPlayer key={album.slug} playlistId={album.youtubePlaylistId} previewUrl={album.thumbUrl || album.coverUrl} albumTitle={album.title} onPlayingChange={setPlaying} onTrackChange={setTrack} />
          </Fade>
          </div>
        </div>
        {/* Keep digging: 같은 아티스트 · 같은 장르의 다른 판 (Digging 과 같은 카드 — 누르면 커버가 그 앨범으로 날아감) + 장르 전체 보기
            앨범끼리 서로 이어 주는 자리: 예전엔 앨범 페이지에서 다른 앨범으로 가는 길이 없었음 */}
        {related.length > 0 && (
          <section aria-labelledby="keep-digging" className="mt-24 md:mt-32" style={{ "--ink": ink }}>
            <Fade show={discReady} delay={700}>
              <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-current/25 pb-5">
                <h2 id="keep-digging" className="text-[11px] font-medium uppercase tracking-[.24em]">Keep digging</h2>
                {album.genres?.length > 0 && <div className="flex flex-wrap gap-2">
                  {album.genres.map(g => <Link key={g.slug} href={`/digging?genre=${g.slug}`}
                    className="group inline-flex min-h-10 items-center gap-2 rounded-full border border-current/30 px-4 text-[13px] tracking-[.04em] transition-colors hover:border-current focus-visible:outline-2 focus-visible:outline-offset-4">
                    More {g.name}
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="size-3 transition-transform duration-300 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
                  </Link>)}
                </div>}
              </div>
            </Fade>
            {/* 넓으면 네 장 한 줄, 좁으면 두 장씩 두 줄 (Digging 그리드의 세 칸 구간에서는 한 장이 남으므로 두 칸으로) */}
            <AlbumGrid albums={related} className="mt-10 max-[900px]:grid-cols-2!" />
          </section>
        )}
        </div>
        {/* 공통 Footer: 앨범 배경 안에 두어 색이 끊기지 않게. 밝은 배경이면 브라운 슬리브, 어두우면 크림 */}
        <div aria-hidden="true" className="h-[clamp(5rem,10vw,9rem)]" />
        <SiteFooter palette={getFooterPalette(room)} />
      </div>
    </PageShell>
  );
}
