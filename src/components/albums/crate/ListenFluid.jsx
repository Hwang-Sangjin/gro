"use client";

/* Listen 보기의 배경: 앨범 상세의 흐르는 그라디언트(AlbumGrainient)와 같은 셰이더를 쓰되,
   - 세 색 중 하나는 늘 종이색(페이지 바탕: 크림 / 다크 모드는 브라운) → 종이 사이로 앨범 색이 흐름
   - 나머지 두 색은 종이 밝기 쪽으로 당긴 앨범 색 · 커버 강조색. 글자색과의 대비가 4.5:1 아래로 떨어지지 않는 데까지만 물듦
   - 색의 경계는 상세보다 또렷하게 (sharp), 재생 중에는 조금 빠르게 흐름
   - 나타나고 사라지는 것은 바깥(CrateView)의 opacity 가 맡고, 여기서는 판을 바꿀 때 색만 부드럽게 넘김
   (2026-11-30 사용자 요청: 상세 배경을 활용하되 종이색에서 자연스럽게 바뀌고, 상세와는 색 조합 · 선명도가 다르게) */
import { useEffect, useRef } from "react";
import { contrastRatio, normalizeHex } from "@/lib/album-theme";
import { VERT, FRAG, hexToHsl, hslToRgb, toHex, sampleAccent } from "@/components/album/AlbumGrainient";

// 조정값
export const LOOK = {
  // 색
  tint: 0.5,         // 물드는 세기: 종이 밝기(0) … 앨범 색 밝기(1). 글자 대비가 모자라면 자동으로 덜 물듦
  gap: 0.1,          // 앨범 색이 종이와 비슷한 밝기일 때 벌려 주는 최소 밝기 차
  sat: 0.9,          // 채도 배율
  hue: 28,           // 커버에 강조색이 없을 때, 두 번째 색의 색상을 돌리는 각도
  accentTint: 0.75,  // 두 번째 색(강조색)의 물드는 세기 (tint 의 배)
  accentMix: 0.6,    // 두 번째 색이 덮는 최대 세기
  accentAt: 0.1,     // 두 번째 색이 나타나는 문턱 (낮출수록 넓게 · 앨범 상세는 0.26)
  neutral: 0.12,     // 앨범 대표색의 색기(max-min)가 이보다 낮으면 무채색 커버로 봄 (검정 · 흰색 · 회색 — 판의 절반쯤)
  // 흐름
  sharp: 2.2,        // 경계의 또렷함 (1 = 앨범 상세)
  warp: 1.6,         // 소용돌이 세기
  scale: 0.85,       // 무늬 크기 (작을수록 큰 덩어리)
  wave: 0.18,        // 부드러운 물결 왜곡
  grain: 0.02,       // 셰이더 자체 그레인
  speedIdle: 0.004,  // 멈춰 있을 때의 흐름 속도
  speedPlay: 0.011,  // 재생 중의 흐름 속도 (앨범 상세는 0.008)
  ease: 0.8,         // 판을 바꿀 때 색이 넘어가는 시간 상수(초)
  resolution: 0.5,   // 렌더 해상도 배율
};

const parseRgb = (css) => (css.match(/[\d.]+/g) || [244, 231, 205]).slice(0, 3).map((v) => Number(v) / 255);

// 종이색 · 글자색 · 앨범 색(· 커버 강조색) → 셰이더의 세 색 [큰 흐름, 바탕(종이), 강조]
export function listenTones(hex, paper, ink, accent) {
  const album = normalizeHex(hex), [, , l] = hexToHsl(album), [hp, sp, lp] = hexToHsl(toHex(paper));
  let [h, s] = hexToHsl(album);
  const [ah, as] = accent ? hexToHsl(toHex(accent)) : [0, 0];
  const rgb = [1, 3, 5].map((i) => parseInt(album.slice(i, i + 2), 16) / 255);
  // 무채색 커버(대표색이 검정 · 흰색 · 회색): 회색으로 물들면 종이가 때 탄 것처럼 보임 →
  //  커버 그림에 강조색이 있으면 그 색으로, 없으면 종이와 같은 색상의 짙은(옅은) 톤으로
  const neutral = Math.max(...rgb) - Math.min(...rgb) < LOOK.neutral;
  if (neutral) [h, s] = as > 0.3 ? [ah, as * 0.85] : [hp, sp * 0.7];
  const away = lp > 0.5 ? -1 : 1;   // 종이와 밝기가 비슷하면: 밝은 종이는 어두운 쪽, 어두운 종이는 밝은 쪽으로 벌림
  const light = (k) => { const L = lp + (l - lp) * k; return Math.abs(L - lp) < LOOK.gap ? lp + away * LOOK.gap : L; };
  // 글자색과의 대비가 4.5:1 이 될 때까지 종이색 쪽으로 당김
  const safe = (c) => {
    for (let m = 1; m > 0.05; m -= 0.05) {
      const t = paper.map((v, i) => v + (c[i] - v) * m);
      if (contrastRatio(toHex(t), ink) >= 4.5) return t;
    }
    return paper;
  };
  const main = safe(hslToRgb(h, Math.min(0.9, s * LOOK.sat), light(LOOK.tint)));
  let h3 = h + LOOK.hue, s3 = s * LOOK.sat;
  if (!neutral && as > 0.3) { h3 = ah; s3 = as * LOOK.sat; }
  const third = safe(hslToRgb(h3, Math.min(0.9, s3), light(LOOK.tint * LOOK.accentTint)));
  return [main, paper, third];
}

/** on: 물든 상태 (Listen 무대에 판이 있음) · color: 앨범 대표색 · image: 커버 그림 (강조색을 뽑음) · playing: 재생 중 */
export default function ListenFluid({ on, color, image, playing, className = "" }) {
  const canvasRef = useRef(null);
  const state = useRef({ on: false, color: null, playing: false, accent: null, retone: () => {}, wake: () => {} });

  useEffect(() => {
    const canvas = canvasRef.current, st = state.current;
    const gl = canvas?.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl || gl.isContextLost()) return;   // WebGL2 가 없으면 캔버스의 종이색 바탕만 보임

    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "aPos");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (name) => gl.getUniformLocation(prog, name);
    const U = { res: u("uRes"), time: u("uTime"), c1: u("uC1"), c2: u("uC2"), c3: u("uC3") };
    gl.uniform1f(u("uWarp"), LOOK.warp);
    gl.uniform1f(u("uScale"), LOOK.scale);
    gl.uniform1f(u("uWave"), LOOK.wave);
    gl.uniform1f(u("uGrain"), LOOK.grain);
    gl.uniform1f(u("uAccentMix"), LOOK.accentMix);
    gl.uniform1f(u("uSharp"), LOOK.sharp);
    gl.uniform1f(u("uAccentAt"), LOOK.accentAt);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let target = null, cur = null, wasOn = false, offAt = 0;
    let time = Math.random() * 600, speed = LOOK.speedIdle, raf = 0, last = 0;

    // 종이색 · 글자색은 캔버스의 CSS(--bg · --ink)에서 읽음 → 다크 모드도 그대로 따라감
    const retone = (snap = false) => {
      const cs = getComputedStyle(canvas), paper = parseRgb(cs.backgroundColor), ink = toHex(parseRgb(cs.color));
      if (st.color) target = listenTones(st.color, paper, ink, st.accent);
      else if (!target) target = [paper, paper, paper];
      // 처음 · 꺼져 있다 켜질 때 · 테마가 바뀔 때는 바로 그 색 (나타나는 것은 바깥의 opacity 가 맡음)
      if (!cur || snap || reduced || (st.on && !wasOn)) cur = target.map((c) => [...c]);
      if (wasOn && !st.on) offAt = performance.now();
      wasOn = st.on;
    };
    function draw() {
      gl.uniform3fv(U.c1, cur[0]); gl.uniform3fv(U.c2, cur[1]); gl.uniform3fv(U.c3, cur[2]);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform1f(U.time, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function loop(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const k = 1 - Math.exp(-dt / LOOK.ease);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cur[i][j] += (target[i][j] - cur[i][j]) * k;
      speed += ((st.playing ? LOOK.speedPlay : LOOK.speedIdle) - speed) * (1 - Math.exp(-dt / 1.2));
      time += dt * speed * 10;
      draw();
      // 꺼진 뒤 사라지는 동안(바깥 opacity 전환)까지만 그림
      raf = st.on || now - offAt < 2000 ? requestAnimationFrame(loop) : 0;
    }
    const wake = () => {
      if (!cur) retone();
      if (reduced) { draw(); return; }
      if (!raf && st.on && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    st.retone = retone; st.wake = wake;

    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2) * LOOK.resolution;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (cur) draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(); };
    document.addEventListener("visibilitychange", onVis);
    const theme = new MutationObserver(() => { retone(true); if (!raf) draw(); });
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    retone();
    resize();
    wake();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect(); theme.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      st.retone = () => {}; st.wake = () => {};
      gl.deleteBuffer(buf); gl.deleteProgram(prog);
      // loseContext()는 쓰지 않음 (AlbumGrainient 와 같은 이유: StrictMode 재마운트가 죽은 컨텍스트를 받음)
    };
  }, []);

  useEffect(() => {
    const st = state.current;
    st.on = !!on; st.color = color || null; st.playing = !!playing;
    st.retone(); st.wake();
  }, [on, color, playing]);

  // 커버 그림의 강조색: 도착하면 두 번째 색이 그쪽으로 넘어감
  useEffect(() => {
    const st = state.current;
    st.accent = null;
    let alive = true;
    sampleAccent(image).then((accent) => {
      if (!alive || !accent) return;
      st.accent = accent;
      st.retone(); st.wake();
    });
    return () => { alive = false; };
  }, [image]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none block bg-(--bg) text-(--ink) ${className}`} />;
}
