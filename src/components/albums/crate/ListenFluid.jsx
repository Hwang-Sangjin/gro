"use client";

/* Listen 보기의 배경: 앨범 상세의 흐르는 그라디언트(AlbumGrainient)와 같은 그림 — 같은 셰이더 · 같은 조정값 · 같은 3톤(grainientColors)
   다른 점은 하나: 상세는 앨범 하나만 그리지만 여기는 판을 바꿀 때마다 색이 바뀜 → 무늬는 그대로 흐르고 색만 부드럽게 넘어감
   나타나고 사라지는 것은 바깥(CrateView)의 opacity 가 맡음
   (2026-11-30 사용자 요청. 처음엔 종이색을 한 색으로 남겨 종이 사이로 앨범 색이 흐르게 했는데 — "배경색이 남아 있는 게 별로" → 상세 배경 그대로) */
import { useEffect, useRef } from "react";
import { VERT, FRAG, LOOK, grainientColors, sampleAccent } from "@/components/album/AlbumGrainient";

const EASE = 0.8;   // 판을 바꿀 때 색이 넘어가는 시간 상수(초)

/** on: 켜짐 (Listen 무대에 판이 있음) · color: 앨범 바탕색 · ink: 그 위의 글자색 (album-theme) · image: 커버 그림 (강조색을 뽑음) */
export default function ListenFluid({ on, color, ink, image, className = "" }) {
  const canvasRef = useRef(null);
  const state = useRef({ on: false, color: null, ink: null, accent: null, retone: () => {}, wake: () => {} });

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
    gl.uniform1f(u("uAccentMix"), LOOK.accentMix);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let target = null, cur = null, wasOn = false, offAt = 0;
    let time = Math.random() * 600, raf = 0, last = 0;

    const retone = () => {
      if (st.color) target = grainientColors(st.color, st.ink, st.accent);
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
      const k = 1 - Math.exp(-dt / EASE);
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
      const scale = Math.min(window.devicePixelRatio || 1, 2) * LOOK.resolution;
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

  // 커버 그림의 강조색: 도착하면 밝은 톤이 그쪽으로 넘어감 (상세와 같은 규칙)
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

  return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none block ${className}`} />;
}
