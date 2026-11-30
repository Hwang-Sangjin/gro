"use client";

/* 앨범 상세의 판 — Listen 보기의 판과 같은 것 (sleeveParts.makeRecord: 실제 크기 · 홈 반사 · 커버 색 라벨 · 같은 환경과 조명).
   (2026-11-30 사용자 요청: Listen 의 배경과 vinyl 을 상세에도. 그 전의 상세는 Home 과 같은 잉크 드로잉 판 AlbumVinyl 이었음 — Footer · 404 는 그대로 그 판)
   AlbumVinyl 이 하던 일을 그대로 함:
   - 재생 중이면 앨범 RPM 으로 돌고, 멈추면 관성으로 서서히 멈춤
   - face 가 바뀌면 판을 옆으로 반 바퀴 뒤집음 (snap 이면 바로)
   - lean: 마우스를 따라 커버처럼 살짝 기울어짐 → 기운 만큼 홈의 반사가 흐름
   판은 누워 있고 카메라가 위에서 내려다봄 (Listen 무대와 같은 자세). 움직일 때만 그림 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { makeEnvironment, makeRecord, drawLabel, S } from "@/components/roomtest/sleeveParts";

const LOOK = {
  tilt: 0.16,       // 카메라를 수직에서 앞쪽으로 기울인 각도 (rad) — Listen 무대와 같음
  bleed: 0.09,      // 캔버스가 칸 밖으로 나가는 정도 (칸 폭의 배) — 판 아래 그림자가 잘리지 않게
  size: 0.96,       // 판 지름 / 칸 폭 (실제 LP 와 재킷의 비율)
  key: 4.2, hemi: 1.0, env: 0.9,   // 빛 · 반사 세기 (Listen 무대와 같음)
  lean: 7,          // 마우스가 끝에 있을 때 기우는 각도 (커버와 같은 7°)
  flip: 0.9, lift: 0.06,           // 뒤집는 시간(초) · 뒤집는 동안 떠오르는 정도
};
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** title · artist · color: 라벨 · rpm · playing · face (0 앞 / 1 뒤) · snap · lean: { current: { x, y, wake } } */
export default function AlbumRecord({ title, artist, color, rpm = 33.333, playing = false, face = 0, snap = false, lean = null }) {
  const hostRef = useRef(null);
  const st = useRef({ title, artist, color, rpm, playing, face, snap, sync: () => {} });

  useEffect(() => {
    const host = hostRef.current, s = st.current;
    if (!host) return;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0x000000, 0);
    const canvas = renderer.domElement;
    canvas.className = "absolute block";
    Object.assign(canvas.style, { inset: `${-LOOK.bleed * 100}%`, width: `${(1 + LOOK.bleed * 2) * 100}%`, height: `${(1 + LOOK.bleed * 2) * 100}%` });
    host.append(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.05, 10);
    camera.up.set(0, 0, -1);   // 화면 위 = 판의 뒤쪽
    camera.position.set(0, Math.cos(LOOK.tilt) * 2, Math.sin(LOOK.tilt) * 2);
    camera.lookAt(0, 0, 0);
    const half = (S.disc.r / LOOK.size) * (1 + LOOK.bleed * 2);   // 캔버스 반 폭에 해당하는 길이(m)
    camera.left = -half; camera.right = half; camera.top = half; camera.bottom = -half;
    camera.updateProjectionMatrix();

    const hemi = new THREE.HemisphereLight("#fff6e8", "#b9a88f", LOOK.hemi);
    const key = new THREE.SpotLight("#ffe2b8", LOOK.key, 6, 0.55, 0.6, 1.2);
    key.position.set(0.35, 1.3, 0.9);
    scene.add(hemi, key, key.target);

    const record = makeRecord(renderer);
    const envMap = makeEnvironment(renderer);
    record.group.traverse((o) => { if (o.isMesh) { o.material.envMap = envMap; o.material.envMapIntensity = LOOK.env; } });
    const leanG = new THREE.Group(), flipG = new THREE.Group();
    flipG.add(record.group); leanG.add(flipG); scene.add(leanG);

    // 판 아래의 부드러운 그림자 (기울이거나 뒤집어도 바닥에 그대로)
    const sc = document.createElement("canvas"); sc.width = sc.height = 128;
    const sg = sc.getContext("2d"), grad = sg.createRadialGradient(64, 64, 40, 64, 64, 64);
    grad.addColorStop(0, "rgba(20,14,18,.5)"); grad.addColorStop(0.55, "rgba(20,14,18,.2)"); grad.addColorStop(1, "rgba(20,14,18,0)");
    sg.fillStyle = grad; sg.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(sc);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(S.disc.r * 2.24, S.disc.r * 2.24), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -0.03, 0.006);
    scene.add(shadow);

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let vel = 0, spin = 0, raf = 0, last = 0, dead = false;
    let label = "";
    const flip = { from: s.face * Math.PI, to: s.face * Math.PI, t: 1, face: s.face };
    const leanCur = { x: 0, y: 0 };

    function frame(now) {
      raf = 0;
      if (dead) return;
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      // 돌기: 재생 중이면 앨범 RPM 까지 올라가고, 멈추면 관성으로 섬
      const want = s.playing && !reduced ? (s.rpm / 60) * Math.PI * 2 : 0;
      vel += (want - vel) * (1 - Math.exp(-dt / (s.playing ? 0.6 : 1.1)));
      spin -= vel * dt;
      record.group.rotation.y = spin % (Math.PI * 2);
      // 뒤집기 (화면의 세로축을 중심으로)
      if (flip.t < 1) flip.t = Math.min(1, flip.t + dt / LOOK.flip);
      const k = ease(flip.t);
      flipG.rotation.z = flip.from + (flip.to - flip.from) * k;
      flipG.scale.setScalar(1 + LOOK.lift * Math.sin(Math.PI * k));
      // 기울기: 마우스를 부드럽게 따라감 (오른쪽 · 아래로 가면 그쪽이 멀어짐 — 커버와 같은 방향)
      const gx = lean && !reduced ? lean.current.x || 0 : 0, gy = lean && !reduced ? lean.current.y || 0 : 0;
      const f = 1 - Math.exp(-dt * 9);
      leanCur.x += (gx - leanCur.x) * f; leanCur.y += (gy - leanCur.y) * f;
      leanG.rotation.set(THREE.MathUtils.degToRad(leanCur.y * LOOK.lean), 0, THREE.MathUtils.degToRad(-leanCur.x * LOOK.lean));
      renderer.render(scene, camera);
      const moving = s.playing || Math.abs(vel) > 0.002 || flip.t < 1 || Math.abs(gx - leanCur.x) + Math.abs(gy - leanCur.y) > 0.002;
      if (moving) raf = requestAnimationFrame(frame);
    }
    const wake = () => { if (!raf && !dead) { last = performance.now(); raf = requestAnimationFrame(frame); } };

    // 바뀐 값 반영 (라벨 · 면)
    s.sync = () => {
      const next = `${s.title}|${s.artist}|${s.color}`;
      if (next !== label) { label = next; record.setLabel(drawLabel({ title: s.title, artist_names: s.artist }, s.color || "#bbcbda")); }
      if (flip.face !== s.face) {
        const now = flip.from + (flip.to - flip.from) * ease(flip.t);   // 뒤집는 도중에 또 바뀌어도 지금 각도에서 이어감
        flip.face = s.face;
        if (s.snap || reduced) { flip.from = flip.to = s.face * Math.PI; flip.t = 1; }
        else { flip.from = now; flip.to += Math.PI; flip.t = 0; }   // 같은 방향으로 계속 반 바퀴씩
      }
      wake();
    };
    const l = lean?.current;
    if (l) l.wake = wake;

    const resize = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      wake();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    s.sync();
    resize();

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (l && l.wake === wake) l.wake = undefined;
      s.sync = () => {};
      record.labelMat.map?.dispose(); envMap.dispose(); shadowTex.dispose();
      scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose(); for (const m of [o.material].flat()) { for (const v of Object.values(m)) if (v?.isTexture) v.dispose(); m?.dispose?.(); } } });
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Object.assign(st.current, { title, artist, color, rpm, playing, face, snap });
    st.current.sync();
  }, [title, artist, color, rpm, playing, face, snap]);

  return <div ref={hostRef} className="absolute inset-0" aria-hidden="true" />;
}
