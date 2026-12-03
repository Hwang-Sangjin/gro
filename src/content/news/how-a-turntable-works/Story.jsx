"use client";
// Vinyl A to Z · Chapter 03 — "How a Turntable Plays" (바늘 끝에서 스피커까지)
// 2026-12-03 대화로 확정한 초안 그대로 다시 만듦 (11-24 판의 스크롤 투어는 퀄리티 문제로 폐기)
// 01 · 02 와 같은 톤: 크림 바탕 + 테마 선색 연필선, `01 — 질문` 머리말, Fig. 캡션, 명조 본문
// 히어로(선으로 그린 3D 턴테이블) → 01 홈의 두 벽 → 02 자석과 코일 → 한 줄 → 03 포노 앰프 · RIAA → 04 맞추기(수평 · 침압 · 안티스케이팅 + Tip) → 마무리(바늘 내리기) → 출처
// 그림: 3D 선화(components/story/LineTurntable) · SVG(./figures) · 01편 손그림(needle · tonearm)
import { MONOTON } from "@/lib/fonts";
import { useRef, useState } from "react";
import Link from "next/link";
import Reveal, { RiseText } from "@/components/story/Reveal";
import LineTurntable from "@/components/story/LineTurntable";
import { GrooveFig, CoilFig, RiaaFig, TrackingFig, SkateFig } from "./figures";

const BODONI = "font-['Grooves_Display','Hahmlet',Georgia,serif] font-black";
const KR = "font-['Noto_Serif_KR',Georgia,serif]";
const LABEL = "font-sans text-[11px] font-medium uppercase tracking-[0.28em]";
const RUST = "text-(--accent)";
const PADX = "px-[clamp(20px,4vw,72px)]";
const WRAP = "mx-auto w-full max-w-[1240px]";
const SECTION = `${PADX} py-[clamp(72px,12svh,150px)]`;
const H2 = `${BODONI} text-[clamp(2.6rem,5vw,5.2rem)] leading-[0.9] tracking-[-0.008em]`;
const BODY = "text-[clamp(1.05rem,1.3vw,1.2rem)] font-medium leading-[1.85]";
const B = ({ children }) => <b className="font-bold">{children}</b>;

const Head = ({ label, title, className = "" }) => (
  <div className={className}>
    <Reveal as="p" className={`${LABEL} ${RUST}`}>{label}</Reveal>
    <RiseText as="h2" lines={[title]} className={`${H2} mt-5`} />
  </div>
);
const Fig = ({ children, caption, className = "" }) => (
  <figure className={className}>
    {children}
    <figcaption className={`${LABEL} mt-3 text-center opacity-50`}>{caption}</figcaption>
  </figure>
);
const Tip = ({ title = "Tip", children }) => (
  <aside className="mt-8 max-w-[34rem] rounded-[4px] border border-(--ink)/20 bg-(--ink)/[.04] p-5">
    <p className={`${LABEL} ${RUST}`}>{title}</p>
    <div className="mt-2 text-[15px] font-medium leading-7">{children}</div>
  </aside>
);
// 3D 가 뜨기 전 · 못 뜰 때: 01편의 톤암 손그림
const Fallback = () => <span role="img" aria-label="톤암 손그림" className="block size-full bg-(--cover-art) [mask:url(/images/news/what-is-vinyl/tonearm.webp)_center/contain_no-repeat] opacity-60" />;

const SOURCES = [
  ["The Westrex Stereo Disk System (1958)", "https://dsu-digital-sound-design.github.io/f-23-history-of-recorded-music/lectures/week-8/control-men/The_Westrex_Stereo_Disk_System.pdf"],
  ["Radio-Electronics, Stereo Disc (1958)", "https://www.rfcafe.com/references/radio-electronics/stereo-disc-july-1958-radio-electronics.htm"],
  ["Copper Magazine, Stereo at Sixty", "https://psaudio.com/article/stereo-at-sixty/"],
  ["Magnetic cartridge — Wikipedia", "https://en.wikipedia.org/wiki/Magnetic_cartridge"],
  ["Cambridge Audio, MM vs MC", "https://www.cambridgeaudio.com/eur/en/faqs/what-difference-between-moving-magnet-cartridge-and-moving-coil-cartridge"],
  ["What Hi-Fi, MM vs MC", "https://www.whathifi.com/advice/moving-magnet-vs-moving-coil-cartridges-which-is-right-for-you"],
  ["RIAA equalization — Wikipedia", "https://en.wikipedia.org/wiki/RIAA_equalization"],
  ["Hifi Pig, Record Equalisation Explained", "https://hifipig.com/record-equalisation-explained/"],
  ["Turntable anti-skating — Wikipedia", "https://en.wikipedia.org/wiki/Turntable_anti-skating"],
  ["Stereophile, Skating force phenomenon", "https://www.stereophile.com/content/skating-force-phenomenon"],
  ["Crutchfield, Troubleshoot tonearm drift", "https://www.crutchfield.com/learn/troubleshoot-tonearm-drift.html"],
  ["Audio-Technica, Setting up the tonearm", "https://audio-technica.com/en-gb/support/setting-up-the-tonearm-on-a-turntable"],
  ["Cambridge Audio, What is anti-skating", "https://www.cambridgeaudio.com/gbr/en/faqs/what-anti-skating"],
];

const SETUP = [
  ["수평", "수평계를 플래터 위에 올려 두고, 발 높이로 맞춰요."],
  ["침압", "카운터웨이트로 톤암이 수평으로 뜨게 맞춘 뒤, 눈금을 0에 두고 설명서의 권장값만큼 돌려요."],
  ["안티스케이팅", "다이얼을 침압과 같은 숫자에 맞추고 시작해요."],
  ["큐 레버", "바늘은 손이 아니라 큐 레버로 천천히 내려요."],
];

export default function Story() {
  const finale = useRef(null);
  const [dropped, setDropped] = useState(false);
  return (
    <div className={`${KR} text-(--ink) [word-break:keep-all]`}>
      <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400;500;600;900&display=swap" />

      {/* ── 히어로 ── */}
      <section aria-label="How a Turntable Plays" className={`flex min-h-svh items-center ${PADX} pb-[6svh] pt-[calc(var(--ct-header-h,106px)+60px)]`}>
        <div className={`${WRAP} grid items-center gap-8 md:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] md:gap-10`}>
          <div>
            <Reveal as="p" className={`${LABEL} ${RUST}`}>Vinyl A to Z · Chapter 03</Reveal>
            <RiseText as="h1" lines={["How a Turntable", "Plays"]} delay={120} className={`${MONOTON} mt-5 text-[clamp(2.4rem,5.2vw,5.6rem)] leading-[1.04]`} />
            <Reveal as="p" delay={450} className="mt-7 max-w-md text-[clamp(1.1rem,1.5vw,1.35rem)] font-semibold leading-relaxed">
              바늘 끝에서 스피커까지 — 01편에서 홈이 소리가 된다는 걸 봤다면, 이번엔 그 일이 턴테이블 안에서 어떻게 일어나는지 따라가요.
            </Reveal>
          </div>
          <Fig caption="Fig. 01 — Grooves G-33" className="w-full">
            <LineTurntable label="선으로 그린 Grooves 턴테이블" fallback={<Fallback />} className="aspect-[5/4] w-full" />
          </Fig>
        </div>
      </section>

      {/* ── 01 홈의 두 벽 ── */}
      <section aria-label="01 바늘은 홈의 어디를 읽을까?" className={SECTION}>
        <div className={`${WRAP} grid items-center gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-16`}>
          <div>
            <Head label="01 — 바늘은 홈의 어디를 읽을까?" title="Two walls, two channels." />
            <div className={`${BODY} mt-9 max-w-[34rem] space-y-4`}>
              <p>홈을 잘라 보면 <B>V자</B>예요. 두 벽은 서로 <B>90°</B>, 판 면과는 각각 <B>45°</B>로 기울어 있어요.</p>
              <p>벽 하나가 채널 하나를 맡아요. <B>바깥 벽은 오른쪽</B>, <B>안쪽 벽은 왼쪽</B> 소리예요. 바늘 하나가 두 벽을 동시에 따라가며 두 채널을 함께 읽어요.</p>
              <p className="opacity-75">이 방식은 1957년 Westrex가 발표했고, 이듬해인 1958년에 첫 스테레오 LP가 나왔어요.</p>
            </div>
          </div>
          <Fig caption="Fig. 02 — Two walls, two channels" className="w-full">
            <GrooveFig />
          </Fig>
        </div>
      </section>

      {/* ── 02 자석과 코일 ── */}
      <section aria-label="02 떨림은 어떻게 전기가 될까?" className={SECTION}>
        <div className={`${WRAP} grid items-center gap-10 md:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)] md:gap-16`}>
          <Fig caption="Fig. 03 — A magnet and a coil" className="w-full max-md:order-2">
            <CoilFig />
          </Fig>
          <div>
            <Head label="02 — 떨림은 어떻게 전기가 될까?" title="A magnet and a coil." />
            <div className={`${BODY} mt-9 max-w-[34rem] space-y-4`}>
              <p>바늘은 <B>캔틸레버</B>라는 아주 작은 막대 끝에 붙어 있어요. 막대 반대쪽에는 <B>자석</B>이나 <B>코일</B>이 있어요.</p>
              <p>자석과 코일이 서로에 대해 움직이면 코일에 전기가 생겨요(<B>전자기 유도</B>). 바늘의 떨림이 그대로 전기 신호의 떨림이 되는 거예요.</p>
            </div>
            <dl className="mt-10 grid max-w-[34rem] grid-cols-2 gap-x-6 border-t-[3px] border-(--ink) pt-5">
              {[["MM · Moving magnet", "자석이 움직이고 코일은 고정", "3–6", "mV"], ["MC · Moving coil", "코일이 움직이고 자석은 고정", "≤1", "mV"]].map(([k, d, v, u]) => (
                <div key={k}>
                  <dt className={`${LABEL} opacity-55`}>{k}</dt>
                  <dd className={`${BODONI} mt-2 text-[clamp(1.9rem,3vw,2.5rem)] leading-none`}>{v}<span className="text-[.45em]"> {u}</span></dd>
                  <dd className="mt-2 text-[14px] leading-6 opacity-75">{d}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 max-w-[34rem] text-[13px] opacity-60">숫자는 대개 그렇다는 범위예요. MC는 출력이 더 작아서 더 많이 키워야 해요.</p>
          </div>
        </div>
      </section>

      {/* ── 한 줄 ── */}
      <section aria-label="A few millivolts" className={`${SECTION} text-center`}>
        <Reveal as="p" className={`${BODONI} text-[clamp(2.6rem,6.4vw,6.6rem)] leading-[0.95] tracking-[-0.01em]`}>
          A few <span className={RUST}>millivolts.</span>
        </Reveal>
        <Reveal as="p" delay={250} className="mt-4 text-[clamp(1rem,1.3vw,1.2rem)] font-semibold">바늘이 만든 전기는 겨우 몇 밀리볼트예요.</Reveal>
      </section>

      {/* ── 03 포노 앰프 · RIAA ── */}
      <section aria-label="03 왜 한 번 더 키워야 할까?" className={SECTION}>
        <div className={`${WRAP} grid gap-10 md:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] md:items-center md:gap-16`}>
          <div>
            <Head label="03 — 왜 한 번 더 키워야 할까?" title="Small signal, bent curve." />
            <div className={`${BODY} mt-9 max-w-[34rem] space-y-4`}>
              <p>카트리지의 신호는 아주 작아서, 앰프에 넣기 전에 <B>포노 앰프</B>가 먼저 크게 키워요.</p>
              <p>포노 앰프가 하는 일은 하나 더 있어요. 판을 만들 때는 <B>저음을 줄이고</B>(홈이 너무 넓어지지 않게) <B>고음을 키워</B>(표면 잡음보다 크게) 새겨요. 재생할 때 포노 앰프가 이걸 <B>반대로 되돌려</B> 원래 소리로 맞춰요.</p>
              <p className="opacity-75">이 곡선을 <B>RIAA 곡선</B>이라고 해요. 1954년 무렵부터 업계 표준이 됐어요.</p>
            </div>
            <Tip>앰프에 <B>PHONO</B> 단자가 있는지, 아니면 턴테이블에 포노 앰프가 내장돼 있는지 확인해요. 둘 다 없다면 포노 앰프가 따로 필요해요.</Tip>
          </div>
          <Fig caption="Fig. 04 — RIAA curve" className="w-full">
            <RiaaFig />
          </Fig>
        </div>
      </section>

      {/* ── 04 맞추기 ── */}
      <section aria-label="04 잘 들리게 맞추기" className={SECTION}>
        <div className={WRAP}>
          <Head label="04 — 잘 들리게 맞추기" title="Set it up right." />
          <p className={`${BODY} mt-8 max-w-[40rem]`}>원리를 알았으니 이제 맞춰 볼 차례예요. 순서는 <B>수평 → 침압 → 안티스케이팅</B>이에요.</p>

          <div className="mt-14 grid gap-10 border-t-[3px] border-(--ink) pt-10 md:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] md:gap-16">
            <div>
              <p className={`${BODONI} text-[1.6rem] leading-none ${RUST}`}>01 <span className={`${KR} ml-1 text-[17px] font-bold text-(--ink)`}>수평</span></p>
              <p className={`${BODY} mt-4`}>수평계를 플래터 위에 올려 두고, 턴테이블 발 높이로 맞춰요.</p>
              <p className={`${BODONI} mt-12 text-[1.6rem] leading-none ${RUST}`}>02 <span className={`${KR} ml-1 text-[17px] font-bold text-(--ink)`}>침압</span></p>
              <p className={`${BODY} mt-4`}>바늘이 판을 누르는 무게예요. <B>카트리지 제조사가 권하는 값</B>으로 맞춰요. 너무 가벼우면 바늘이 홈에서 흔들리고 쉽게 튀어요.</p>
            </div>
            <Fig caption="Fig. 05 — Tracking force" className="w-full"><TrackingFig /></Fig>
          </div>

          <div className="mt-16 grid gap-10 border-t border-(--ink)/20 pt-10 md:grid-cols-[minmax(0,.85fr)_minmax(0,1.15fr)] md:gap-16">
            <div>
              <p className={`${BODONI} text-[1.6rem] leading-none ${RUST}`}>03 <span className={`${KR} ml-1 text-[17px] font-bold text-(--ink)`}>안티스케이팅</span></p>
              <p className={`${BODY} mt-4`}>헤드셸이 살짝 꺾여 달려 있어서, 판이 돌면 톤암이 <B>안쪽으로 끌려요</B>. 안티스케이팅은 톤암을 <B>바깥쪽으로 살짝 당겨</B> 균형을 맞춰요.</p>
              <p className={`${BODY} mt-4`}>보통 <B>침압과 같은 숫자</B>로 시작해요. 너무 세면 톤암이 바깥으로, 너무 약하면 안쪽으로 밀려요.</p>
              <p className="mt-4 text-[13px] leading-6 opacity-60">다이얼의 숫자가 정확한 힘의 크기는 아니에요. 오른쪽 그림도 다이얼 숫자로 단순화한 그림이에요.</p>
            </div>
            <Fig caption="Fig. 06 — Skating and anti-skate" className="w-full"><SkateFig /></Fig>
          </div>

          <Reveal className="mt-16 max-w-[40rem] rounded-[4px] border-[3px] border-(--ink) p-[clamp(1.25rem,3vw,2rem)]">
            <p className={`${LABEL} ${RUST}`}>Tip — 처음 설치할 때</p>
            <ol className="mt-4">
              {SETUP.map(([k, v], i) => (
                <li key={k} className="grid grid-cols-[2.4rem_minmax(0,1fr)] gap-3 border-b border-(--ink)/15 py-3 last:border-0">
                  <span className={`${BODONI} text-[1.3rem] leading-none ${RUST}`}>0{i + 1}</span>
                  <p className="text-[15px] font-medium leading-7"><b className="font-bold">{k}</b> — {v}</p>
                </li>
              ))}
            </ol>
          </Reveal>
        </div>
      </section>

      {/* ── 마무리: 바늘 내리기 ── */}
      <section aria-label="Drop the needle" className={`${SECTION} text-center`}>
        <div className="mx-auto w-full max-w-[760px]">
          <LineTurntable ref={finale} finale label="판이 놓인 선화 턴테이블. 톤암이 판 위에서 기다려요" fallback={<Fallback />} className="aspect-[5/4] w-full" />
        </div>
        <p className={`${BODONI} mt-6 text-[clamp(3rem,8vw,8rem)] leading-none tracking-[-0.012em]`}>Drop the needle.</p>
        <button type="button" onClick={() => { if (dropped) { finale.current?.lift(); setDropped(false); } else { finale.current?.drop(); setDropped(true); } }}
          className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-full bg-(--ink) px-6 text-[13px] font-semibold tracking-[0.06em] text-(--cream) transition-colors hover:bg-(--accent)">
          {dropped ? "바늘 올리기 ↑" : "바늘 내리기 ↓ · 바늘 소리"}
        </button>
        <p className="mt-3 text-[13px] opacity-55">바늘이 판에 닿는 소리만 나요. 음악은 나오지 않아요.</p>

        <div className="mt-16 flex flex-wrap items-baseline justify-center gap-x-10 gap-y-4">
          <Link href="/news/the-vinyl-dictionary" className={`${BODONI} group text-[clamp(1.3rem,2vw,1.8rem)] tracking-[-0.02em] underline decoration-2 underline-offset-[10px] transition-colors hover:text-(--accent)`}>
            <span aria-hidden="true" className="inline-block transition-transform duration-500 group-hover:-translate-x-2">←</span> Chapter 02 · The Vinyl Dictionary
          </Link>
          <Link href="/news/what-is-a-record" className={`${BODONI} group text-[clamp(1.3rem,2vw,1.8rem)] tracking-[-0.02em] underline decoration-2 underline-offset-[10px] transition-colors hover:text-(--accent)`}>
            Chapter 01 · What Is Vinyl?
          </Link>
        </div>
      </section>

      {/* ── 출처 ── */}
      <section aria-label="출처" className={`${PADX} pb-14`}>
        <div className={`${WRAP} border-t border-(--ink)/20 pt-6`}>
          <p className={`${LABEL} opacity-55`}>Sources</p>
          <ul className="mt-3 columns-1 gap-8 text-[12px] leading-6 opacity-70 md:columns-2">
            {SOURCES.map(([t, u]) => <li key={u}><a href={u} target="_blank" rel="noreferrer" className="underline decoration-(--ink)/25 underline-offset-2 hover:text-(--accent)">{t}</a></li>)}
          </ul>
          <p className="mt-4 text-[12px] opacity-55">수치는 대표적인 범위예요. 실제 설정은 내 턴테이블과 카트리지의 설명서를 따르세요. 턴테이블 그림은 Grooves Home의 G-33 모델이에요.</p>
        </div>
      </section>
    </div>
  );
}
