// Listen 배경의 마우스 반응: 작은 격자 위의 유체 계산 (Stam 의 Stable Fluids — 속도를 스스로 실어 나르고, 압력으로 발산을 없애고, 소용돌이를 살림)
//  마우스가 지나가면 그 자리에 속도와 "물감"을 떨어뜨림 → 물감이 소용돌이치며 늘어나다가 흩어져 사라짐
//  (2026-11-30 사용자 요청: 참고 = Framer 의 Liquid Cursor · WebGL 유체 데모 영상. 그 전의 "무늬가 끌려갔다 풀리는" 방식은 별로라고 함)
//  여기서는 계산만 함. 그리는 것은 ListenFluid 의 배경 셰이더가 두 텍스처(속도 · 물감)를 읽어서 함
//   물감은 두 칸: r = 연한 층 쪽으로, g = 진한 층 쪽으로 — 새 색을 넣지 않고 앨범의 세 층 안에서만 움직임
//  WebGL2 + 반정밀 실수 텍스처에 그릴 수 있어야 함 (EXT_color_buffer_float / half_float). 안 되면 null → 반응 없음

const VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vUv;
out vec4 o;
uniform vec2 uTexel;
`;
const FS = {
  // 한 점 둘레에 값을 더함 (속도 · 물감)
  splat: `${HEAD}
uniform sampler2D uTarget;
uniform float uAspect, uRadius;
uniform vec3 uValue;
uniform vec2 uPoint;
void main() {
  vec2 p = vUv - uPoint;
  p.x *= uAspect;
  o = vec4(texture(uTarget, vUv).xyz + exp(-dot(p, p) / uRadius) * uValue, 1.0);
}`,
  // 속도를 따라 거슬러 올라간 자리의 값을 가져옴 + 조금씩 잦아듦
  advect: `${HEAD}
uniform sampler2D uVelocity, uSource;
uniform float uDt, uDecay;
void main() {
  vec2 from = vUv - uDt * texture(uVelocity, vUv).xy * uTexel;
  o = texture(uSource, from) / (1.0 + uDecay * uDt);
}`,
  curl: `${HEAD}
uniform sampler2D uVelocity;
void main() {
  float l = texture(uVelocity, vUv - vec2(uTexel.x, 0.0)).y, r = texture(uVelocity, vUv + vec2(uTexel.x, 0.0)).y;
  float b = texture(uVelocity, vUv - vec2(0.0, uTexel.y)).x, t = texture(uVelocity, vUv + vec2(0.0, uTexel.y)).x;
  o = vec4(0.5 * ((r - l) - (t - b)), 0.0, 0.0, 1.0);
}`,
  // 소용돌이가 계산 중에 뭉개지지 않게 다시 밀어 줌
  vorticity: `${HEAD}
uniform sampler2D uVelocity, uCurl;
uniform float uStrength, uDt;
void main() {
  float l = texture(uCurl, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uCurl, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uCurl, vUv - vec2(0.0, uTexel.y)).x, t = texture(uCurl, vUv + vec2(0.0, uTexel.y)).x;
  float c = texture(uCurl, vUv).x;
  vec2 f = 0.5 * vec2(abs(t) - abs(b), abs(r) - abs(l));
  f = f / (length(f) + 0.0001) * uStrength * c;
  f.y = -f.y;
  o = vec4(clamp(texture(uVelocity, vUv).xy + f * uDt, -1000.0, 1000.0), 0.0, 1.0);
}`,
  divergence: `${HEAD}
uniform sampler2D uVelocity;
void main() {
  vec2 L = vUv - vec2(uTexel.x, 0.0), R = vUv + vec2(uTexel.x, 0.0), B = vUv - vec2(0.0, uTexel.y), T = vUv + vec2(0.0, uTexel.y);
  vec2 c = texture(uVelocity, vUv).xy;
  float l = texture(uVelocity, L).x, r = texture(uVelocity, R).x, b = texture(uVelocity, B).y, t = texture(uVelocity, T).y;
  // 가장자리는 벽 (밖으로 나가는 속도는 되튐)
  if (L.x < 0.0) l = -c.x;
  if (R.x > 1.0) r = -c.x;
  if (B.y < 0.0) b = -c.y;
  if (T.y > 1.0) t = -c.y;
  o = vec4(0.5 * (r - l + t - b), 0.0, 0.0, 1.0);
}`,
  pressure: `${HEAD}
uniform sampler2D uPressure, uDivergence;
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x, t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  o = vec4((l + r + b + t - texture(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}`,
  gradient: `${HEAD}
uniform sampler2D uPressure, uVelocity;
void main() {
  float l = texture(uPressure, vUv - vec2(uTexel.x, 0.0)).x, r = texture(uPressure, vUv + vec2(uTexel.x, 0.0)).x;
  float b = texture(uPressure, vUv - vec2(0.0, uTexel.y)).x, t = texture(uPressure, vUv + vec2(0.0, uTexel.y)).x;
  o = vec4(texture(uVelocity, vUv).xy - 0.5 * vec2(r - l, t - b), 0.0, 1.0);
}`,
  scale: `${HEAD}
uniform sampler2D uTarget;
uniform float uValue;
void main() { o = uValue * texture(uTarget, vUv); }`,
};

/**
 * gl: 배경 셰이더와 같은 WebGL2 컨텍스트 (꼭짓점 속성 0번 = 화면을 덮는 삼각형이 이미 묶여 있어야 함)
 * opt: { simRes, dyeRes (짧은 변의 칸 수) · curl · iterations · velocityDecay · dyeDecay · radius }
 */
export function createFlow(gl, opt) {
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) return null;
  const made = [];
  const program = (src) => {
    const p = gl.createProgram();
    for (const [type, text] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, src]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s);
    }
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    made.push(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  };
  const P = {};
  for (const [k, src] of Object.entries(FS)) { P[k] = program(src); if (!P[k]) { for (const p of made) gl.deleteProgram(p); return null; } }

  const target = (w, h, internal, format, filter) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, gl.HALF_FLOAT, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo, w, h, ok };
  };
  const pair = (...a) => { let read = target(...a), write = target(...a); return { get read() { return read; }, get write() { return write; }, swap() { [read, write] = [write, read]; } }; };
  const free = (t) => { if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); } };
  let vel = null, dye = null, prs = null, div = null, curl = null, aspect = 1, ok = true;
  const dropAll = () => { for (const t of [vel?.read, vel?.write, dye?.read, dye?.write, prs?.read, prs?.write, div, curl]) free(t); vel = dye = prs = div = curl = null; };

  // 묶기 · 그리기
  const tex = (prog, name, t, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform1i(prog.u[name], unit); };
  const use = (prog, t) => { gl.useProgram(prog.p); gl.uniform2f(prog.u.uTexel, 1 / t.w, 1 / t.h); };
  const blit = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h); gl.drawArrays(gl.TRIANGLES, 0, 3); };

  return {
    get ok() { return ok; },
    get velocity() { return vel.read.tex; },
    get dye() { return dye.read.tex; },
    /** 화면 비율(가로 / 세로)에 맞춰 격자를 다시 만듦 (그동안의 흐름은 지워짐) */
    size(a) {
      aspect = a || 1;
      const dims = (res) => (aspect > 1 ? [Math.round(res * aspect), res] : [res, Math.round(res / aspect)]);
      dropAll();
      const [sw, sh] = dims(opt.simRes), [dw, dh] = dims(opt.dyeRes);
      vel = pair(sw, sh, gl.RG16F, gl.RG, gl.LINEAR);
      dye = pair(dw, dh, gl.RG16F, gl.RG, gl.LINEAR);
      prs = pair(sw, sh, gl.R16F, gl.RED, gl.NEAREST);
      div = target(sw, sh, gl.R16F, gl.RED, gl.NEAREST);
      curl = target(sw, sh, gl.R16F, gl.RED, gl.NEAREST);
      ok = vel.read.ok && dye.read.ok && prs.read.ok;
    },
    /** 한 점에 속도(vx, vy)와 물감(light, dark)을 떨어뜨림. x · y 는 0…1 (y 는 아래에서 위로) */
    splat(x, y, vx, vy, light, dark) {
      if (!ok) return;
      gl.disable(gl.BLEND);
      const s = P.splat;
      use(s, vel.read);
      gl.uniform1f(s.u.uAspect, aspect);
      gl.uniform1f(s.u.uRadius, (opt.radius / 100) * (aspect > 1 ? aspect : 1));
      gl.uniform2f(s.u.uPoint, x, y);
      tex(s, "uTarget", vel.read, 0); gl.uniform3f(s.u.uValue, vx, vy, 0); blit(vel.write); vel.swap();
      tex(s, "uTarget", dye.read, 0); gl.uniform3f(s.u.uValue, light, dark, 0); blit(dye.write); dye.swap();
    },
    /** 한 걸음 (dt 초) */
    step(dt) {
      if (!ok) return;
      gl.disable(gl.BLEND);
      let p = P.curl; use(p, vel.read); tex(p, "uVelocity", vel.read, 0); blit(curl);
      p = P.vorticity; use(p, vel.read); tex(p, "uVelocity", vel.read, 0); tex(p, "uCurl", curl, 1);
      gl.uniform1f(p.u.uStrength, opt.curl); gl.uniform1f(p.u.uDt, dt); blit(vel.write); vel.swap();
      p = P.divergence; use(p, vel.read); tex(p, "uVelocity", vel.read, 0); blit(div);
      p = P.scale; use(p, prs.read); tex(p, "uTarget", prs.read, 0); gl.uniform1f(p.u.uValue, 0.8); blit(prs.write); prs.swap();
      p = P.pressure; use(p, prs.read); tex(p, "uDivergence", div, 0);
      for (let i = 0; i < opt.iterations; i++) { tex(p, "uPressure", prs.read, 1); blit(prs.write); prs.swap(); }
      p = P.gradient; use(p, vel.read); tex(p, "uPressure", prs.read, 0); tex(p, "uVelocity", vel.read, 1); blit(vel.write); vel.swap();
      p = P.advect; use(p, vel.read); gl.uniform1f(p.u.uDt, dt);
      tex(p, "uVelocity", vel.read, 0); tex(p, "uSource", vel.read, 0); gl.uniform1f(p.u.uDecay, opt.velocityDecay); blit(vel.write); vel.swap();
      tex(p, "uVelocity", vel.read, 0); tex(p, "uSource", dye.read, 1); gl.uniform1f(p.u.uDecay, opt.dyeDecay); blit(dye.write); dye.swap();
    },
    /** 남은 흐름 · 물감을 모두 지움 (오래 가만히 있었을 때) */
    clear() {
      if (!ok) return;
      for (const t of [vel.read, vel.write, dye.read, dye.write, prs.read, prs.write]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    },
    dispose() { dropAll(); for (const p of made) gl.deleteProgram(p); },
  };
}
