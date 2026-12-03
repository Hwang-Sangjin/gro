"use client";
// 선으로 그린 3D 턴테이블 (Vinyl A to Z 손그림 톤): Home 방 GLB 의 턴테이블 모양을 그대로 쓰고, 면은 페이지 바탕색 · 모서리만 테마 선색(--cover-art)으로
//  - 뒤쪽 선이 비치지 않게 면을 바탕색으로 먼저 그리고(polygonOffset), 그 위에 모서리 선(EdgesGeometry)
//  - 연필 느낌: 같은 선을 아주 조금 비켜 한 번 더 옅게 그림
//  - 먼지 덮개 · 경첩은 뺌 (선이 겹쳐 복잡해짐)
//  - 톤암은 팔 부분만 기둥 축으로 돎(받침 · 암레스트는 그대로)
//  - finale: 판(동심원 선)이 놓이고 돎 · drop() 으로 톤암이 판 위로 와서 내려감 + Home 의 바늘 소리
//  - 테마가 바뀌면(data-theme) 색을 다시 읽음 · WebGL 이 없으면 fallback
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { createRoomSound } from "@/components/roomtest/roomSound";
import { scrollerOf } from "./scroll";

const MODEL_URL = "/models/room/grooves_room_blockout_reveal.glb";
const HIDE = /^(Turntable_DustCover|Turntable_DustCover_HingeArms|Turntable_Hinges)$/;
// 톤암에서 기둥 축을 따라 도는 부품 (나머지 — 받침 · 기둥 · 암레스트 · 기둥 옆 받침대 — 는 그대로)
const SWING = ["Tonearm_Arm", "Tonearm_Cartridge", "Tonearm_Headshell", "Tonearm_Stylus", "Tonearm_Counterweight", "Tonearm_Collar", "Tonearm_GimbalBlock", "Tonearm_GimbalAxle"];
const ARM_IN = -0.42;      // 판 위로 들어가는 각도 (Home 과 같은 값)
const ARM_LIFT = -0.03;    // 들린 정도 (rad)
const RPM = (r) => (r / 60) * Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const cssColor = (el, name, fb) => { const v = getComputedStyle(el).getPropertyValue(name).trim(); return v || fb; };

const LineTurntable = forwardRef(function LineTurntable({ finale = false, className = "", fallback = null, label = "선으로 그린 턴테이블" }, ref) {
  const hostRef = useRef(null);
  const api = useRef({ want: 0, dropped: false });
  const [ok, setOk] = useState(false);

  useImperativeHandle(ref, () => ({
    drop() { const a = api.current; a.sound?.setEnabled(true); a.dropped = true; a.dropT = 0; a.landed = false; },
    lift() { const a = api.current; if (a.dropped) a.sound?.needleUp(); a.dropped = false; },
  }), []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor(0, 0);
    const canvas = renderer.domElement;
    canvas.className = "absolute inset-0 size-full";
    canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", label);
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(26, 1, 0.01, 20);
    const fillMat = new THREE.MeshBasicMaterial({ color: "#f4e7cd", polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const lineMat = new THREE.LineBasicMaterial({ color: "#6f8fb6" });
    const ghostMat = new THREE.LineBasicMaterial({ color: "#6f8fb6", transparent: true, opacity: 0.35 });
    // 윤곽선: 둥근 면(톤암 대 · 플래터 옆)은 모서리가 없어 EdgesGeometry 로는 안 그려짐 → 뒷면을 법선 방향으로 조금 부풀려 선색으로 (inverted hull)
    const hullMat = new THREE.MeshBasicMaterial({ color: "#6f8fb6", side: THREE.BackSide });
    hullMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  transformed += normalize(normal) * 0.0011;");   // MeshBasicMaterial 에는 objectNormal 이 없음 → 속성 normal 을 바로 씀
    };
    const owned = [];
    const paint = () => {
      const bg = cssColor(host, "--cream", "#f4e7cd"), ln = cssColor(host, "--cover-art", "#6f8fb6");
      fillMat.color.set(bg); lineMat.color.set(ln); ghostMat.color.set(ln); hullMat.color.set(ln);
    };
    paint();
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    const mq = matchMedia("(prefers-color-scheme: dark)"); mq.addEventListener?.("change", paint);

    // 메시 하나 → 바탕색 면 + 모서리 선 + 옅은 겹선
    const sketch = (mesh, angle = 28) => {
      const g = mesh.geometry;
      const fill = new THREE.Mesh(g, fillMat);
      const eg = new THREE.EdgesGeometry(g, angle); owned.push(eg);
      const line = new THREE.LineSegments(eg, lineMat);
      const ghost = new THREE.LineSegments(eg, ghostMat);
      ghost.position.set(0.00035, 0.0002, -0.0003); ghost.rotation.y = 0.004;
      const hull = new THREE.Mesh(g, hullMat);
      const grp = new THREE.Group(); grp.add(hull, fill, line, ghost);
      grp.position.copy(mesh.position); grp.quaternion.copy(mesh.quaternion); grp.scale.copy(mesh.scale);
      grp.name = mesh.name;
      for (const c of [...mesh.children]) grp.add(c);
      mesh.parent.add(grp); mesh.removeFromParent();
      return grp;
    };

    let alive = true, raf = 0, plinth = null, swing = null, platter = null, record = null, seatY = 0, fitR = 0.3, center = new THREE.Vector3();
    const draco = new DRACOLoader().setDecoderPath("/draco/");
    new GLTFLoader().setDRACOLoader(draco).loadAsync(MODEL_URL).then((gltf) => {
      if (!alive) return;
      plinth = gltf.scene.getObjectByName("Turntable_Plinth");
      if (!plinth) throw new Error("no turntable");
      plinth.removeFromParent();
      plinth.position.set(0, 0, 0); plinth.rotation.set(0, 0, 0); plinth.scale.set(1, 1, 1);
      plinth.traverse((o) => { if (HIDE.test(o.name)) o.visible = false; });
      // 톤암: 팔 부분만 새 축(기둥 자리 = 톤암 그룹 원점)에 모음
      const arm = plinth.getObjectByName("Turntable_Tonearm");
      if (arm) {
        swing = new THREE.Group(); swing.name = "ArmSwing"; arm.add(swing);
        for (const n of SWING) { const o = arm.getObjectByName(n); if (o) swing.attach(o); }
      }
      platter = plinth.getObjectByName("Turntable_Platter");
      const meshes = []; plinth.traverse((o) => { if (o.isMesh && o.visible) meshes.push(o); });
      for (const m of meshes) sketch(m);
      scene.add(plinth);
      plinth.updateMatrixWorld(true);
      // 판 자리: 플래터 맨 위 (DiscSeat 는 빈 노드라 플래터 메시 높이로 잼)
      const pb = new THREE.Box3().setFromObject(platter ?? plinth);
      seatY = pb.max.y;
      const pc = pb.getCenter(new THREE.Vector3());
      if (finale) {
        // 판: 바탕색 원판 + 홈(동심원 선) + 라벨 원
        record = new THREE.Group();
        const R = 0.1505;
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.002, 96), fillMat); owned.push(disc.geometry);
        disc.position.y = 0.001; record.add(disc);
        const ringGeo = (r) => { const pts = []; for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, 0.0021, Math.sin(a) * r)); } const g = new THREE.BufferGeometry().setFromPoints(pts); owned.push(g); return g; };
        for (const r of [R, R - 0.004, 0.128, 0.112, 0.095, 0.078, 0.062, 0.05, 0.048, 0.0036]) record.add(new THREE.Line(ringGeo(r), r === R || r === 0.05 ? lineMat : ghostMat));
        // 한쪽에 빛 띠 (손그림의 판처럼 비스듬한 짧은 빗금)
        const hatch = []; for (let i = 0; i < 14; i++) { const a = 0.5 + i * 0.03, r0 = 0.07 + (i % 4) * 0.015; hatch.push(new THREE.Vector3(Math.cos(a) * r0, 0.0022, Math.sin(a) * r0), new THREE.Vector3(Math.cos(a) * (r0 + 0.03), 0.0022, Math.sin(a) * (r0 + 0.03))); }
        const hg = new THREE.BufferGeometry().setFromPoints(hatch); owned.push(hg);
        record.add(new THREE.LineSegments(hg, lineMat));
        record.position.set(pc.x, seatY, pc.z);
        scene.add(record);
      }
      // 크기 재기: 보이는 것만 (숨긴 먼지 덮개가 들어가면 턴테이블이 작게 잡혔음)
      const box = new THREE.Box3();
      plinth.traverse((o) => { if (o.isMesh && o.parent?.visible !== false) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (v) box.expandByObject(o); } });
      box.getCenter(center);
      fitR = box.getBoundingSphere(new THREE.Sphere()).radius;
      fit();
      setOk(true);
    }).catch((e) => { console.error("[LineTurntable]", e); });

    // 카메라: 턴테이블 전체(경계 구)가 화면 안에 여백을 두고 들어오는 거리
    const VIEW = { az: 0.5, el: 0.62, margin: 1.08 };
    let dist = 1;
    function fit() {
      const r = host.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const v = THREE.MathUtils.degToRad(camera.fov) / 2, hfov = Math.atan(Math.tan(v) * camera.aspect);
      dist = (fitR * VIEW.margin) / Math.sin(Math.min(v, hfov));
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(fit); ro.observe(host);
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { root: scrollerOf(host), threshold: 0 });
    io.observe(host);
    const ptr = new THREE.Vector2(), ptrS = new THREE.Vector2();
    const onMove = (e) => { if (e.pointerType !== "mouse") return; ptr.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); };
    addEventListener("pointermove", onMove, { passive: true });

    const sound = createRoomSound();
    api.current.sound = sound;
    let last = performance.now(), t = 0, spin = 0, omega = 0, armK = 0, lift = 1;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!visible || !plinth) return;
      t += dt;
      ptrS.lerp(ptr, 1 - Math.exp(-dt * 3));
      const az = VIEW.az + (reduced ? 0 : Math.sin(t * 0.18) * 0.12) + ptrS.x * 0.35;
      const el = VIEW.el - ptrS.y * 0.12;
      camera.position.set(center.x + Math.sin(az) * Math.cos(el) * dist, center.y + Math.sin(el) * dist, center.z + Math.cos(az) * Math.cos(el) * dist);
      camera.lookAt(center);
      // 플래터 · 판: 33⅓ 로 돎 (finale 에서만, 히어로는 천천히)
      const want = reduced ? 0 : finale ? RPM(100 / 3) : RPM(4);
      omega += (want - omega) * (1 - Math.exp(-dt * 1.5));
      spin += omega * dt;
      if (platter) platter.rotation.y = spin;
      if (record) record.rotation.y = spin;
      // 톤암 (finale): 화면에 들어오면 판 위로 와서 들린 채 기다리고, drop() 이면 천천히 내려앉음
      const a = api.current;
      if (finale && swing) {
        armK += ((visible ? 1 : 0) - armK) * (1 - Math.exp(-dt * 1.6));
        if (a.dropped) a.dropT = Math.min(1, (a.dropT ?? 0) + dt / 1.4);
        const liftWant = a.dropped ? 1 - smooth(a.dropT) : 1;
        lift += (liftWant - lift) * (1 - Math.exp(-dt * 6));
        if (a.dropped && a.dropT >= 1 && !a.landed) { a.landed = true; sound.needleDown(); }
        swing.rotation.set(ARM_LIFT * lift * armK, ARM_IN * smooth(clamp01(armK)), 0);
      }
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); mo.disconnect(); mq.removeEventListener?.("change", paint);
      removeEventListener("pointermove", onMove);
      scene.traverse((o) => o.geometry?.dispose?.());
      for (const g of owned) g.dispose();
      fillMat.dispose(); lineMat.dispose(); ghostMat.dispose(); hullMat.dispose();
      draco.dispose(); sound.dispose(); renderer.dispose(); canvas.remove();
    };
  }, [finale, label]);

  return (
    <div className={`relative ${className}`}>
      {!ok && fallback && <div className="absolute inset-0">{fallback}</div>}
      <div ref={hostRef} className={`absolute inset-0 transition-opacity duration-1000 ${ok ? "opacity-100" : "opacity-0"}`} />
    </div>
  );
});
export default LineTurntable;
