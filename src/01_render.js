/* =============================================================================
   01_render.js : WebGL renderer, PSX shaders (vertex snapping, affine texture
   warping, per-vertex cel lighting), low-res render target, layered 2D canvases
   composited through a dither + CRT pass, and canvas texture painting helpers.
   ========================================================================== */

const UI_W = 640, UI_H = 360;               // logical resolution of 2D layers
const RES_TABLE = [[320, 180], [480, 270], [640, 360]];

/* Shared uniforms for every PSX material (lighting rig, fog, snapping grid). */
const PSXU = {
  uSnap: { value: new THREE.Vector2(240, 135) },
  uAffine: { value: 1 },
  uLightDir: { value: new THREE.Vector3(0.45, 0.8, 0.55).normalize() },
  uLightCol: { value: new THREE.Color(0.72, 0.7, 0.66) },
  uAmbient: { value: new THREE.Color(0.42, 0.4, 0.5) },
  uRimCol: { value: new THREE.Color(0.25, 0.22, 0.35) },
  uFogColor: { value: new THREE.Color(0.1, 0.1, 0.15) },
  uFogNear: { value: 14 },
  uFogFar: { value: 70 },
  uDarken: { value: 0 },
  uTime: { value: 0 },
  uSil: { value: new THREE.Vector4(0, 0, 0, 0) },   // rgb + amount: every PSX surface drawn flat in one colour (the intro's silhouette frames)
};

const PSX_VERT = /* glsl */`
  uniform vec2 uSnap; uniform float uAffine;
  uniform vec3 uLightDir, uLightCol, uAmbient, uRimCol;
  uniform float uFogNear, uFogFar, uUnlit, uToon, uOutline;
  #ifdef USE_VCOL
  attribute vec3 color;
  #endif
  attribute vec3 onormal;
  varying vec3 vUvw; varying vec3 vShade; varying float vFog;
  void main() {
    vec3 p = position;
    vec3 nrm = normal;
    #ifdef OUTLINE
      p += normalize(onormal) * uOutline;
    #endif
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vec4 mv = viewMatrix * wp;
    vec4 cp = projectionMatrix * mv;
    if (cp.w > 0.0 && uSnap.x < 9000.0) {           // PS1 vertex snapping to a coarse screen grid
      vec2 s = uSnap;
      cp.xy = floor(cp.xy / cp.w * s + 0.5) / s * cp.w;
    }
    gl_Position = cp;
    float w = mix(1.0, cp.w, uAffine);              // affine (non perspective-correct) UVs
    vUvw = vec3(uv * w, w);
    vec3 n = normalize(mat3(modelMatrix) * nrm);
    float d = dot(n, uLightDir);
    float lit = mix(clamp(d * 0.5 + 0.5, 0.0, 1.0), smoothstep(-0.1, 0.25, d), uToon);
    vec3 vdir = normalize(cameraPosition - wp.xyz);
    float rim = pow(1.0 - clamp(dot(n, vdir), 0.0, 1.0), 3.0);
    vec3 sh = uAmbient + uLightCol * lit + uRimCol * rim;
    #ifdef USE_VCOL
      sh *= color;
    #endif
    vShade = mix(sh, vec3(1.0), uUnlit);
    vFog = clamp((-mv.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);
  }`;

const PSX_FRAG = /* glsl */`
  uniform sampler2D map; uniform vec3 uTint, uFlash, uFogColor; uniform float uDarken, uDarkenMul, uAlphaTest, uOpacity, uFogAmt; uniform vec4 uSil;
  uniform vec2 uScroll, uRep; uniform float uTime;
  varying vec3 vUvw; varying vec3 vShade; varying float vFog;
  void main() {
    vec2 uv = vUvw.xy / vUvw.z * uRep + uScroll * uTime;
    vec4 t = texture2D(map, uv);
    if (t.a < uAlphaTest) discard;
    vec3 c = t.rgb * uTint * vShade;
    c = mix(c, uFogColor, vFog * uFogAmt);
    c *= (1.0 - uDarken * uDarkenMul);
    c += uFlash;
    c = mix(c, uSil.rgb, uSil.w);
    gl_FragColor = vec4(c, t.a * uOpacity);
  }`;

const OUTLINE_FRAG = /* glsl */`
  uniform vec3 uTint, uFlash; uniform float uOpacity; uniform vec4 uSil;
  void main() { gl_FragColor = vec4(mix(uTint + uFlash * 0.6, uSil.rgb, uSil.w), uOpacity); }`;

let WHITE_TEX = null;
/** Create a PSX material. opts: map, tint, unlit, toon, alphaTest, transparent, vcol, darken, side, scroll */
function psxMat(opts = {}) {
  const u = Object.assign({}, PSXU, {
    map: { value: opts.map || WHITE_TEX },
    uTint: { value: new THREE.Color(opts.tint || '#ffffff') },
    uFlash: { value: new THREE.Vector3(0, 0, 0) },
    uUnlit: { value: opts.unlit ? 1 : 0 },
    uToon: { value: opts.toon != null ? opts.toon : 0.6 },
    uOutline: { value: 0 },
    uAlphaTest: { value: opts.alphaTest != null ? opts.alphaTest : (opts.transparent ? 0.01 : 0.5) },
    uOpacity: { value: opts.opacity != null ? opts.opacity : 1 },
    uDarkenMul: { value: opts.darken != null ? opts.darken : 1 },
    uScroll: { value: new THREE.Vector2(...(opts.scroll || [0, 0])) },
    uFogAmt: { value: opts.fog != null ? opts.fog : 1 },
    uRep: { value: new THREE.Vector2(...(opts.rep || [1, 1])) },
  });
  const m = new THREE.ShaderMaterial({
    uniforms: u, vertexShader: PSX_VERT, fragmentShader: PSX_FRAG,
    transparent: !!opts.transparent, side: opts.side || THREE.FrontSide,
    depthWrite: opts.depthWrite != null ? opts.depthWrite : !opts.transparent,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  m.defines = {};
  if (opts.vcol) m.defines.USE_VCOL = 1;
  return m;
}
function outlineMat(thick = 0.02, color = '#0b0710') {
  const u = Object.assign({}, PSXU, {
    uTint: { value: new THREE.Color(color) }, uFlash: { value: new THREE.Vector3() },
    uOutline: { value: thick }, uUnlit: { value: 1 }, uToon: { value: 0 }, uOpacity: { value: 1 },
  });
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: PSX_VERT, fragmentShader: OUTLINE_FRAG, side: THREE.BackSide });
  m.defines = { OUTLINE: 1 };
  return m;
}

/** a shared thin outline, for fine pieces (pointed bangs over a face) that the normal thick one would swallow */
let _fineOutline = null;
function fineOutlineMat() { return _fineOutline || (_fineOutline = outlineMat(0.0045)); }

/* -------------------------------------------------------- composite pass */
const POST_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FRAG = /* glsl */`
  uniform sampler2D tBg, t3d, tFg; uniform vec2 uRes3d, uOut; uniform float uDither, uCrt, uTime, uFlashW, uInvert;
  varying vec2 vUv;
  float bayer(vec2 p) {
    int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
    int i = x + y * 4;
    float m[16];
    m[0]=0.;m[1]=8.;m[2]=2.;m[3]=10.;m[4]=12.;m[5]=4.;m[6]=14.;m[7]=6.;
    m[8]=3.;m[9]=11.;m[10]=1.;m[11]=9.;m[12]=15.;m[13]=7.;m[14]=13.;m[15]=5.;
    for (int k = 0; k < 16; k++) if (k == i) return m[k];
    return 0.;
  }
  vec2 curve(vec2 uv) {
    uv = uv * 2.0 - 1.0;
    vec2 off = abs(uv.yx) / vec2(7.0, 5.5);
    uv = uv + uv * off * off;
    return uv * 0.5 + 0.5;
  }
  vec3 scene(vec2 uv) {
    vec4 bg = texture2D(tBg, uv);
    vec4 sc = texture2D(t3d, uv);
    if (uDither > 0.5) {
      float b = (bayer(floor(uv * uRes3d)) / 16.0 - 0.47) / 31.0 * 1.6;
      sc.rgb = floor((sc.rgb + b) * 31.0 + 0.5) / 31.0;
    }
    vec3 c = mix(bg.rgb, sc.rgb, sc.a);
    vec4 fg = texture2D(tFg, uv);
    return mix(c, fg.rgb, fg.a);
  }
  void main() {
    vec2 uv = vUv;
    if (uCrt > 0.5) uv = curve(uv);
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec3 c = scene(uv);
    if (uCrt > 0.5) {
      float px = 1.0 / uOut.x;
      c.r = mix(c.r, scene(uv + vec2(px * 1.2, 0.0)).r, 0.5);
      c.b = mix(c.b, scene(uv - vec2(px * 1.2, 0.0)).b, 0.5);
      float sl = 0.84 + 0.16 * abs(sin(uv.y * 360.0 * 3.14159));
      c *= sl;
      vec2 v = uv * (1.0 - uv.yx);
      c *= pow(clamp(v.x * v.y * 18.0, 0.0, 1.0), 0.22);
      c *= 1.06 + 0.012 * sin(uTime * 60.0);
    }
    c = mix(c, vec3(1.0), uFlashW);
    c = mix(c, vec3(1.0) - c, uInvert);
    gl_FragColor = vec4(c, 1.0);
  }`;

const R = {
  renderer: null, canvas: null, rt: null, postScene: null, postCam: null, postMat: null,
  bg: null, bgCtx: null, bgTex: null, fg: null, fgCtx: null, fgTex: null,
  scene: null, camera: null, view: { x: 0, y: 0, w: 1, h: 1 },
  flashWhite: 0, invert: 0,

  init() {
    const canvas = document.getElementById('gl');
    this.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setPixelRatio(1);
    renderer.autoClear = false;
    this.renderer = renderer;
    const wt = document.createElement('canvas'); wt.width = wt.height = 4;
    const wc = wt.getContext('2d'); wc.fillStyle = '#fff'; wc.fillRect(0, 0, 4, 4);
    WHITE_TEX = canvasTex(wt);

    this.bg = makeCanvas(UI_W, UI_H); this.bgCtx = this.bg.getContext('2d');
    this.fg = makeCanvas(UI_W, UI_H); this.fgCtx = this.fg.getContext('2d');
    this.bgTex = canvasTex(this.bg); this.fgTex = canvasTex(this.fg);
    this.bgTex.minFilter = this.bgTex.magFilter = THREE.NearestFilter;

    this.postMat = new THREE.ShaderMaterial({
      uniforms: {
        tBg: { value: this.bgTex }, t3d: { value: null }, tFg: { value: this.fgTex },
        uRes3d: { value: new THREE.Vector2(480, 270) }, uOut: { value: new THREE.Vector2(1280, 720) },
        uDither: { value: 1 }, uCrt: { value: 1 }, uTime: { value: 0 }, uFlashW: { value: 0 }, uInvert: { value: 0 },
      },
      vertexShader: POST_VERT, fragmentShader: POST_FRAG, depthTest: false, depthWrite: false,
    });
    this.postScene = new THREE.Scene();
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat));
    this.setRes(Options.res);
    addEventListener('resize', () => this.resize());
    this.resize();

    // pointer mapping to the 640x360 logical space
    const toLogical = e => {
      const r = canvas.getBoundingClientRect();
      MenuInput.mouse.x = (e.clientX - r.left) / r.width * UI_W;
      MenuInput.mouse.y = (e.clientY - r.top) / r.height * UI_H;
    };
    canvas.addEventListener('pointermove', e => { toLogical(e); MenuInput.mouse.moved = true; });
    canvas.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && typeof Touch !== 'undefined' && Touch.covers(e.clientX, e.clientY)) return; toLogical(e); MenuInput.mouse.down = true; MenuInput.mouse.click = true; AudioSys.unlock(); canvas.focus(); });
    addEventListener('pointerup', () => { MenuInput.mouse.down = false; });
    canvas.addEventListener('wheel', e => { MenuInput.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  },

  setRes(i) {
    const [w, h] = RES_TABLE[clamp(i, 0, 2)];
    if (this.rt) this.rt.dispose();
    this.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    this.postMat.uniforms.t3d.value = this.rt.texture;
    this.postMat.uniforms.uRes3d.value.set(w, h);
    this.applySnap();
  },
  applySnap() {
    const [w, h] = RES_TABLE[clamp(Options.res, 0, 2)];
    const j = Options.jitter;
    if (j === 0) PSXU.uSnap.value.set(99999, 99999);
    else PSXU.uSnap.value.set(w / 2 / j, h / 2 / j);
    PSXU.uAffine.value = Options.affine ? 1 : 0;
  },

  resize() {
    const ww = innerWidth, wh = innerHeight;
    let w = ww, h = Math.round(ww * 9 / 16);
    if (h > wh) { h = wh; w = Math.round(wh * 16 / 9); }
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    const high = typeof Touch !== 'undefined' && Touch.on && wh > ww * 1.1;   // phone held upright: game at the top, the pad underneath
    this.canvas.style.left = ((ww - w) / 2) + 'px'; this.canvas.style.top = (high ? Math.min((wh - h) / 2, Math.max(0, wh * 0.1)) : (wh - h) / 2) + 'px';
    this.renderer.setSize(Math.round(w * dpr), Math.round(h * dpr), false);
    this.postMat.uniforms.uOut.value.set(w * dpr, h * dpr);
  },

  /** Render current 3D scene to the low-res target and composite with 2D layers. */
  frame(scene, camera, time) {
    const r = this.renderer;
    PSXU.uTime.value = time;
    r.setRenderTarget(this.rt);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, true);
    if (scene && camera) r.render(scene, camera);
    r.setRenderTarget(null);
    this.bgTex.needsUpdate = true;
    this.fgTex.needsUpdate = true;
    const u = this.postMat.uniforms;
    u.uDither.value = Options.dither ? 1 : 0;
    u.uCrt.value = Options.crt ? 1 : 0;
    u.uTime.value = time;
    u.uFlashW.value = this.flashWhite;
    u.uInvert.value = this.invert;
    r.setClearColor(0x000000, 1);
    r.clear(true, true, true);
    r.render(this.postScene, this.postCam);
  }
};

/* ----------------------------------------------------- canvas utilities */
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function canvasTex(canvas, opt = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = opt.mip ? THREE.NearestMipmapNearestFilter : THREE.NearestFilter;
  t.generateMipmaps = !!opt.mip;
  if (opt.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.colorSpace = THREE.NoColorSpace;
  return t;
}
/** speckle noise for grit */
function grit(ctx, x, y, w, h, rng, amount = 0.08, dark = 'rgba(0,0,0,0.25)', light = 'rgba(255,255,255,0.12)') {
  const n = Math.floor(w * h * amount);
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rng() < 0.6 ? dark : light;
    ctx.fillRect(x + Math.floor(rng() * w), y + Math.floor(rng() * h), 1, 1);
  }
}
function polyPath(ctx, pts) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

/* --------------------------------------------- graffiti / street art */
const GRAFF_WORDS = ['KINGS', 'RIOT', 'BLOCK', 'FUNK', 'CREW', 'RAW', 'BOOM', 'DOPE', 'ZEN', 'NOVA', 'VANDAL', 'SKRT', '9TH', 'HYPE',
  'SLAM', 'ONYX', 'KAOS', 'FLY', 'BURN', 'GRIT', 'RUSH', 'TKO', 'JAZZ', 'BEAT', 'SOUL', 'ROCK'];

/** Graffiti-styled text: thick outline, 3D drop, gradient fill, highlight + drips. */
function graffitiText(ctx, text, x, y, size, o = {}) {
  const rng = RNG(hashStr(text) + (o.seed || 0));
  const fills = o.fill || ['#ffe14a', '#ff7a1a'];
  const outline = o.outline || '#0b0710';
  const align = o.align || 'center';
  ctx.save();
  ctx.translate(x, y);
  ctx.transform(1, 0, o.skew != null ? o.skew : -0.18, 1, 0, 0);
  if (o.rot) ctx.rotate(o.rot);
  ctx.font = `italic 900 ${size}px Impact, "Arial Black", "Franklin Gothic Heavy", sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const w = ctx.measureText(text).width;
  const x0 = align === 'center' ? -w / 2 : align === 'right' ? -w : 0;
  // 3D extrusion / drop shadow
  const depth = o.depth != null ? o.depth : Math.max(2, size * 0.08);
  ctx.fillStyle = o.shadow || '#0b0710';
  ctx.strokeStyle = o.shadow || '#0b0710'; ctx.lineWidth = size * 0.22;
  for (let i = depth; i > 0; i--) { ctx.strokeText(text, i, i); }
  // outline
  ctx.strokeStyle = outline; ctx.lineWidth = size * (o.outlineW || 0.2);
  ctx.strokeText(text, 0, 0);
  if (o.glow) { ctx.strokeStyle = o.glow; ctx.lineWidth = size * 0.08; ctx.strokeText(text, 0, 0); }
  // drips
  if (o.drips !== false) {
    ctx.fillStyle = fills[fills.length - 1];
    const nd = Math.floor(w / size * 2.2);
    for (let i = 0; i < nd; i++) {
      const dx = x0 + rng() * w, len = size * (0.15 + rng() * 0.5), dw = Math.max(1.5, size * 0.06);
      ctx.fillStyle = outline; ctx.fillRect(dx - 1, size * 0.25, dw + 2, len + 1);
      ctx.fillStyle = fills[fills.length - 1]; ctx.fillRect(dx, size * 0.25, dw, len);
      ctx.beginPath(); ctx.arc(dx + dw / 2, size * 0.25 + len, dw * 0.8, 0, TAU); ctx.fill();
    }
  }
  // gradient fill
  const g = ctx.createLinearGradient(0, -size * 0.5, 0, size * 0.5);
  fills.forEach((c, i) => g.addColorStop(i / Math.max(1, fills.length - 1), c));
  ctx.fillStyle = g;
  ctx.fillText(text, 0, 0);
  // highlight sliver
  if (o.highlight !== false) {
    ctx.save();
    ctx.beginPath(); ctx.rect(x0 - 10, -size * 0.5, w + 20, size * 0.22); ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText(text, 0, 0);
    ctx.restore();
  }
  ctx.restore();
  return w;
}

/** Paint a chunk of wall with layered graffiti pieces. */
function paintGraffiti(ctx, x, y, w, h, rng, pal) {
  pal = pal || ['#ff3b6b', '#ffd23a', '#33d6ff', '#7cff4a', '#b04dff', '#ff8a1e', '#ffffff'];
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  // spray clouds
  for (let i = 0; i < 6; i++) {
    const cx = x + rng() * w, cy = y + rng() * h, r = 10 + rng() * 40;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    const c = rng.pick(pal);
    g.addColorStop(0, rgba(c, 0.5)); g.addColorStop(1, rgba(c, 0));
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  // tags (scribbles)
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    ctx.strokeStyle = rng.pick(['#0b0710', '#ffffff', rng.pick(pal)]);
    ctx.lineWidth = 1 + rng() * 2;
    ctx.beginPath();
    let px = x + rng() * w, py = y + rng() * h;
    ctx.moveTo(px, py);
    for (let k = 0; k < 8; k++) { px += rng.range(-6, 10); py += rng.range(-8, 8); ctx.lineTo(px, py); }
    ctx.stroke();
  }
  // main pieces
  const pieces = 1 + Math.floor(w / 140);
  for (let i = 0; i < pieces; i++) {
    const word = rng.pick(GRAFF_WORDS);
    const size = Math.min(h * 0.45, 22 + rng() * 26);
    const c1 = rng.pick(pal), c2 = rng.pick(pal);
    graffitiText(ctx, word, x + (i + 0.5) * w / pieces + rng.range(-15, 15), y + h * (0.3 + rng() * 0.45), size,
      { fill: [shade(c1, 0.3), c1, c2], seed: i, skew: rng.range(-0.35, 0.1), rot: rng.range(-0.12, 0.12),
        outline: '#0b0710', shadow: rng.pick(['#0b0710', '#ffffff', shade(c2, -0.5)]) });
  }
  // stars & arrows
  for (let i = 0; i < 5; i++) {
    const sx = x + rng() * w, sy = y + rng() * h, r = 3 + rng() * 6;
    ctx.fillStyle = rng.pick(pal); ctx.strokeStyle = '#0b0710'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU - Math.PI / 2, rr = k % 2 ? r * 0.45 : r; ctx.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

/* ------------------------------------------------ FX sprite textures */
const FXTex = {};
function buildFxTextures() {
  // comic hit spark: 4 frames of a jagged starburst
  const spark = (core, mid, edge, spikes, frames = 4, size = 64) => {
    const c = makeCanvas(size * frames, size), x = c.getContext('2d');
    const rng = RNG(spikes * 77);
    for (let f = 0; f < frames; f++) {
      const cx = f * size + size / 2, cy = size / 2, t = f / (frames - 1);
      const R0 = size * (0.32 + t * 0.16), R1 = size * (0.12 + t * 0.06);
      const pts = [];
      for (let i = 0; i < spikes * 2; i++) {
        const a = i / (spikes * 2) * TAU + rng() * 0.2;
        const r = (i % 2 ? R1 : R0 * (0.7 + rng() * 0.3)) * (1 - t * 0.25);
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      x.globalAlpha = 1 - t * 0.35;
      polyPath(x, pts); x.fillStyle = '#0b0710'; x.fill();
      x.save(); x.translate(cx, cy); x.scale(0.82, 0.82); x.translate(-cx, -cy);
      polyPath(x, pts); x.fillStyle = edge; x.fill(); x.restore();
      x.save(); x.translate(cx, cy); x.scale(0.6, 0.6); x.translate(-cx, -cy);
      polyPath(x, pts); x.fillStyle = mid; x.fill(); x.restore();
      x.beginPath(); x.arc(cx, cy, R1 * (1.1 - t * 0.6), 0, TAU); x.fillStyle = core; x.fill();
      if (f >= 2) { // breakup holes
        x.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < 6 + f * 3; k++) { x.beginPath(); x.arc(cx + rng.range(-R0, R0), cy + rng.range(-R0, R0), 2 + rng() * 5 * t, 0, TAU); x.fill(); }
        x.globalCompositeOperation = 'source-over';
      }
    }
    x.globalAlpha = 1;
    return c;
  };
  FXTex.hitL = canvasTex(spark('#ffffff', '#fff6a0', '#ffb21a', 7));
  FXTex.hitH = canvasTex(spark('#ffffff', '#ffdf4a', '#ff3a1a', 10));
  FXTex.hitS = canvasTex(spark('#ffffff', '#ff9cff', '#c01aff', 12));
  FXTex.block = canvasTex(spark('#ffffff', '#bfe8ff', '#3a8cff', 6));
  // parry: ring + streaks
  {
    const size = 64, frames = 4, c = makeCanvas(size * frames, size), x = c.getContext('2d');
    for (let f = 0; f < frames; f++) {
      const cx = f * size + 32, cy = 32, t = f / 3;
      x.strokeStyle = '#0b0710'; x.lineWidth = 6 - t * 3;
      x.beginPath(); x.arc(cx, cy, 10 + t * 18, 0, TAU); x.stroke();
      x.strokeStyle = t < 0.5 ? '#ffffff' : '#7ad8ff'; x.lineWidth = 4 - t * 2.5;
      x.beginPath(); x.arc(cx, cy, 10 + t * 18, 0, TAU); x.stroke();
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + 0.2;
        x.strokeStyle = i % 2 ? '#ffe36b' : '#9ff0ff'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(cx + Math.cos(a) * (6 + t * 12), cy + Math.sin(a) * (6 + t * 12));
        x.lineTo(cx + Math.cos(a) * (14 + t * 18), cy + Math.sin(a) * (14 + t * 18)); x.stroke();
      }
      if (f === 0) { x.fillStyle = '#ffffff'; x.beginPath(); x.arc(cx, cy, 9, 0, TAU); x.fill(); }
    }
    FXTex.parry = canvasTex(c);
  }
  // dust puff
  {
    const size = 32, frames = 4, c = makeCanvas(size * frames, size), x = c.getContext('2d'), rng = RNG(9);
    for (let f = 0; f < frames; f++) {
      const t = f / 3;
      for (let i = 0; i < 6; i++) {
        const cx = f * size + 16 + rng.range(-8, 8) * (0.5 + t), cy = 18 + rng.range(-5, 3) * (0.5 + t), r = 4 + rng() * 4 + t * 3;
        x.fillStyle = '#2a2320'; x.beginPath(); x.arc(cx, cy, r + 1, 0, TAU); x.fill();
        x.fillStyle = t < 0.5 ? '#d8c8a8' : '#b8a888'; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
        x.fillStyle = '#efe6d0'; x.beginPath(); x.arc(cx - r * 0.3, cy - r * 0.3, r * 0.4, 0, TAU); x.fill();
      }
      if (f >= 2) {
        x.globalCompositeOperation = 'destination-out';
        for (let k = 0; k < 10 * t; k++) { x.beginPath(); x.arc(f * size + rng() * size, rng() * size, 2 + rng() * 3, 0, TAU); x.fill(); }
        x.globalCompositeOperation = 'source-over';
      }
    }
    FXTex.dust = canvasTex(c);
  }
  // energy ball (projectile) — tinted at runtime: white core, colored rim
  {
    const size = 32, frames = 4, c = makeCanvas(size * frames, size), x = c.getContext('2d');
    for (let f = 0; f < frames; f++) {
      const cx = f * size + 16, cy = 16;
      const rng = RNG(f + 3);
      const pts = [];
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; const r = (i % 2 ? 9 : 13) + rng() * 3; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      polyPath(x, pts); x.fillStyle = 'rgba(255,255,255,0.55)'; x.fill();
      x.beginPath(); x.arc(cx, cy, 9, 0, TAU); x.fillStyle = 'rgba(255,255,255,0.85)'; x.fill();
      x.beginPath(); x.arc(cx - 1, cy - 1, 5.5, 0, TAU); x.fillStyle = '#ffffff'; x.fill();
    }
    FXTex.ball = canvasTex(c);
  }
  // flame/aura tongue
  {
    const size = 32, frames = 4, c = makeCanvas(size * frames, size * 2), x = c.getContext('2d');
    for (let f = 0; f < frames; f++) {
      const rng = RNG(f * 13 + 1);
      const cx = f * size + 16;
      x.beginPath(); x.moveTo(cx - 12, 62);
      for (let i = 0; i <= 8; i++) { const t = i / 8; x.lineTo(cx + Math.sin(t * 9 + f) * 6 * (1 - t) + rng.range(-3, 3), 62 - t * 58); }
      x.lineTo(cx + 12, 62); x.closePath();
      x.fillStyle = 'rgba(255,255,255,0.7)'; x.fill();
      x.beginPath(); x.ellipse(cx, 48, 6, 12, 0, 0, TAU); x.fillStyle = '#ffffff'; x.fill();
    }
    FXTex.flame = canvasTex(c);
  }
  // blob shadow
  {
    const c = makeCanvas(32, 32), x = c.getContext('2d');
    x.fillStyle = 'rgba(0,0,0,0.55)'; x.beginPath(); x.ellipse(16, 16, 15, 15, 0, 0, TAU); x.fill();
    x.fillStyle = 'rgba(0,0,0,0.3)'; x.beginPath(); x.ellipse(16, 16, 11, 11, 0, 0, TAU); x.fill();
    FXTex.shadow = canvasTex(c);
  }
  // speed streak
  {
    const c = makeCanvas(64, 8), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,1)');
    x.fillStyle = g; x.fillRect(0, 2, 64, 4);
    FXTex.streak = canvasTex(c);
  }
}

/** Animated billboard sprite helper using a horizontal frame strip */
function makeStripSprite(tex, frames, opts = {}) {
  const t = tex.clone();
  t.needsUpdate = true;
  t.repeat.set(1 / frames, opts.rows ? 1 / opts.rows : 1);
  const m = new THREE.SpriteMaterial({ map: t, color: opts.color || 0xffffff, transparent: true, depthTest: opts.depthTest != null ? opts.depthTest : false, depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending });
  const s = new THREE.Sprite(m);
  s.userData.frames = frames;
  s.setFrame = f => { t.offset.x = (Math.min(frames - 1, Math.max(0, f | 0))) / frames; };
  return s;
}
