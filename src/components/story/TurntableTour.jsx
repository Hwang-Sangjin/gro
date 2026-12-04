"use client";
// 스크롤 투어 — Home 방 모델의 턴테이블만 꺼내서, 스크롤하면 카메라가 부품을 차례로 찾아감 (Vinyl A to Z 04)
//  - 모델: 방 GLB(grooves_room_blockout_reveal.glb, Home 을 본 사람은 브라우저에 있음)에서 Turntable_Plinth 만 떼어 씀
//  - 재질 · 빛: Home 과 같은 turntableLook.js (덧붙인 노브 · 버튼 · 피치 · 명판 포함)
//  - 이 투어에서만 붙이는 부품 둘: 안티스케이팅 다이얼 · 큐 레버 (turntableDetails 와 같은 방식, 본체 좌표 m)
//  - 단계(steps)마다: 카메라 자세(초점 부품 둘레의 방위 · 높이 · 거리) · 밝힐 부품(이름) · 이름표 · 움직임(아래 pose())
//  - 마지막 단계의 버튼: 소리를 켜고 바늘을 내림 (Home 의 바늘 소리)
//  - WebGL 을 못 쓰면 글 카드만 (그림 없이도 읽힘)
import { useCallback, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { applyTurntableLook } from "@/components/roomtest/turntableLook";
import { makeEnvironment, makeRecord, drawLabel } from "@/components/roomtest/sleeveParts";
import { createRoomSound } from "@/components/roomtest/roomSound";
import { scrollerOf, useScrollProgress } from "./scroll";

const MODEL_URL = "/models/room/grooves_room_blockout_reveal.glb";
const DECK = 0.0936;                       // 데크 윗면 높이 (본체 기준, turntableDetails.js 와 같은 값)
const PLATTER = { x: -0.0421, z: -0.007 }; // 플래터 가운데
const ARM_SWING = -0.42;                   // 톤암이 판 위로 들어가는 각도 (Home 과 같은 값)
const ARM_LIFT = -0.035;                   // 큐 레버로 들었을 때 톤암 기울기 (rad, 헤드셸 쪽이 약 7mm 뜸)
const RPM = (r) => (r / 60) * Math.PI * 2;
const ACCENT = "#7fc1bd";
// 덧붙이는 부품 자리 (2026-12-04 다시 잼 — 예전 자리는 톤암 받침(반지름 54mm)을 뚫고 들어가 있었음)
//  안티스케이팅: 받침 왼쪽 뒤의 빈 데크 (받침 · 플래터 · 데크 뒤 가장자리와 모두 5mm 이상 떨어짐)
//  큐 레버: 암레스트 오른쪽 · 피치 홈 뒤 (손잡이는 오른쪽(+x)으로 짧게)
const AS = { x: 0.068, z: -0.138 };
const CUE = { x: 0.186, z: -0.036 };
// 톤암에서 기둥 축을 따라 도는 부품 (받침 · 기둥 · 암레스트는 그대로 — 예전엔 톤암 전체를 돌려 받침과 암레스트까지 돌았음)
const SWING = ["Tonearm_Arm", "Tonearm_Cartridge", "Tonearm_Headshell", "Tonearm_Stylus", "Tonearm_Counterweight", "Tonearm_Collar", "Tonearm_GimbalBlock", "Tonearm_GimbalAxle"];
// 화면에서 턴테이블이 들어갈 칸 (넓은 화면: 카드가 왼쪽 → 오른쪽 58% · 세로 화면: 카드가 아래 → 위 56%)
const VIEW = { wide: { fw: 0.58, cx: 0.7 }, tall: { fh: 0.56, cy: 0.3 } };

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const range = (s, a, b) => clamp01((s - a) / (b - a));
const smooth = (x) => x * x * (3 - 2 * x);
const sr = (s, a, b) => smooth(range(s, a, b));

// ── 이 투어에서만 붙이는 부품 (본체의 자식, 좌표는 본체 기준)
function addTourParts(plinth, track) {
  const group = new THREE.Group();
  group.name = "TourParts";
  plinth.add(group);
  const made = [];
  const P = (o) => { const m = new THREE.MeshPhysicalMaterial(o); track(m); return m; };
  const alu = P({ color: "#c9ccd1", roughness: 0.25, metalness: 1 });
  const black = P({ color: "#141416", roughness: 0.4, metalness: 0.35, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const add = (geo, mat, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); made.push(m); return m; };

  // 안티스케이팅: 은색 고리 받침 + 검은 다이얼(돌아감) + 흰 표시선
  const antiSkate = new THREE.Group(); antiSkate.name = "Web_AntiSkate"; antiSkate.position.set(AS.x, DECK, AS.z); group.add(antiSkate);
  add(new THREE.CylinderGeometry(0.0105, 0.0112, 0.0018, 40), alu, 0, 0.0009, 0, antiSkate);
  const dial = new THREE.Group(); dial.position.y = 0.0018; antiSkate.add(dial);
  add(new THREE.CylinderGeometry(0.0082, 0.0086, 0.0062, 40), black, 0, 0.0031, 0, dial);
  add(new THREE.BoxGeometry(0.0012, 0.0004, 0.006), P({ color: "#f1ead8", roughness: 0.6 }), 0, 0.0064, 0.0036, dial);
  // 눈금 점 0 ~ 3 (다이얼 둘레)
  const tick = P({ color: "#ece5d3", roughness: 0.7 });
  for (let i = 0; i <= 6; i++) {
    const a = -Math.PI * 0.75 + (i / 6) * Math.PI * 1.5, r = i % 2 ? 0.0004 : 0.0007;
    add(new THREE.CylinderGeometry(r, r, 0.0002, 10), tick, Math.sin(a) * 0.0135, 0.0001, Math.cos(a) * 0.0135, antiSkate);
  }

  // 큐 레버: 은색 기둥 + 검은 손잡이 막대(들면 올라감)
  const cue = new THREE.Group(); cue.name = "Web_CueLever"; cue.position.set(CUE.x, DECK, CUE.z); group.add(cue);
  add(new THREE.CylinderGeometry(0.0045, 0.005, 0.0022, 28), alu, 0, 0.0011, 0, cue);
  add(new THREE.CylinderGeometry(0.0022, 0.0022, 0.012, 20), alu, 0, 0.0082, 0, cue);
  const turn = new THREE.Group(); turn.position.y = 0.0135; turn.rotation.y = Math.PI / 2; cue.add(turn);   // 손잡이가 오른쪽(+x)을 향함
  const handle = new THREE.Group(); turn.add(handle);
  add(new THREE.BoxGeometry(0.0036, 0.003, 0.014), black, 0, 0, 0.0065, handle);
  add(new THREE.SphereGeometry(0.0024, 16, 12), black, 0, 0, 0.0135, handle);

  return {
    dial, handle,
    dispose() { for (const m of made) { m.geometry.dispose(); } group.removeFromParent(); },
  };
}

/**
 * @param steps [{ focus?: string[], at?: [x,y,z], cam: { az, el, dist }, label?: string }] — 본체 좌표(m) · 각도(도)
 * @param renderCard (step, i) => ReactNode : 단계마다 글 카드
 */
export default function TurntableTour({ steps, renderCard, dropLabel = "Drop the needle" }) {
  const wrapRef = useRef(null), hostRef = useRef(null), labelRef = useRef(null);
  const st = useRef({ s: 0, dropped: false, dropT: 0 }).current;
  const [ready, setReady] = useState(false), [failed, setFailed] = useState(false), [dropped, setDropped] = useState(false);
  const N = steps.length;

  const onProgress = useCallback((p) => { st.s = p * (N - 1); }, [st, N]);
  useScrollProgress(wrapRef, { mode: "scene", onProgress, cssVar: "--tour" });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { setFailed(true); return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setClearColor(0, 0);
    const canvas = renderer.domElement;
    canvas.className = "absolute inset-0 size-full";
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
    scene.add(new THREE.HemisphereLight(0xfff4e2, 0x6d6258, 1.1));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    scene.add(key, key.target);
    const env = makeEnvironment(renderer);
    const sound = createRoomSound();
    st.sound = sound;

    let alive = true, raf = 0, look = null, parts = null, mixer = null, closeAct = null, closeEnd = 0, record = null;
    const tilt = new THREE.Group();   // 수평 단계: 본체를 살짝 기울임 (바닥 가운데 기준)
    scene.add(tilt);
    const overlays = [];               // 밝히는 부품 위에 겹친 빛 (같은 모양, 더하기 혼합)
    const glowMat = new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });

    // 그림자 받는 바닥 (페이지 바탕 위에 옅은 그림자만)
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3, 3), new THREE.ShadowMaterial({ opacity: 0.18 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    scene.add(ground);

    const draco = new DRACOLoader().setDecoderPath("/draco/");
    const loader = new GLTFLoader().setDRACOLoader(draco);
    const cams = [];   // 단계마다 { target, dir, frame } — frame: 화면 칸에 꼭 들어가게 보여 줄 반지름 (m)
    const anchors = []; // 단계마다 이름표 자리 (본체 좌표 → 세계)
    let plinth, arm, swing = null, lid = [], platter, cw, cwBase = 0, cwQ = null;
    const _qz = new THREE.Quaternion(), _zAxis = new THREE.Vector3(0, 0, 1);

    loader.loadAsync(MODEL_URL).then((gltf) => {
      if (!alive) return;
      plinth = gltf.scene.getObjectByName("Turntable_Plinth");
      if (!plinth) throw new Error("no turntable");
      plinth.removeFromParent();
      plinth.position.set(0, 0, 0); plinth.rotation.set(0, 0, 0); plinth.scale.set(1, 1, 1);
      tilt.add(plinth);
      look = applyTurntableLook({ root: tilt, envMap: env, key, renderer, casters: [] });
      parts = addTourParts(plinth, (m) => { m.envMap = env; m.envMapIntensity = 1.7; look.mats.push(m); });
      arm = plinth.getObjectByName("Turntable_Tonearm");
      if (arm) { swing = new THREE.Group(); swing.name = "ArmSwing"; arm.add(swing); for (const n of SWING) { const o = arm.getObjectByName(n); if (o) swing.attach(o); } }
      lid = ["Turntable_DustCover", "Turntable_Hinges"].map((n) => plinth.getObjectByName(n)).filter(Boolean);
      platter = plinth.getObjectByName("Turntable_Platter");
      cw = plinth.getObjectByName("Tonearm_Counterweight"); cwBase = cw?.position.z ?? 0; cwQ = cw?.quaternion.clone();
      // 먼지 덮개 닫힘 동작 (Home 과 같은 Blender 클립)
      mixer = new THREE.AnimationMixer(tilt);
      const close = gltf.animations.find((a) => a.name === "cover_close");
      if (close) {
        closeAct = mixer.clipAction(close); closeAct.setLoop(THREE.LoopOnce, 1); closeAct.clampWhenFinished = true; closeAct.play(); closeAct.paused = true;
        closeEnd = close.duration;
        const tk = close.tracks.find((t) => t.name.endsWith(".quaternion"));
        if (tk) { const n = tk.times.length, v = tk.values, e = (n - 1) * 4; for (let i = 0; i < n; i++) { const d = Math.abs(v[i * 4] * v[e] + v[i * 4 + 1] * v[e + 1] + v[i * 4 + 2] * v[e + 2] + v[i * 4 + 3] * v[e + 3]); if (d > 0.9999) { closeEnd = tk.times[i]; break; } } }
        closeAct.time = 0; mixer.update(0);
      }
      // 판 (Home Hero 와 같은 실제 같은 판): 플래터 매트 위
      // 판 높이: 플래터 메시의 맨 위 (DiscSeat 는 메시가 없는 빈 노드라 예전엔 높이가 -∞ 로 잡혀 판이 안 보였음)
      plinth.updateMatrixWorld(true);
      const seatTop = platter ? new THREE.Box3().setFromObject(platter).max.y : DECK + 0.03;
      const rec = makeRecord(renderer);
      rec.setLabel(drawLabel({ title: "Side A", artist_names: "Grooves" }, "#c9772f"));
      rec.group.traverse((o) => { if (o.isMesh) { o.castShadow = true; for (const m of [o.material].flat()) { m.envMap = env; m.envMapIntensity = 0.42; } } });
      record = { group: rec.group, rec, seatTop };
      rec.group.position.set(PLATTER.x, seatTop + 0.00095, PLATTER.z);
      plinth.add(rec.group);
      // 밝힐 부품마다 겹침 빛
      const byName = new Map();
      plinth.traverse((o) => { if (o.name) byName.set(o.name, o); });
      steps.forEach((step, i) => {
        for (const name of step.glow === false ? [] : step.focus ?? []) {   // glow: false = 큰 부품(플래터)은 빛을 씌우지 않음 (검은 면이 청록색으로 물들었음)
          const o = byName.get(name); if (!o) continue;
          // 먼저 모아 두고 붙임 (traverse 도중에 자식을 붙이면 새 자식까지 다시 돌며 끝없이 붙었음)
          const meshes = [];
          o.traverse((m) => { if (m.isMesh && !m.userData.isGlow) meshes.push(m); });
          for (const m of meshes) {
            if (!m.userData.glow) {
              const g = new THREE.Mesh(m.geometry, glowMat.clone());
              g.userData.isGlow = true; g.renderOrder = 2;
              m.add(g); m.userData.glow = g;
              overlays.push({ mesh: g, steps: new Set() });
            }
            overlays.find((x) => x.mesh === m.userData.glow).steps.add(i);
          }
        }
      });
      // 단계마다 카메라 · 이름표 자리 (쉬는 자세 기준)
      tilt.updateMatrixWorld(true);
      steps.forEach((step) => {
        const box = new THREE.Box3();
        for (const name of step.focus ?? []) { const o = byName.get(name); if (o) box.expandByObject(o); }
        const target = step.at ? new THREE.Vector3(...step.at) : box.isEmpty() ? new THREE.Vector3(0, 0.09, 0) : box.getCenter(new THREE.Vector3());
        const { az, el, frame } = step.cam;
        const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
        const dir = new THREE.Vector3(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a));
        cams.push({ target, dir, frame });
        anchors.push(step.label ? (step.labelAt ? new THREE.Vector3(...step.labelAt) : box.isEmpty() ? target.clone() : new THREE.Vector3(target.x, box.max.y + 0.004, target.z)) : null);
      });
      const bottom = new THREE.Box3().setFromObject(plinth).min.y;
      ground.position.y = bottom;
      setReady(true);
    }).catch((err) => { console.error("[TurntableTour]", err); if (alive) setFailed(true); });

    let fw = 1, fh = 1;
    // 반지름 r 인 구가 화면 칸(fw × fh) 안에 여백 없이 들어가는 거리
    const fitDist = (r) => {
      const v = THREE.MathUtils.degToRad(camera.fov) / 2;
      const vh = Math.atan(Math.tan(v) * fh), hh = Math.atan(Math.tan(v) * camera.aspect * fw);
      return r / Math.sin(Math.min(vh, hh));
    };
    const fit = () => {
      const r = host.getBoundingClientRect();
      const w = Math.max(1, r.width), h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // 넓은 화면: 글 카드가 왼쪽 → 턴테이블은 오른쪽 칸 가운데 · 세로 화면: 카드가 아래 → 위 칸 가운데
      fw = 1; fh = 1;
      if (w >= 1024) { camera.setViewOffset(w, h, -(VIEW.wide.cx - 0.5) * w, 0, w, h); fw = VIEW.wide.fw; }
      else if (h > w) { camera.setViewOffset(w, h, 0, (0.5 - VIEW.tall.cy) * h, w, h); fh = VIEW.tall.fh; }
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(host);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { root: scrollerOf(host), threshold: 0 });
    io.observe(host);
    const ptr = new THREE.Vector2(), ptrS = new THREE.Vector2();
    const onMove = (e) => { if (e.pointerType === "mouse") ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); };
    addEventListener("pointermove", onMove, { passive: true });

    const _t = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), seatW = new THREE.Vector3();
    let spin = 0, omega = 0, lift = 0, last = performance.now(), time = 0;
    // 판 내려오기 (시간으로): recT 0 = 위(안 보임) → 1 = 플래터에 앉음. recSpin = 판의 회전 (공중에서는 거의 안 돎)
    let recT = 0, recWant = 0, recSpin = 0, armK = 0;
    const REC = { from: 0.22, down: 1.7, up: 0.9 };   // 내려오기 시작 높이(m) · 내려오는 시간(초) · 올라가는 시간(초)
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now; time += dt;
      if (!visible || !cams.length) return;
      const s = st.s;
      // 카메라: 두 단계 사이를 부드럽게 (단계 가운데에서는 멈춰 있음)
      const i0 = Math.min(N - 1, Math.floor(s)), i1 = Math.min(N - 1, i0 + 1), f = smooth(range(s - i0, 0.35, 0.95));
      _t.lerpVectors(cams[i0].target, cams[i1].target, f);
      _p.lerpVectors(cams[i0].dir, cams[i1].dir, f).normalize();
      const r = THREE.MathUtils.lerp(cams[i0].frame, cams[i1].frame, f);
      ptrS.lerp(ptr, 1 - Math.exp(-dt * 4));
      _v.copy(_p).multiplyScalar(fitDist(r)).applyAxisAngle(THREE.Object3D.DEFAULT_UP, -ptrS.x * 0.06);   // 마우스를 따라 살짝 둘러봄
      camera.position.copy(_t).add(_v).add(new THREE.Vector3(0, ptrS.y * 0.01, 0));
      camera.lookAt(_t);

      // ── 움직임 (단계 번호는 Story 의 STEPS 순서와 같음)
      // 1 수평: 기울었다가 바로 섬
      tilt.rotation.z = 0.045 * sr(s, 0.45, 0.8) * (1 - sr(s, 0.95, 1.3));
      // 2~: 플래터가 돎 (3 에서 45 로 바뀌었다가 돌아옴)
      const rpm45 = sr(s, 2.95, 3.15) * (1 - sr(s, 3.5, 3.7));
      const want = s > 1.6 && !reduced ? RPM(100 / 3 + (45 - 100 / 3) * rpm45) : 0;
      omega += (want - omega) * (1 - Math.exp(-dt * 2));
      spin += omega * dt;
      if (platter) platter.rotation.y = spin;
      if (record) {
        // 판: 08 단계 화면이 오면 위에서 천천히 내려와 앉음 (2026-12-04 사용자: 예전엔 스크롤 구간에 묶여 순간이동처럼 보였음)
        //  스크롤 위치가 아니라 시간으로 움직임 → 빨리 넘겨도 끝까지 내려옴 · 위로 되돌리면(07 이하) 다시 올라가 사라짐
        if (s > 7.7) recWant = 1; else if (s < 7.45) recWant = 0;
        recT = reduced ? recWant : recWant > recT ? Math.min(1, recT + dt / REC.down) : Math.max(0, recT - dt / REC.up);
        const fall = 1 - Math.pow(1 - recT, 3);                      // 처음엔 조금 빠르게, 닿기 전엔 천천히
        record.group.visible = recT > 0.001;
        record.group.position.y = record.seatTop + 0.00095 + (1 - fall) * REC.from;
        record.group.rotation.set((1 - fall) * 0.06, record.group.rotation.y, (1 - fall) * -0.04);   // 살짝 기운 채 내려와 수평으로 앉음
        recSpin += omega * dt * Math.pow(recT, 6);                    // 앉을 때쯤부터 플래터와 같이 돎
        record.group.rotation.y = recSpin;
      }
      // 6 카운터웨이트: 추가 앞으로 돌며 침압이 0 → 2.0g
      const g = sr(s, 5.55, 5.95);
      if (cw) { cw.position.z = cwBase + 0.002 * g; cw.quaternion.copy(cwQ).multiply(_qz.setFromAxisAngle(_zAxis, g * Math.PI * 1.5)); }
      // 7 안티스케이팅 다이얼: 0 → 2
      const as = sr(s, 6.55, 6.95);
      if (parts) parts.dial.rotation.y = -as * (Math.PI * 1.5) * (2 / 3);
      // 8 큐: 톤암이 판 위로 → 레버를 내리면 천천히 내려앉음 → 다시 들고 돌아옴 / 10: 판 위로 와서 들린 채 기다림 → 버튼으로 내림
      const in8 = sr(s, 7.55, 7.95) * (1 - sr(s, 8.55, 8.95)), in10 = sr(s, 9.55, 9.95);
      const lift8 = Math.max(1 - sr(s, 8.05, 8.4), sr(s, 8.45, 8.6));
      if (st.dropped && s > 9.5) st.dropT = Math.min(1, st.dropT + dt / 1.2); else if (s <= 9.5) { st.dropT = 0; if (st.dropped) { st.dropped = false; setDropped(false); } }
      const liftWant = in10 > 0.01 ? 1 - smooth(st.dropT) : in8 > 0.01 ? lift8 : 0;
      lift += (liftWant - lift) * (1 - Math.exp(-dt * 6));
      if (st.dropped && st.dropT >= 1 && !st.landed) { st.landed = true; sound.needleDown(); }
      if (!st.dropped) st.landed = false;
      // 톤암은 판이 다 앉은 뒤에야 판 위로 (판보다 먼저 들어가던 순서를 바꿈) · 부드럽게 따라감
      const armWant = Math.max(in8, in10) * (recT >= 0.98 ? 1 : 0);
      armK += (armWant - armK) * (1 - Math.exp(-dt * (reduced ? 60 : 3.2)));
      if (swing) { swing.rotation.y = ARM_SWING * armK; swing.rotation.x = ARM_LIFT * lift; }
      if (parts) parts.handle.rotation.x = -0.5 * lift;
      // 9 덮개: 닫혔다가 10 에서 다시 열림
      const lidOn = s > 8.45 && s < 9.6;
      for (const o of lid) o.visible = lidOn;
      if (closeAct && lidOn) { const c = sr(s, 8.65, 9.0) * (1 - sr(s, 9.2, 9.5)); closeAct.time = c * closeEnd; mixer.update(0); }

      // 밝히기: 지금 단계(가까운 쪽) 부품이 숨 쉬듯
      const near = Math.round(s), focusK = 1 - Math.min(1, Math.abs(s - near) * 3);
      const pulse = 0.1 + Math.sin(time * 3) * 0.04;   // 은은하게 (예전 0.22 는 부품 전체를 청록색으로 칠했음)
      for (const o of overlays) o.mesh.material.opacity = o.steps.has(near) ? pulse * focusK : 0;

      // 이름표: 지금 단계의 부품 위치를 화면 좌표로
      const lab = labelRef.current, anc = anchors[near];
      if (lab) {
        if (anc && focusK > 0.2) {
          const v = anc.clone().applyMatrix4(tilt.matrixWorld).project(camera);
          const r = host.getBoundingClientRect();
          lab.style.transform = `translate(${((v.x + 1) / 2) * r.width}px, ${((1 - v.y) / 2) * r.height}px)`;
          lab.style.opacity = String(focusK);
          const extra = near === 6 ? ` · ${(2 * g).toFixed(1)}g` : near === 7 ? ` · ${(2 * as).toFixed(1)}` : near === 3 ? ` · ${rpm45 > 0.5 ? "45" : "33⅓"} RPM` : "";
          const text = steps[near].label + extra;
          if (lab.dataset.text !== text) { lab.dataset.text = text; lab.firstChild.textContent = text; }
        } else lab.style.opacity = "0";
      }

      if (look && plinth) { seatW.set(PLATTER.x, DECK, PLATTER.z).applyMatrix4(tilt.matrixWorld); look.update(seatW, 0, ptrS); }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      removeEventListener("pointermove", onMove);
      look?.dispose(); parts?.dispose();
      for (const o of overlays) { o.mesh.material.dispose(); o.mesh.removeFromParent(); }
      glowMat.dispose();
      scene.traverse((o) => { if (o.isMesh) { o.geometry?.dispose?.(); for (const m of [o.material].flat()) { m?.map?.dispose?.(); m?.dispose?.(); } } });
      env.dispose(); draco.dispose(); sound.dispose(); renderer.dispose(); canvas.remove();
    };
  }, [st, steps, N]);

  const drop = () => {
    if (dropped) { st.sound?.needleUp(); st.dropped = false; setDropped(false); return; }
    st.sound?.setEnabled(true);
    st.dropped = true; st.dropT = 0; setDropped(true);
  };

  return (
    <div ref={wrapRef} className="relative" style={{ "--tour": 0 }}>
      {/* 화면에 붙어 있는 턴테이블 */}
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <div ref={hostRef} className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`} />
        {!ready && !failed && <p className="absolute inset-0 grid place-items-center text-[11px] uppercase tracking-[0.3em] text-(--ink)/45">Setting up the turntable…</p>}
        <div ref={labelRef} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 opacity-0 transition-opacity duration-200">
          <span className="block -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-full bg-(--ink) px-3 py-1 text-[11px] font-semibold tracking-[0.08em] text-(--cream) shadow-md" />
        </div>
      </div>
      {/* 글 카드 (화면 하나에 한 단계). 카드가 화면 가운데를 지날 때 그 단계 */}
      <ol className="relative -mt-[100svh]">
        {steps.map((step, i) => (
          <li key={i} className="flex min-h-[100svh] items-end pb-[8svh] lg:items-center lg:pb-0">
            {/* 제목과 같은 본문 칸 안에 (예전엔 화면 가장자리 기준이라 큰 화면에서 카드만 왼쪽 끝에 붙었음) */}
            <div className="mx-auto w-full max-w-[1500px] px-[clamp(20px,4vw,72px)]">
            <div className={step.hero ? "w-full max-w-[560px]" : "w-full max-w-[420px] rounded-[6px] border-[3px] border-(--ink) bg-(--cream)/92 p-[clamp(1.1rem,2.4vw,1.75rem)] backdrop-blur-sm"}>
              {renderCard(step, i)}
              {i === N - 1 && !failed && (
                <button type="button" onClick={drop} disabled={!ready}
                  className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-(--ink) px-6 text-[12px] font-semibold uppercase tracking-[0.18em] text-(--cream) transition-colors hover:bg-(--accent) disabled:opacity-60">
                  {dropped ? "바늘 올리기" : dropLabel} <span aria-hidden="true">{dropped ? "↑" : "↓"}</span>
                </button>
              )}
            </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
