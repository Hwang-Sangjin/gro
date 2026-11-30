"use client";

/* Listen 보기의 배경: 앨범 상세의 흐르는 그라디언트(AlbumGrainient)와 같은 셰이더. 화면 전체(헤더 아래까지)를 한 장으로 덮음
   상세와 다른 점:
   - 색은 바탕색 하나에서 만든 세 층 — 원색 · 진한 색 · 연한 색 (listenPalette.listenTones)
   - 세 번째 층(연한 색)이 상세보다 넓게 나타나 세 층이 화면 어디에나 고루 섞임 (가운데에도 진한 색이 올 수 있음)
   - (꺼 둠) 무대 조명: 연한 층을 재킷 · 판 뒤에 모으고 가장자리는 진한 층 + 큰 덩어리 — 2026-11-30 넣었다가 사용자가 "별로" → LISTEN.spot = 0
   - 판을 바꿀 때마다 색이 바뀜 → 무늬는 그대로 흐르고 색만 부드럽게 넘어감
   - 마우스에 반응: 실제 유체 계산 (listenFlow.js). 마우스가 지나가면 그 자리의 세 층이 소용돌이치며 늘어나다가 흩어져 사라짐.
     자국의 색은 앨범의 연한 층 · 진한 층 — 새 색은 넣지 않음. 은은하게 (약한 힘 · 옅은 물감 · 금방 잦아듦)
     (2026-11-30: 처음엔 무늬가 끌려갔다 풀리는 방식 → "별로" → Framer 의 Liquid Cursor · WebGL 유체 데모 영상처럼.
      마우스만 — 터치 · 움직임 줄이기 설정 · 실수 텍스처에 못 그리는 기기에서는 반응 없음)
   나타나고 사라지는 것은 바깥(CrateView)의 opacity 가 맡음
   (2026-11-30 사용자 요청으로 여러 번 고침: 종이색을 남기는 방식 → 상세 배경 그대로 → 3층 → 색 규칙. 무대 조명은 넣었다가 뺌) */
import { useEffect, useRef } from "react";
import { VERT, FRAG, LOOK } from "@/components/album/AlbumGrainient";
import { listenTones } from "./listenPalette";
import { createFlow } from "./listenFlow";

// 조정값 (나머지 — 속도 · 소용돌이 · 그레인 — 는 앨범 상세의 LOOK 그대로. 색은 listenPalette.ROOM)
export const LISTEN = {
  scale: LOOK.scale,    // 무늬 크기 (작을수록 큰 덩어리) — 상세와 같게. 무대 조명과 같이 0.62 로 키웠다가 되돌림
  third: [-0.04, 0.24], // 연한 색이 나타나는 구간 (낮출수록 넓게 · 상세는 0.02 … 0.5)
  thirdMix: 0.9,        // 연한 색이 덮는 최대 세기 (상세 0.75)
  spot: 0,              // 무대 조명의 세기 (0 = 없음: 세 층이 화면에 고르게). 1.0 으로 써 봤는데 사용자가 별로라고 함 — 다시 켜기 전에 확인
  spotSize: 1.9,        // 조명이 닿는 반지름 (재킷 폭의 배)
  ease: 0.8,            // 판을 바꿀 때 색이 넘어가는 시간 상수(초)
  // 마우스 반응 (유체 계산). 은은하게 맞춘 값 — 참고한 효과들은 force 6000 · curl 30 쯤으로 훨씬 셈
  flow: true,           // false = 반응 없음
  flowForce: 2600,      // 마우스가 물을 미는 힘 (클수록 멀리 · 세게 흐름)
  flowDye: 0.34,        // 한 번 지나갈 때 떨어뜨리는 물감의 양 (자국의 진하기)
  flowMix: 0.7,         // 물감이 색을 덮는 최대 세기 (1 = 자국이 연한 층 · 진한 층 색 그대로)
  flowWarp: 0.0005,     // 흐름이 바탕 무늬를 미는 정도
  flowRadius: 0.22,     // 한 번에 닿는 넓이
  flowCurl: 16,         // 소용돌이가 살아나는 정도
  flowVelDecay: 0.9,    // 흐름이 잦아드는 빠르기 (클수록 금방 멈춤)
  flowDyeDecay: 1.3,    // 자국이 사라지는 빠르기 (클수록 금방 사라짐)
  flowSwap: 1.1,        // 자국의 색이 연한 층 ↔ 진한 층으로 바뀌는 주기의 빠르기
  flowRest: 7,          // 마우스가 멈춘 뒤 이 시간(초)이 지나면 계산을 쉼
  // 재생 연동: 재생 중에는 판 둘레를 도는 한 점에서 흐름이 계속 흘러나옴 (판이 도는 방향으로 감김). 멈추면 저절로 잦아듦
  //  YouTube 는 소리 데이터를 주지 않아서 박자 · 음량에 맞추는 것은 아님 — 재생 여부 · 곡이 바뀌는 순간만 앎
  play: true,           // false = 재생과 무관
  playTurn: 2.6,        // 흐름이 나오는 점이 판 둘레를 도는 빠르기 (rad/초 · 33⅓ RPM 은 3.5)
  playRing: 1.02,       // 그 점이 도는 반지름 (판 반지름의 배 — 1 보다 조금 커야 판 밖에서 보임)
  playEvery: 0.05,      // 흐름을 한 번 떨어뜨리는 간격(초)
  playForce: 11,        // 판이 도는 방향으로 미는 힘
  playOut: 4,           // 바깥으로 미는 힘
  playDye: 0.04,        // 한 번에 떨어뜨리는 물감의 양
  burst: 38,            // 재생을 시작할 때 · 곡이 바뀔 때 한 번 퍼지는 힘
  burstDye: 0.16,       // 그때의 물감 양
  resolution: 0.45,     // 렌더 해상도 배율 (상세 0.6 — 3D 장면과 같이 돌아서 조금 낮춤)
};

/**
 * on: 켜짐 (Listen 무대에 판이 있음) · color: 앨범 바탕색 · ink: 그 위의 글자색 (album-theme)
 * playing: 지금 이 판을 틀고 있음 · track: 재생목록에서 몇 번째 곡인지 (바뀌면 한 번 퍼짐)
 * source: () => { x, y, r } | null — 판의 가운데와 반지름 (화면 px). 재생 중의 흐름이 여기서 나옴
 */
export default function ListenFluid({ on, color, ink, playing = false, track = null, source = null, className = "" }) {
  const canvasRef = useRef(null);
  const state = useRef({ on: false, color: null, ink: null, playing: false, track: null, source: null, retone: () => {}, wake: () => {}, burst: () => {} });
  state.current.source = source;

  useEffect(() => {
    const canvas = canvasRef.current, st = state.current;
    const gl = canvas?.getContext("webgl2", { antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl || gl.isContextLost()) return;   // WebGL2 가 없으면 바깥의 단색 바탕만 보임

    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canFlow = LISTEN.flow && !reduced && matchMedia("(hover: hover) and (pointer: fine)").matches;
    // 마우스 반응은 여기서만 켬 (앨범 상세의 셰이더에는 들어가지 않음)
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, canFlow ? FRAG.replace("#version 300 es", "#version 300 es\n#define FLOW") : FRAG));
    gl.bindAttribLocation(prog, 0, "aPos");   // 유체 계산의 셰이더들과 같은 자리 (삼각형 하나를 같이 씀)
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (name) => gl.getUniformLocation(prog, name);
    const U = { res: u("uRes"), time: u("uTime"), c1: u("uC1"), c2: u("uC2"), c3: u("uC3"), spot: u("uSpot"), flowVel: u("uFlowVel"), flowDye: u("uFlowDye") };
    gl.uniform1f(u("uWarp"), LOOK.warp);
    gl.uniform1f(u("uScale"), LISTEN.scale);
    gl.uniform1f(u("uWave"), LOOK.wave);
    gl.uniform1f(u("uGrain"), LOOK.grain);
    gl.uniform1f(u("uAccentMix"), LISTEN.thirdMix);
    gl.uniform2f(u("uFlow"), LISTEN.flowWarp, LISTEN.flowMix);
    gl.uniform2f(u("uThird"), LISTEN.third[0], LISTEN.third[1]);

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
    // 마우스 반응: 지나간 자리에 속도와 물감을 떨어뜨림. 물감은 시간에 따라 연한 층 ↔ 진한 층을 오감 → 자국 안에 두 색이 같이 감김
    let flow = canFlow ? createFlow(gl, { simRes: 128, dyeRes: 384, curl: LISTEN.flowCurl, iterations: 16, velocityDecay: LISTEN.flowVelDecay, dyeDecay: LISTEN.flowDyeDecay, radius: LISTEN.flowRadius }) : null;
    let lastPt = null, stirredAt = -1e9, resting = true;
    const onMove = (e) => {
      if (!flow?.ok || !st.on || (e.pointerType && e.pointerType !== "mouse")) return;
      const r = canvas.getBoundingClientRect(), now = performance.now();
      if (!r.width || !r.height) return;
      const x = (e.clientX - r.left) / r.width, y = 1 - (e.clientY - r.top) / r.height, was = lastPt;
      lastPt = { x, y, t: now };
      if (!was || now - was.t > 120) return;   // 처음 · 멈췄다 다시 움직임: 여기서부터 잼
      const a = r.width / r.height;
      let dx = x - was.x, dy = y - was.y;
      if (a < 1) dx *= a; else dy /= a;
      const speed = Math.min(1, Math.hypot(dx, dy) * 60), k = (now / 1000) * LISTEN.flowSwap;
      if (speed < 0.01) return;
      const amount = LISTEN.flowDye * speed;   // 천천히 움직이면 물감도 조금만
      flow.splat(x, y, dx * LISTEN.flowForce, dy * LISTEN.flowForce, amount * (0.5 + 0.5 * Math.sin(k)), amount * (0.5 - 0.5 * Math.sin(k)));
      stirredAt = now; resting = false;
    };
    if (flow) window.addEventListener("pointermove", onMove, { passive: true });
    // 재생 연동: 판의 자리(st.source)를 캔버스 좌표(0…1, y 는 아래에서 위로)로. 화면 밖이면 null
    const disc = () => {
      const src = LISTEN.play && flow?.ok ? st.source?.() : null, r = canvas.getBoundingClientRect();
      if (!src || !r.width || !r.height || !(src.r > 0)) return null;
      const x = (src.x - r.left) / r.width, y = 1 - (src.y - r.top) / r.height;
      if (x < -0.2 || x > 1.2 || y < -0.2 || y > 1.2) return null;
      return { x, y, rx: (src.r * LISTEN.playRing) / r.width, ry: (src.r * LISTEN.playRing) / r.height };
    };
    let turn = Math.random() * 6.28, sinceDrop = 0;
    // 판 둘레의 한 점(각도 a)에 흐름을 떨어뜨림: around = 판이 도는 방향(화면에서 시계 방향)의 힘 · out = 바깥으로의 힘
    const drop = (d, a, around, out, dye, now) => {
      const c = Math.cos(a), s = Math.sin(a), k = (now / 1000) * LISTEN.flowSwap;
      flow.splat(d.x + c * d.rx, d.y + s * d.ry, s * around + c * out, -c * around + s * out, dye * (0.5 + 0.5 * Math.sin(k)), dye * (0.5 - 0.5 * Math.sin(k)));
      stirredAt = now; resting = false;
    };
    // 재생을 시작할 때 · 곡이 바뀔 때: 판 둘레 전체에서 한 번 퍼짐
    st.burst = () => {
      const d = st.on ? disc() : null, now = performance.now();
      if (!d) return;
      for (let i = 0; i < 10; i++) drop(d, turn + (i / 10) * Math.PI * 2, LISTEN.burst * 0.4, LISTEN.burst, LISTEN.burstDye, now);
    };
    function draw() {
      if (!cur) return;
      gl.useProgram(prog);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      if (flow?.ok) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, flow.velocity); gl.uniform1i(U.flowVel, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, flow.dye); gl.uniform1i(U.flowDye, 1);
      }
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
      // 재생 중: 판 둘레를 도는 점에서 흐름이 조금씩 계속 나옴
      if (st.playing && st.on) {
        turn -= dt * LISTEN.playTurn; sinceDrop += dt;
        if (sinceDrop >= LISTEN.playEvery) {
          sinceDrop = 0;
          const d = disc();
          if (d) drop(d, turn, LISTEN.playForce, LISTEN.playOut, LISTEN.playDye, now);
        }
      }
      // 유체 한 걸음. 마우스 · 재생이 멈추고 한참 지나면 남은 것을 지우고 쉼
      if (flow?.ok && !resting) {
        if (now - stirredAt < LISTEN.flowRest * 1000) flow.step(Math.max(dt, 0.004));
        else { flow.clear(); resting = true; }
      }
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
      if (flow) { flow.size(canvas.width / canvas.height); resting = true; if (!flow.ok) { flow.dispose(); flow = null; } }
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
    canvas.dataset.ready = "true";   // 처음 그린 뒤 (앨범 상세는 이때부터 서서히 나타나게 함)

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pointermove", onMove);
      flow?.dispose();
      st.retone = () => {}; st.wake = () => {}; st.burst = () => {};
      delete canvas.dataset.ready;
      gl.deleteBuffer(buf); gl.deleteProgram(prog);
      // loseContext()는 쓰지 않음 (AlbumGrainient 와 같은 이유: StrictMode 재마운트가 죽은 컨텍스트를 받음)
    };
  }, []);

  useEffect(() => {
    const st = state.current;
    st.on = !!on; st.color = color || null; st.ink = ink || null;
    st.retone(); st.wake();
  }, [on, color, ink]);

  // 재생 시작 · 곡 바뀜 → 한 번 퍼짐 (멈추는 것은 흐름이 저절로 잦아듦)
  useEffect(() => {
    const st = state.current, started = !!playing && !st.playing, next = !!playing && st.playing && track != null && st.track != null && track !== st.track;
    st.playing = !!playing; st.track = track;
    if (started || next) st.burst();
  }, [playing, track]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`pointer-events-none block ${className}`} />;
}
