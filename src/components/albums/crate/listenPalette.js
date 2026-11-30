// Listen 보기의 색 규칙 (2026-11-30 사용자와 정함 — 커버 대표색을 그대로 화면 전체에 쓰니 앨범마다 인상 차이가 너무 컸음:
//  검정 · 흰색 커버(판의 절반쯤)는 fluid 가 안 보이는 단색 벽이 되고, 원색 커버는 서비스의 종이 · 잉크 톤과 따로 놀았음)
//  1) roomColor: 커버 대표색 → 화면의 바탕색. 밝기 · 채도에 위아래 한계를 두고, 브랜드의 브라운 / 크림을 조금 섞음.
//     무채색 커버는 커버 그림의 강조색에서 색상만 옅게 빌려옴 (없으면 브랜드 색상)
//  2) listenTones: 바탕색 → fluid 의 세 층 (원색 · 진한 색 · 연한 색). 어두운 색일수록 밝기 차를 크게,
//     연한 층은 따뜻한 쪽 · 진한 층은 차가운 쪽으로 색상을 살짝 틂
import { contrastRatio, normalizeHex } from "@/lib/album-theme";
import { hexToHsl, hslToRgb, toHex } from "@/components/album/AlbumGrainient";

// 조정값
export const ROOM = {
  lMin: 0.17,      // 바탕색 밝기(HSL L)의 아래 한계 — 검정 커버는 깊은 차콜
  lMax: 0.85,      // 위 한계 — 흰 커버는 아이보리 (종이색 0.88 보다 조금 아래)
  sMax: 0.72,      // 채도의 위 한계
  brand: 0.12,     // 브랜드 색을 섞는 비율 (어두운 바탕 = 브라운, 밝은 바탕 = 크림)
  neutral: 0.12,   // 대표색의 색기(max-min)가 이보다 낮으면 무채색 커버
  borrow: 0.3,     // 무채색 커버가 강조색에서 빌려오는 채도의 비율
  // 세 층
  step: 0.1,       // 밝은 바탕에서 층 사이의 밝기 차
  stepDark: 0.09,  // 어두운 바탕일수록 더해지는 밝기 차 (가장 어두울 때 step + stepDark)
  hue: 8,          // 연한 층 → 따뜻한 쪽(45°), 진한 층 → 차가운 쪽(250°)으로 트는 최대 각도
};
const INK = [76, 64, 74].map((v) => v / 255), CREAM = [244, 231, 205].map((v) => v / 255);
const [INK_H] = hexToHsl("#4c404a"), [CREAM_H] = hexToHsl("#f4e7cd");
const clamp = (a, v, b) => Math.min(b, Math.max(a, v));
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

export function isNeutral(hex) {
  const c = rgbOf(normalizeHex(hex));
  return Math.max(...c) - Math.min(...c) < ROOM.neutral;
}

/** 커버 대표색 (· 커버 그림의 강조색 [r,g,b] 0…1) → 화면 바탕색 hex */
export function roomColor(hex, accent) {
  const cover = normalizeHex(hex);
  let [h, s, l] = hexToHsl(cover);
  if (isNeutral(cover)) {
    const [ah, as] = accent ? hexToHsl(toHex(accent)) : [0, 0];
    if (as > 0.3) { h = ah; s = Math.min(1, as) * ROOM.borrow; }
    else if (l < 0.5) { h = INK_H; s = 0.1; }
    else { h = CREAM_H; s = 0.35; }
  }
  s = Math.min(s, ROOM.sMax);
  l = clamp(ROOM.lMin, l, ROOM.lMax);
  const brand = l < 0.5 ? INK : CREAM;
  return toHex(hslToRgb(h, s, l).map((v, i) => v + (brand[i] - v) * ROOM.brand));
}

// 색상을 목표 각도 쪽으로 최대 max 도 돌림 (가까운 방향으로)
function toward(h, goal, max) {
  const d = ((goal - h + 540) % 360) - 180;
  return h + clamp(-max, d, max);
}

/** 바탕색 → [원색, 진한 색, 연한 색] (0…1 rgb). 글자색(ink)과의 대비가 4.5:1 아래로 떨어지면 그 층만 원색 쪽으로 당김 */
export function listenTones(hex, ink) {
  const [h, s, l] = hexToHsl(hex);
  const st = ROOM.step + ROOM.stepDark * (1 - l);
  // 한쪽으로 여지가 모자라면 (아주 어둡거나 아주 밝음) 모자란 만큼을 반대쪽 층에 더 줌
  let down = Math.min(st, Math.max(0, l - 0.07)), up = Math.min(st * 1.15, Math.max(0, 0.93 - l));
  if (down < st) up = Math.min(0.93 - l, up + (st - down) * 0.6);
  if (up < st) down = Math.min(l - 0.07, down + (st - up) * 0.6);
  const tone = (d, hue, sat) => hslToRgb(h + (hue - h) * Math.min(1, Math.abs(d) / st), s * sat, l + d);
  const safe = (d, hue, sat) => {
    for (let k = 1; k > 0.05; k -= 0.1) { const c = tone(d * k, hue, sat); if (!ink || contrastRatio(toHex(c), ink) >= 4.5) return c; }
    return hslToRgb(h, s, l);
  };
  return [hslToRgb(h, s, l), safe(-down, toward(h, 250, ROOM.hue), 1.05), safe(up, toward(h, 45, ROOM.hue), 0.92)];
}
