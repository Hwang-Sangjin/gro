"use client";

/* Listen 보기의 배경: 앨범 상세의 흐르는 그라디언트(AlbumGrainient)와 같은 셰이더 · 같은 움직임. 화면 전체(헤더 아래까지)를 한 장으로 덮음
   상세와 다른 점:
   - 색은 커버 색 하나에서 만든 세 층 — 원색 · 원색보다 진한 색 · 원색보다 연한 색 (색상은 돌리지 않고, 커버 그림의 강조색도 섞지 않음)
   - 세 번째 층(연한 색)이 상세보다 넓게 나타나 세 층이 고루 보임
   - 판을 바꿀 때마다 색이 바뀜 → 무늬는 그대로 흐르고 색만 부드럽게 넘어감
   나타나고 사라지는 것은 바깥(CrateView)의 opacity 가 맡음
   (2026-11-30 사용자 요청. 종이색을 한 색으로 남기는 방식 → "배경색이 남아 있는 게 별로" → 상세 배경 → "원색 · 연한색 · 진한색 3층으로") */
import { useEffect, useRef } from "react";
import { contrastRatio } from "@/lib/album-theme";
import { VERT, FRAG, LOOK, hexToHsl, hslToRgb, toHex } from "@/components/album/AlbumGrainient";

// 조정값 (나머지 — 속도 · 소용돌이 · 무늬 크기 · 그레인 — 는 앨범 상세의 LOOK 그대로)
export const LISTEN = {
  step: 0.13,           // 진한 색 · 연한 색이 원색에서 벌어지는 밝기 차 (HSL L)
  third: [-0.04, 0.24], // 연한 색이 나타나는 구간 (낮출수록 넓게 · 상세는 0.02 … 0.5)
  thirdMix: 0.9,        // 연한 색이 덮는 최대 세기 (상세 0.75)
  ease: 0.8,            // 판을 바꿀 때 색이 넘어가는 시간 상수(초)
  resolution: 0.45,     // 렌더 해상도 배율 (상세 0.6 — 3D 장면과 같이 돌아서 조금 낮춤)
};

// 커버 색 → [원색, 진한 색, 연한 색]. 글자색(ink)과의 대비가 4.5:1 아래로 떨어지면 그 층만 원색 쪽으로 당김
export function listenTones(hex, ink) {
  const [h, s, l] = hexToHsl(hex), st = LISTEN.step;
  const tone = (d) => hslToRgb(h, s, l + d);
  const safe = (d) => {
    for (let k = 1; k > 0.05; k -= 0.1) { const c = tone(d * k); if (!ink || contrastRatio(toHex(c), ink) >= 4.5) return c; }
    return tone(0);
  };
  // 아주 어두운 커버는 더 진해질 여지가, 아주 밝은 커버는 더 연해질 여지가 없음 → 두 층을 같은 쪽으로 (조금 · 많이)
  let down = -st, up = st;
  if (l - st < 0.05) { down = st * 0.5; up = st * 1.3; }
  else if (l + st > 0.95) { up = -st * 0.5; down = -st * 1.3; }
  return [tone(0), safe(down), safe(up)];
}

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
    const U = { res: u("uRes"), time: u("uTime"), c1: u("uC1"), c2: u("uC2"), c3: u("uC3") };
    gl.uniform1f(u("uWarp"), LOOK.warp);
    gl.uniform1f(u("uScale"), LOOK.scale);
    gl.uniform1f(u("uWave"), LOOK.wave);
    gl.uniform1f(u("uGrain"), LOOK.grain);
    gl.uniform1f(u("uAccentMix"), LISTEN.thirdMix);
    gl.uniform2f(u("uThird"), LISTEN.third[0], LISTEN.third[1]);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let target = null, cur = null, wasOn = false, offAt = 0;
    let time = Math.random() * 600, raf = 0, last = 0;

    const retone = () => {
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
