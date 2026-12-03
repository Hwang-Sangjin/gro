"use client";
// Chapter 03 그림들 — 02편처럼 테마 선색(--cover-art)의 연필선 SVG. 선은 같은 길을 옅게 한 번 더 그어 손그림 느낌
//  GrooveFig  홈 단면: 두 벽(45°) · 왼쪽/오른쪽/둘 다 → 바늘이 움직이는 방향
//  CoilFig    바늘 → 자석 · 코일 → 파형 (MM / MC)
//  RiaaFig    새길 때 곡선 + 되돌릴 때 곡선 = 평평 (RIAA 시정수 3180 · 318 · 75 µs 로 계산)
//  TrackingFig 침압 슬라이더: 가벼우면 바늘이 흔들리고 튐
//  SkateFig   위에서 본 톤암: 안쪽으로 끌리는 힘 ↔ 안티스케이팅
import { useEffect, useRef, useState } from "react";

const INK = "var(--cover-art)";
const ACC = "var(--accent)";
const LABEL = "font-sans text-[11px] font-medium uppercase tracking-[0.24em]";

// 화면에 보일 때만 도는 시계 (초). reduced 면 0 에 멈춤
function useClock(ref) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0, on = false, t0 = performance.now();
    const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; if (on && !raf) loop(); }, { root: el.closest(".page"), threshold: 0 });
    const loop = () => { raf = on ? requestAnimationFrame(() => { setT((performance.now() - t0) / 1000); loop(); }) : 0; };
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); raf = 0; };
  }, [ref]);
  return t;
}
// 연필선: 같은 path 를 옅게 살짝 비켜 한 번 더
const Pencil = ({ d, w = 2.2, color = INK, ...rest }) => (
  <g fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round" {...rest}>
    <path d={d} strokeWidth={w} />
    <path d={d} strokeWidth={w * 0.6} opacity=".35" transform="translate(1.2 0.8)" />
  </g>
);
function Toggle({ items, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="mt-5 flex flex-wrap justify-center gap-2">
      {items.map(([k, name]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} onClick={() => onChange(k)}
          className={`min-h-10 rounded-full border px-4 text-[13px] font-semibold transition-colors ${value === k ? "border-(--ink) bg-(--ink) text-(--cream)" : "border-(--ink)/35 hover:border-(--ink)"}`}>
          {name}
        </button>
      ))}
    </div>
  );
}

/* ───────── 01 홈 단면 ───────── */
// 화면 왼쪽 = 판 안쪽(가운데), 오른쪽 = 판 바깥. 안쪽 벽 = 왼쪽 채널, 바깥 벽 = 오른쪽 채널
// 바늘이 움직이는 방향: 왼쪽만 = 안쪽 벽에 수직(↘↖) · 오른쪽만 = 바깥 벽에 수직(↗↙) · 둘 다 같은 소리 = 둘을 더한 좌우(↔)
const DIR = { L: [0.707, 0.707], R: [0.707, -0.707], LR: [1, 0] };
export function GrooveFig() {
  const ref = useRef(null), t = useClock(ref);
  const [mode, setMode] = useState("LR");
  const [dx, dy] = DIR[mode], a = Math.sin(t * 5) * 9;
  const tipX = 300 + dx * a, tipY = 206 + dy * a;
  const onL = mode !== "R", onR = mode !== "L";
  return (
    <div ref={ref}>
      <svg viewBox="0 0 600 340" role="img" aria-label="V자 홈 단면. 두 벽은 서로 90도, 판 면과 45도. 안쪽 벽은 왼쪽 채널, 바깥 벽은 오른쪽 채널" className="w-full">
        {/* 판 면 + 홈 */}
        <Pencil d="M20 120 H200 L300 220 L400 120 H580" w={2.6} />
        <Pencil d="M20 300 H580" w={1.4} opacity=".5" />
        {/* 판 속 빗금 */}
        <g stroke={INK} strokeWidth="1.2" opacity=".28" strokeLinecap="round">
          {Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${30 + i * 26} 290 l22 -22`} />)}
        </g>
        {/* 벽 강조 */}
        <path d="M200 120 L300 220" stroke={ACC} strokeWidth="5" strokeLinecap="round" opacity={onL ? 0.9 : 0.12} className="transition-opacity duration-300" />
        <path d="M400 120 L300 220" stroke={ACC} strokeWidth="5" strokeLinecap="round" opacity={onR ? 0.9 : 0.12} className="transition-opacity duration-300" />
        {/* 45° · 90° 표시 */}
        <Pencil d="M232 120 A32 32 0 0 1 222.6 142.6" w={1.4} />
        <text x="236" y="146" fontSize="15" fill={INK} fontFamily="Georgia, serif">45°</text>
        <Pencil d="M286 206 L300 192 L314 206" w={1.2} opacity=".7" />
        <text x="292" y="178" fontSize="14" fill={INK} fontFamily="Georgia, serif">90°</text>
        <text x="92" y="168" fontSize="15" fill={INK} fontFamily="Georgia, serif" textAnchor="middle">안쪽 벽</text>
        <text x="92" y="188" fontSize="13" fill={INK} opacity=".7" fontFamily="Georgia, serif" textAnchor="middle">왼쪽 채널 (L)</text>
        <text x="508" y="168" fontSize="15" fill={INK} fontFamily="Georgia, serif" textAnchor="middle">바깥 벽</text>
        <text x="508" y="188" fontSize="13" fill={INK} opacity=".7" fontFamily="Georgia, serif" textAnchor="middle">오른쪽 채널 (R)</text>
        {/* 움직이는 방향: 바늘 끝을 지나는 축 (바늘 뒤에) */}
        <path d={`M${300 - dx * 34} ${200 - dy * 34} L${300 + dx * 34} ${200 + dy * 34}`} stroke={ACC} strokeWidth="2" strokeDasharray="4 5" strokeLinecap="round" opacity=".85" />
        {/* 바늘: 캔틸레버 + 끝 */}
        <g>
          <Pencil d={`M${tipX + 40} 40 L${tipX} ${tipY - 18}`} w={2.4} />
          <path d={`M${tipX - 11} ${tipY - 20} L${tipX + 11} ${tipY - 20} L${tipX} ${tipY + 2} Z`} fill="var(--cream)" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        </g>
      </svg>
      <Toggle label="재생할 채널" value={mode} onChange={setMode} items={[["L", "왼쪽만"], ["R", "오른쪽만"], ["LR", "둘 다 같은 소리"]]} />
      <p className="mt-3 text-center text-[14px] opacity-70">
        {mode === "LR" ? "두 벽이 같이 흔들리면 바늘은 좌우로 움직여요." : mode === "L" ? "안쪽 벽만 흔들리면 바늘은 비스듬히 움직여요." : "바깥 벽만 흔들리면 반대쪽으로 비스듬히 움직여요."}
      </p>
    </div>
  );
}

/* ───────── 02 자석과 코일 ───────── */
export function CoilFig() {
  const ref = useRef(null), t = useClock(ref);
  const [kind, setKind] = useState("MM");
  const wob = Math.sin(t * 6) * 7;
  const amp = kind === "MM" ? 34 : 9;   // MM 3~6 mV · MC 대개 1 mV 이하 → 파형 크기로만 비교
  const wave = "M330 170 " + Array.from({ length: 60 }, (_, i) => `L${330 + i * 4.3} ${(170 + Math.sin(i * 0.55 - t * 6) * amp * (0.6 + 0.4 * Math.sin(i * 0.13))).toFixed(1)}`).join(" ");
  const coil = (x, y, moving) => (
    <g transform={`translate(${x} ${y + (moving ? wob : 0)})`}>
      {Array.from({ length: 6 }, (_, i) => <ellipse key={i} cx={i * 7} cy="0" rx="5" ry="16" fill="none" stroke={INK} strokeWidth="1.8" />)}
    </g>
  );
  const magnet = (x, y, moving) => (
    <g transform={`translate(${x} ${y + (moving ? wob : 0)})`}>
      <rect x="0" y="-12" width="40" height="24" rx="3" fill="var(--cream)" stroke={INK} strokeWidth="2.2" />
      <path d="M20 -12 V12" stroke={INK} strokeWidth="1.4" />
      <text x="10" y="5" fontSize="12" fill={INK} textAnchor="middle" fontFamily="Georgia, serif">N</text>
      <text x="30" y="5" fontSize="12" fill={INK} textAnchor="middle" fontFamily="Georgia, serif">S</text>
    </g>
  );
  return (
    <div ref={ref}>
      <svg viewBox="0 0 600 300" role="img" aria-label={kind === "MM" ? "MM: 바늘 쪽 막대 끝의 자석이 흔들리고, 고정된 코일에 전기가 생겨요" : "MC: 바늘 쪽 막대 끝의 코일이 흔들리고, 고정된 자석 사이에서 전기가 생겨요"} className="w-full">
        {/* 바늘 끝 + 캔틸레버 (흔들림) */}
        <Pencil d={`M40 ${250 + wob * 0.4} L150 ${170 + wob}`} w={2.6} />
        <path d={`M30 ${244 + wob * 0.4} L46 ${244 + wob * 0.4} L38 ${262 + wob * 0.4} Z`} fill="var(--cream)" stroke={INK} strokeWidth="2" />
        <text x="40" y="290" fontSize="13" fill={INK} opacity=".7" textAnchor="middle" fontFamily="Georgia, serif">바늘</text>
        {kind === "MM" ? (
          <>
            {magnet(150, 170, true)}
            {coil(205, 140, false)}{coil(205, 200, false)}

          </>
        ) : (
          <>
            {coil(160, 170, true)}
            {magnet(210, 128, false)}{magnet(210, 212, false)}

          </>
        )}
        {/* 범례: 무엇이 움직이고 무엇이 고정인지 */}
        <text x="24" y="40" fontSize="14" fontFamily="Georgia, serif"><tspan fill={ACC}>움직이는 것 · {kind === "MM" ? "자석" : "코일"}</tspan><tspan fill={INK} opacity=".7" dx="14">고정된 것 · {kind === "MM" ? "코일" : "자석"}</tspan></text>
        {/* 선 → 파형 */}
        <Pencil d="M262 170 H326" w={1.6} opacity=".6" />
        <path d={wave} fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <text x="460" y="250" fontSize="14" fill={INK} textAnchor="middle" fontFamily="Georgia, serif">{kind === "MM" ? "대개 3~6 mV" : "대개 1 mV 이하"}</text>
      </svg>
      <Toggle label="카트리지 종류" value={kind} onChange={setKind} items={[["MM", "MM · 무빙 마그넷"], ["MC", "MC · 무빙 코일"]]} />
    </div>
  );
}

/* ───────── 03 RIAA 곡선 ───────── */
// 재생(포노 앰프) 곡선 H(f) = (1 + jωT2) / ((1 + jωT1)(1 + jωT3)), T1 3180 µs · T2 318 µs · T3 75 µs, 1 kHz 에서 0 dB
const T1 = 3180e-6, T2 = 318e-6, T3 = 75e-6;
const mag = (f) => { const w = 2 * Math.PI * f; return Math.hypot(1, w * T2) / (Math.hypot(1, w * T1) * Math.hypot(1, w * T3)); };
const play = (f) => 20 * Math.log10(mag(f) / mag(1000));
const F = Array.from({ length: 91 }, (_, i) => 20 * Math.pow(1000, i / 90));   // 20 Hz ~ 20 kHz
const X = (f) => 70 + (Math.log10(f / 20) / 3) * 490, Y = (db) => 150 - db * 5.2;
const curve = (fn) => "M" + F.map((f) => `${X(f).toFixed(1)} ${Y(fn(f)).toFixed(1)}`).join(" L");
export function RiaaFig() {
  const ref = useRef(null), [on, setOn] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setOn(1); }, { root: el.closest(".page"), threshold: 0.4 });
    io.observe(el); return () => io.disconnect();
  }, []);
  const draw = (delay) => ({ strokeDasharray: 1400, strokeDashoffset: on ? 0 : 1400, transition: `stroke-dashoffset 1.6s cubic-bezier(.22,1,.36,1) ${delay}s` });
  return (
    <div ref={ref}>
      <svg viewBox="0 0 600 300" role="img" aria-label="RIAA 곡선. 새길 때는 저음을 줄이고 고음을 키우고, 재생할 때 포노 앰프가 반대로 되돌려 합치면 평평해져요" className="w-full">
        {/* 축 */}
        <Pencil d="M70 40 V260 H565" w={1.6} opacity=".6" />
        {[20, 100, 1000, 20000].map((f) => (
          <g key={f}><path d={`M${X(f)} 260 v6`} stroke={INK} strokeWidth="1.2" /><text x={X(f)} y="284" fontSize="12" fill={INK} opacity=".7" textAnchor={f === 20000 ? "end" : "middle"} fontFamily="Georgia, serif">{f >= 1000 ? `${f / 1000}k` : f}{f === 20000 ? " Hz" : ""}</text></g>
        ))}
        {[20, 0, -20].map((d) => <text key={d} x="60" y={Y(d) + 4} fontSize="11" fill={INK} opacity=".55" textAnchor="end" fontFamily="Georgia, serif">{d > 0 ? `+${d}` : d}</text>)}
        <path d={`M70 ${Y(0)} H565`} stroke={INK} strokeWidth="1" strokeDasharray="3 5" opacity=".4" />
        {/* 새길 때 (재생 곡선의 반대) · 재생할 때 · 합 */}
        <path d={curve((f) => -play(f))} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" style={draw(0)} />
        <path d={curve(play)} fill="none" stroke={ACC} strokeWidth="2.4" strokeLinecap="round" style={draw(0.9)} />
        <path d={`M70 ${Y(0)} H565`} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" style={draw(1.8)} />
        <text x={X(30)} y={Y(-17)} fontSize="13" fill={INK} fontFamily="Georgia, serif">새길 때 · 저음 ↓</text>
        <text x={X(5500)} y={Y(18)} fontSize="13" fill={INK} fontFamily="Georgia, serif" textAnchor="middle">고음 ↑</text>
        <text x={X(30)} y={Y(19)} fontSize="13" fill={ACC} fontFamily="Georgia, serif">재생할 때 · 포노 앰프</text>
        <text x={X(120)} y={Y(0) - 8} fontSize="13" fill="var(--ink)" fontFamily="Georgia, serif" style={{ opacity: on ? 1 : 0, transition: "opacity .6s 2.6s" }}>= 원래 소리</text>
      </svg>
    </div>
  );
}

/* ───────── 04 침압 ───────── */
// 권장 범위는 예시(설명서 값을 따름). 가벼울수록 바늘이 홈 안에서 크게 흔들리고, 아주 가벼우면 가끔 튀어 오름
const BAND = [1.8, 2.2];
export function TrackingFig() {
  const ref = useRef(null), t = useClock(ref);
  const [g, setG] = useState(1.0);
  const light = Math.max(0, BAND[0] - g) / BAND[0];
  const jump = light > 0.35 && Math.sin(t * 2.3) > 0.82 ? -34 * light : 0;
  const wob = Math.sin(t * 11) * (1.5 + light * 16);
  const state = g < BAND[0] ? "가벼움 — 바늘이 홈에서 흔들리고 튀기 쉬워요" : g <= BAND[1] ? "권장 범위 — 홈 안에서 안정적으로 따라가요" : "권장값보다 무거움 — 설명서의 값으로 맞춰요";
  return (
    <div ref={ref}>
      <svg viewBox="0 0 600 220" role="img" aria-label={`침압 ${g.toFixed(1)}g. ${state}`} className="w-full">
        <Pencil d="M60 90 H230 L300 160 L370 90 H540" w={2.6} />
        <g transform={`translate(${wob} ${jump})`}>
          <Pencil d="M340 20 L300 128" w={2.4} />
          <path d="M289 126 L311 126 L300 148 Z" fill="var(--cream)" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
        </g>
        <text x="300" y="200" fontSize="14" fill={INK} textAnchor="middle" fontFamily="Georgia, serif">{state}</text>
      </svg>
      <label className="mx-auto mt-2 block max-w-[420px]">
        <span className="flex items-baseline justify-between"><span className={`${LABEL} opacity-60`}>Tracking force · 침압</span><b className="font-['Grooves_Display',Georgia,serif] text-[1.6rem] tabular-nums">{g.toFixed(1)}g</b></span>
        <span className="relative mt-2 block">
          {/* 권장 범위 (예시) */}
          <span aria-hidden="true" className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-(--accent)/30" style={{ left: `${((BAND[0] - 0.5) / 3) * 100}%`, width: `${((BAND[1] - BAND[0]) / 3) * 100}%` }} />
          <input type="range" min="0.5" max="3.5" step="0.1" value={g} onChange={(e) => setG(+e.target.value)} className="relative w-full accent-(--ink)" aria-label="침압 (그램)" />
        </span>
        <span className="mt-1 block text-right text-[12px] opacity-55">색칠한 칸: 예시 권장 범위 — 실제 값은 카트리지 설명서</span>
      </label>
    </div>
  );
}

/* ───────── 04 안티스케이팅 (위에서 본 판 · 톤암) ───────── */
export function SkateFig() {
  const [as, setAs] = useState(0);
  const tf = 2.0, net = tf - as;   // 단순화: 안쪽으로 끌림(침압과 같은 크기로 그림) − 안티스케이팅
  const drift = Math.max(-1, Math.min(1, net / 2));   // + 안쪽, − 바깥
  const msg = Math.abs(net) < 0.35 ? "균형 — 침압과 같은 숫자에서 시작해요" : net > 0 ? "안티스케이팅이 약함 — 톤암이 안쪽으로 끌려요" : "안티스케이팅이 셈 — 톤암이 바깥으로 밀려요";
  const armA = -18 + drift * 6;   // 톤암 각도 (도)
  return (
    <div>
      <svg viewBox="0 0 600 340" role="img" aria-label={`위에서 본 판과 톤암. 안티스케이팅 ${as.toFixed(1)}. ${msg}`} className="w-full">
        {/* 판 */}
        {[150, 132, 112, 92, 70, 48].map((r, i) => <circle key={r} cx="230" cy="180" r={r} fill="none" stroke={INK} strokeWidth={i === 0 ? 2.4 : 1.2} opacity={i === 0 ? 1 : 0.4} />)}
        <circle cx="230" cy="180" r="4" fill={INK} />
        {/* 톤암: 받침(오른쪽 위) → 꺾인 헤드셸 */}
        <g transform={`rotate(${armA} 500 70)`} className="transition-transform duration-500">
          <Pencil d="M500 70 L340 230" w={3} />
          <Pencil d="M340 230 l-26 4 l-4 -16 l22 -8 z" w={2.2} />
          <Pencil d="M500 70 L548 22" w={3} />
          <circle cx="552" cy="18" r="12" fill="var(--cream)" stroke={INK} strokeWidth="2.2" />
        </g>
        <circle cx="500" cy="70" r="16" fill="var(--cream)" stroke={INK} strokeWidth="2.4" />
        {/* 힘: 안쪽으로 끌림 · 안티스케이팅 */}
        <g strokeLinecap="round" fill="none">
          <path d="M318 240 l-46 -30" stroke={ACC} strokeWidth="3" />
          <path d="M272 210 l4 12 m-4 -12 l12 0" stroke={ACC} strokeWidth="3" />
          <path d={`M330 250 l${as * 22} ${as * 14}`} stroke="var(--ink)" strokeWidth="3" opacity={as > 0 ? 1 : 0} />
        </g>
        <text x="250" y="320" fontSize="13" fill={ACC} fontFamily="Georgia, serif">안쪽으로 끌리는 힘</text>
        <text x="420" y="300" fontSize="13" fill="var(--ink)" fontFamily="Georgia, serif" opacity={as > 0 ? 1 : 0.3}>안티스케이팅</text>
      </svg>
      <label className="mx-auto mt-2 block max-w-[420px]">
        <span className="flex items-baseline justify-between"><span className={`${LABEL} opacity-60`}>Anti-skate (침압 2.0g일 때)</span><b className="font-['Grooves_Display',Georgia,serif] text-[1.6rem] tabular-nums">{as.toFixed(1)}</b></span>
        <input type="range" min="0" max="4" step="0.1" value={as} onChange={(e) => setAs(+e.target.value)} className="mt-2 w-full accent-(--ink)" aria-label="안티스케이팅 다이얼" />
      </label>
      <p className="mt-3 text-center text-[14px] opacity-75">{msg}</p>
    </div>
  );
}
