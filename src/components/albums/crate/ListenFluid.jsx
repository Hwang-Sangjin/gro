"use client";

/* Listen 보기의 배경: 앨범 상세의 흐르는 그라디언트(AlbumGrainient)와 같은 셰이더. 화면 전체(헤더 아래까지)를 한 장으로 덮음
   상세와 다른 점:
   - 색은 바탕색 하나에서 만든 세 층 — 원색 · 진한 색 · 연한 색 (listenPalette.listenTones)
   - 세 번째 층(연한 색)이 상세보다 넓게 나타나 세 층이 화면 어디에나 고루 섞임 (가운데에도 진한 색이 올 수 있음)
   - (꺼 둠) 무대 조명: 연한 층을 재킷 · 판 뒤에 모으고 가장자리는 진한 층 + 큰 덩어리 — 2026-11-30 넣었다가 사용자가 "별로" → LISTEN.spot = 0
   - 판을 바꿀 때마다 색이 바뀜 → 무늬는 그대로 흐르고 색만 부드럽게 넘어감
   나타나고 사라지는 것은 바깥(CrateView)의 opacity 가 맡음
   (2026-11-30 사용자 요청으로 여러 번 고침: 종이색을 남기는 방식 → 상세 배경 그대로 → 3층 → 색 규칙. 무대 조명은 넣었다가 뺌) */
import { useEffect, useRef } from "react";
import { VERT, FRAG, LOOK } from "@/components/album/AlbumGrainient";
import { listenTones } from "./listenPalette";

// 조정값 (나머지 — 속도 · 소용돌이 · 그레인 — 는 앨범 상세의 LOOK 그대로. 색은 listenPalette.ROOM)
export const LISTEN = {
  scale: LOOK.scale,    // 무늬 크기 (작을수록 큰 덩어리) — 상세와 같게. 무대 조명과 같이 0.62 로 키웠다가 되돌림
  third: [-0.04, 0.24], // 연한 색이 나타나는 구간 (낮출수록 넓게 · 상세는 0.02 … 0.5)
  thirdMix: 0.9,        // 연한 색이 덮는 최대 세기 (상세 0.75)
  spot: 0,              // 무대 조명의 세기 (0 = 없음: 세 층이 화면에 고르게). 1.0 으로 써 봤는데 사용자가 별로라고 함 — 다시 켜기 전에 확인
  spotSize: 1.9,        // 조명이 닿는 반지름 (재킷 폭의 배)
  ease: 0.8,            // 판을 바꿀 때 색이 넘어가는 시간 상수(초)
  resolution: 0.45,     // 렌더 해상도 배율 (상세 0.6 — 3D 장면과 같이 돌아서 조금 낮춤)
};

/** on: 켜짐 (Listen 무대에 판이 있음) · color: 앨범 바탕색 · ink: 그 위의 글자색 (album-theme) */
export default function ListenFluid({ on, color, ink, className = "" }) {
  const canvasRef = useRef(null);
  const state = useRef({ on: false, color: null, ink: null, retone: () => {}, wake: () => {} });

  useEffect(() => {
    const canvas = canvasRef.current, st = state.current;
    const gl = canvas?.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl || gl.isContextLost()) return;   // WebGL2 가 없으면 바깥의 단색 바탕만 보임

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
    const U = { res: u("uRes"), time: u("uTime"), c1: u("uC1"), c2: u("uC2"), c3: u("uC3"), spot: u("uSpot") };
    gl.uniform1f(u("uWarp"), LOOK.warp);
    gl.uniform1f(u("uScale"), LISTEN.scale);
    gl.uniform1f(u("uWave"), LOOK.wave);
    gl.uniform1f(u("uGrain"), LOOK.grain);
    gl.uniform1f(u("uAccentMix"), LISTEN.thirdMix);
    gl.uniform2f(u("uThird"), LISTEN.third[0], LISTEN.third[1]);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let target = null, cur = null, wasOn = false, offAt = 0;
    let time = Math.random() * 600, raf = 0, last = 0;

    // 무대의 자리: crateEngine 이 덮개(host)에 적어 둔 CSS 변수 (화면 px) → 캔버스 px (y 는 아래에서 위로)
    const host = canvas.closest("[data-mode]");
    let spot = [0, 0, 1];
    const aim = () => {
      const cs = host ? getComputedStyle(host) : null, num = (k, d) => { const v = parseFloat(cs?.getPropertyValue(k)); return Number.isFinite(v) ? v : d; };
      const W = canvas.clientWidth || 1, H = canvas.clientHeight || 1, k = canvas.width / W;
      const x = num("--listen-stage-x", W * 0.55), y = num("--listen-stage-y", H * 0.42), w = num("--listen-stage-w", Math.min(W, H) * 0.4);
      spot = [x * k, (H - y) * k, (w * LISTEN.spotSize) / Math.min(W, H)];
    };
    const retone = () => {
      aim();
      if (st.color) target = listenTones(st.color, st.ink);
      if (!target) return;
      // 처음 · 꺼져 있다 켜질 때는 바로 그 색 (나타나는 것은 바깥의 opacity 가 맡음)
      if (!cur || reduced || (st.on && !wasOn)) cur = target.map((c) => [...c]);
      if (wasOn && !st.on) offAt = performance.now();
      wasOn = st.on;
    };
    function draw() {
      if (!cur) return;
      gl.uniform3fv(U.c1, cur[0]); gl.uniform3fv(U.c2, cur[1]); gl.uniform3fv(U.c3, cur[2]);
      gl.uniform2f(U.res, canvas.width, canvas.height);
      gl.uniform4f(U.spot, spot[0], spot[1], spot[2], LISTEN.spot);
      gl.uniform1f(U.time, time);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function loop(now) {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const k = 1 - Math.exp(-dt / LISTEN.ease);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cur[i][j] += (target[i][j] - cur[i][j]) * k;
      time += dt * LOOK.speed * 10;
      draw();
      // 꺼진 뒤 사라지는 동안(바깥 opacity 전환)까지만 그림
      raf = st.on || now - offAt < 2000 ? requestAnimationFrame(loop) : 0;
    }
    const wake = () => {
      if (!cur) return;
      if (reduced) { draw(); return; }
      if (!raf && st.on && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(loop); }
    };
    st.retone = retone; st.wake = wake;

    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 2) * LISTEN.resolution;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      aim();
      draw();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const onVis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else wake(); };
    document.addEventListener("visibilitychange", onVis);
    retone();
    resize();
    wake();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      st.retone = () => {}; st.wake = () => {};
      gl.deleteBuffer(buf); gl.deleteProgram(prog);
      // loseContext()는 쓰지 않음 (AlbumGrainient 와 같은 이유: StrictMode 재마운트가 죽은 컨텍스트를 받음)
    };
  }, []);

  useEffect(() => {
    const st = state.current;
    st.on = !!on; st.color = color || null; st.ink = ink || null;
    st.retone(); st.wake();
  }, [on, color, ink]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none block ${className}`} />;
}
