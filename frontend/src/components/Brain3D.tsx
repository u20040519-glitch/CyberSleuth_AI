/**
 * Brain3D — standalone premium 3D animated human brain for Synora AI.
 *
 * - Procedurally generated anatomical brain geometry (cerebrum with gyri/sulci
 *   folds + longitudinal fissure, cerebellum, brainstem) — no external model.
 * - Continuous slow 360° rotation + gentle float.
 * - Glowing cyan / electric-blue / violet neural pathways with electrical
 *   pulses travelling across the surface (custom GLSL shader).
 * - Holographic particle field + expanding energy-wave rings + breathing halo.
 * - Dark transparent background (WebGL alpha), cinematic 3-point lighting.
 * - Responsive (ResizeObserver), GPU friendly (DPR cap, offscreen pause,
 *   reduced-motion = static frame), full dispose on unmount.
 *
 * Usage: <Brain3D className="w-[520px]" />
 * No UI of any kind is rendered by this component.
 */
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

/* ------------------------------------------------------------------ noise */
/* Ashima simplex noise (MIT) — used for both geometry folds and pathways. */
const NOISE_GLSL = /* glsl */ `
vec3 mod289(vec3 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x){ return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x){ return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v){
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
float fbm(vec3 p){
  float f = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++){ f += a * snoise(p); p = p * 2.03 + vec3(11.3, 7.1, 3.7); a *= 0.5; }
  return f;
}
float fbm3(vec3 p){
  float f = 0.0, a = 0.55;
  for (int i = 0; i < 3; i++){ f += a * snoise(p); p = p * 2.07 + vec3(4.2, 9.7, 2.3); a *= 0.5; }
  return f;
}
`

/* ------------------------------------------------------- brain geometry */
const BRAIN_VERT = /* glsl */ `
uniform vec3  uShapeScale;
uniform float uFlatten;
uniform float uFissure;
uniform float uFoldFreq;
uniform float uFoldAmp;
uniform float uAniso;

varying vec3 vNw;
varying vec3 vPos;
varying vec3 vViewW;

${NOISE_GLSL}

vec3 shapePos(vec3 d){
  vec3 p = d * uShapeScale;
  if (p.y < 0.0) p.y *= (1.0 - uFlatten);   // flat underside
  return p;
}
vec3 shapeNrm(vec3 d){
  return normalize(d / (uShapeScale * uShapeScale)); // ellipsoid normal
}
float folds(vec3 b){
  float h = 0.0;
  if (uAniso > 0.5) {
    // cerebellum: tight horizontal bands
    float band = sin(b.y * 30.0 + fbm3(b * 5.0) * 4.5);
    h = uFoldAmp * (0.65 * band + 0.55 * fbm3(b * uFoldFreq));
  } else {
    // cerebrum: ridged gyri + finer secondary folds
    float f = fbm(b * uFoldFreq);
    float ridge = pow(max(1.0 - abs(f), 0.0), 1.7);
    float fine  = fbm3(b * (uFoldFreq * 2.6) + vec3(5.1, 2.7, 8.4));
    h = uFoldAmp * ((ridge - 0.55) + 0.35 * fine);
  }
  if (uFissure > 0.5) {
    // longitudinal fissure splitting the hemispheres
    float fiss = exp(-pow(b.x / 0.11, 2.0)) * smoothstep(-0.08, 0.42, b.y);
    h -= 0.095 * fiss;
    // gentle hemisphere bulge either side of the fissure
    h += 0.022 * smoothstep(0.12, 0.55, abs(b.x)) * smoothstep(0.0, 0.5, b.y);
    // frontal rise / occipital slope for a brain-like profile
    h += 0.03 * smoothstep(0.2, 1.0, b.z) * step(0.0, b.y);
  }
  return h;
}
vec3 displaced(vec3 d){
  vec3 b = shapePos(d);
  return b + shapeNrm(d) * folds(b);
}

void main(){
  vec3 d = normalize(position);
  vec3 S = displaced(d);
  vec3 n0 = shapeNrm(d);

  // analytic-ish normal via finite differences on the displaced surface
  vec3 up = abs(n0.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 t1 = normalize(cross(up, n0));
  vec3 t2 = normalize(cross(n0, t1));
  float eps = 0.014;
  vec3 S1 = displaced(normalize(d + t1 * eps));
  vec3 S2 = displaced(normalize(d + t2 * eps));
  vec3 N = normalize(cross(S1 - S, S2 - S));
  if (dot(N, n0) < 0.0) N = -N;

  vPos = S;
  vNw = normalize(mat3(modelMatrix) * N);
  vec4 wp = modelMatrix * vec4(S, 1.0);
  vViewW = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`

const BRAIN_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform float uPathIntensity;

varying vec3 vNw;
varying vec3 vPos;
varying vec3 vViewW;

${NOISE_GLSL}

void main(){
  vec3 N = normalize(vNw);
  vec3 V = normalize(vViewW);

  // ---- vertical gradient: luminous lavender crown -> deep violet base ---
  float g = smoothstep(-0.85, 0.75, vPos.y);
  vec3 albedo = mix(vec3(0.24, 0.13, 0.52), vec3(0.58, 0.45, 1.00), smoothstep(0.0, 0.55, g));
  albedo = mix(albedo, vec3(0.92, 0.90, 1.00), smoothstep(0.55, 1.0, g));

  // ---- cinematic 3-point lighting (static in world space) ------------
  vec3 keyDir  = normalize(vec3(-0.55, 0.80, 0.65));  // pale-lavender key
  vec3 fillDir = normalize(vec3( 0.75,-0.35,-0.45));  // violet fill
  vec3 backDir = normalize(vec3( 0.10, 0.40,-1.00));  // electric-blue rim

  float key  = max(dot(N, keyDir), 0.0);
  float fill = max(dot(N, fillDir), 0.0);
  float back = max(dot(N, backDir), 0.0);

  vec3 col = albedo * 0.44;
  col += albedo * key  * vec3(0.88, 0.93, 1.10) * 1.4;
  col += albedo * fill * vec3(0.98, 0.76, 1.32) * 0.95;
  col += albedo * back * vec3(0.62, 0.58, 1.22) * 1.15;

  // wet specular highlights
  vec3 Hk = normalize(keyDir + V);
  col += pow(max(dot(N, Hk), 0.0), 64.0) * vec3(0.96, 0.96, 1.06) * 0.62;
  vec3 Hf = normalize(fillDir + V);
  col += pow(max(dot(N, Hf), 0.0), 42.0) * vec3(0.82, 0.62, 1.32) * 0.38;

  // fresnel rim — pale lavender to violet
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  vec3 rimCol = mix(vec3(0.72, 0.64, 1.0), vec3(0.58, 0.36, 1.0),
                    0.5 + 0.5 * sin(vPos.y * 2.2 + vPos.x * 1.4));
  col += fres * rimCol * 1.15;

  // ---- neural pathways + travelling electrical pulses ---------------
  float F = fbm3(vPos * 2.5);
  float G = fbm3(vPos * 5.6 + vec3(4.7, 9.2, 1.3));
  float line1 = 1.0 - smoothstep(0.0, 0.075, abs(F));
  float line2 = 1.0 - smoothstep(0.0, 0.050, abs(G));
  float lines = max(line1, line2 * 0.72);

  float coord = dot(vPos, normalize(vec3(0.55, 0.50, 0.65))) * 6.0 + F * 4.0;
  float wave  = 0.5 + 0.5 * sin(coord * 3.14159 - uTime * 2.4);
  float wave2 = 0.5 + 0.5 * sin(coord * 1.57080 - uTime * 1.3 + 2.1);
  float pulse  = pow(wave, 7.0);
  float pulse2 = pow(wave2, 10.0);

  // near-white glow along the folds with violet accents (matches ref art)
  vec3 pathCol = mix(vec3(0.96, 0.94, 1.0), vec3(0.68, 0.47, 1.0),
                     0.5 + 0.5 * sin(F * 5.0 + vPos.z * 2.0));
  pathCol = mix(pathCol, vec3(0.76, 0.62, 1.0), 0.30 + 0.30 * sin(vPos.x * 3.0));

  vec3 emissive = pathCol * lines * (0.52 + 2.1 * pulse + 1.1 * pulse2) * uPathIntensity;
  emissive += vec3(1.0, 0.98, 1.0) * lines * pow(wave, 24.0) * 2.0; // hot pulse core
  col += emissive;

  gl_FragColor = vec4(col, 1.0);
}
`

/* --------------------------------------------------------------- types */
export interface Brain3DProps {
  /** Extra classes for the outer container (sizing etc.). */
  className?: string
  /** World-unit radius of the whole composition (camera framing). */
  scale?: number
}

interface BrainPartOpts {
  shapeScale: THREE.Vector3
  flatten: number
  fissure: number
  foldFreq: number
  foldAmp: number
  aniso: number
}

function makeBrainMaterial(opts: BrainPartOpts): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: BRAIN_VERT,
    fragmentShader: BRAIN_FRAG,
    uniforms: {
      uTime: { value: 0 },
      uPathIntensity: { value: 1.0 },
      uShapeScale: { value: opts.shapeScale },
      uFlatten: { value: opts.flatten },
      uFissure: { value: opts.fissure },
      uFoldFreq: { value: opts.foldFreq },
      uFoldAmp: { value: opts.foldAmp },
      uAniso: { value: opts.aniso },
    },
  })
}

function makeGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  g.addColorStop(0, 'rgba(150,110,255,0.55)')
  g.addColorStop(0.35, 'rgba(71,123,255,0.22)')
  g.addColorStop(0.7, 'rgba(56,217,255,0.07)')
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  return new THREE.CanvasTexture(c)
}

function makeDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}

/* ------------------------------------------------------------- component */
export function Brain3D({ className = '', scale = 1 }: Brain3DProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    } catch {
      setFailed(true)
      return
    }
    if (!renderer.getContext()) {
      setFailed(true)
      return
    }

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    renderer.setClearColor(0x000000, 0) // transparent background
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    host.appendChild(renderer.domElement)
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60)
    camera.position.set(0, 0.1, 3.55)

    /* --- rotating brain assembly ------------------------------------ */
    const brain = new THREE.Group()
    brain.position.y = 0.1
    scene.add(brain)

    const materials: THREE.ShaderMaterial[] = []

    // cerebrum — the big folded hemisphere pair
    const cerebrumMat = makeBrainMaterial({
      shapeScale: new THREE.Vector3(0.84, 0.62, 1.02),
      flatten: 0.2,
      fissure: 1,
      foldFreq: 3.1,
      foldAmp: 0.058,
      aniso: 0,
    })
    materials.push(cerebrumMat)
    const cerebrum = new THREE.Mesh(new THREE.SphereGeometry(1, 168, 124), cerebrumMat)
    cerebrum.position.set(0, 0.14, 0.04)
    brain.add(cerebrum)

    // cerebellum — smaller, tightly banded, back-bottom
    const cerebellumMat = makeBrainMaterial({
      shapeScale: new THREE.Vector3(0.5, 0.38, 0.44),
      flatten: 0.06,
      fissure: 0,
      foldFreq: 6.5,
      foldAmp: 0.034,
      aniso: 1,
    })
    materials.push(cerebellumMat)
    const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(1, 112, 84), cerebellumMat)
    cerebellum.position.set(0, -0.36, -0.74)
    brain.add(cerebellum)

    // brainstem — tapered stalk below
    const stemMat = makeBrainMaterial({
      shapeScale: new THREE.Vector3(0.2, 0.4, 0.22),
      flatten: 0,
      fissure: 0,
      foldFreq: 5.0,
      foldAmp: 0.016,
      aniso: 0,
    })
    materials.push(stemMat)
    const stem = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48), stemMat)
    stem.position.set(0, -0.74, -0.3)
    brain.add(stem)

    /* --- breathing halo (fake bloom, keeps canvas transparent) ------- */
    const haloTex = makeGlowTexture()
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: haloTex,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        transparent: true,
        opacity: 0.85,
      }),
    )
    halo.scale.set(5.6, 4.6, 1)
    halo.position.set(0, 0.1, 0)
    halo.renderOrder = -1
    scene.add(halo)

    /* --- expanding energy-wave rings --------------------------------- */
    const ringGeo = new THREE.TorusGeometry(1.4, 0.006, 6, 220)
    const mkRing = (color: number) =>
      new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.5,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      )
    const ring1 = mkRing(0x38d9ff)
    ring1.rotation.x = Math.PI / 2
    ring1.position.y = 0.1
    const ring2 = mkRing(0x8957ff)
    ring2.rotation.set(Math.PI / 2.5, 0.4, 0.3)
    ring2.position.y = 0.1
    ring1.renderOrder = 1
    ring2.renderOrder = 1
    scene.add(ring1, ring2)

    /* --- holographic particle field ---------------------------------- */
    const P_COUNT = 340
    const pGeo = new THREE.BufferGeometry()
    const pPos = new Float32Array(P_COUNT * 3)
    const pCol = new Float32Array(P_COUNT * 3)
    const pSize = new Float32Array(P_COUNT)
    const pPhase = new Float32Array(P_COUNT)
    const palette = [
      new THREE.Color(0x38d9ff),
      new THREE.Color(0x477bff),
      new THREE.Color(0x8957ff),
      new THREE.Color(0xc4aeff),
    ]
    for (let i = 0; i < P_COUNT; i++) {
      // spherical shell around the brain
      const u = Math.random() * 2 - 1
      const th = Math.random() * Math.PI * 2
      const r = 1.55 + Math.pow(Math.random(), 0.7) * 1.35
      const s = Math.sqrt(1 - u * u)
      pPos[i * 3] = r * s * Math.cos(th)
      pPos[i * 3 + 1] = r * u * 0.75
      pPos[i * 3 + 2] = r * s * Math.sin(th)
      const c = palette[(Math.random() * palette.length) | 0]
      pCol[i * 3] = c.r
      pCol[i * 3 + 1] = c.g
      pCol[i * 3 + 2] = c.b
      pSize[i] = 0.35 + Math.random() * 0.9
      pPhase[i] = Math.random() * Math.PI * 2
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3))
    pGeo.setAttribute('aColor', new THREE.BufferAttribute(pCol, 3))
    pGeo.setAttribute('aSize', new THREE.BufferAttribute(pSize, 1))
    pGeo.setAttribute('aPhase', new THREE.BufferAttribute(pPhase, 1))

    const pMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTex: { value: makeDotTexture() },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.75) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          vColor = aColor;
          // slow per-particle orbit + gentle vertical bob
          float ang = uTime * (0.05 + aSize * 0.05) + aPhase * 0.15;
          float c = cos(ang), s = sin(ang);
          vec3 p = position;
          p.xz = mat2(c, -s, s, c) * p.xz;
          p.y += sin(uTime * 0.7 + aPhase) * 0.09;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * 7.0 * uPixelRatio * (3.2 / max(-mv.z, 0.1));
          vAlpha = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTime * 1.4 + aPhase), 2.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uTex;
        varying vec3 vColor;
        varying float vAlpha;
        void main(){
          float a = texture2D(uTex, gl_PointCoord).a;
          gl_FragColor = vec4(vColor, a * vAlpha);
        }
      `,
    })
    const particles = new THREE.Points(pGeo, pMat)
    particles.renderOrder = 2
    scene.add(particles)

    /* --- responsive sizing ------------------------------------------- */
    const resize = () => {
      const w = host.clientWidth || 1
      const h = host.clientHeight || 1
      renderer.setSize(w, h, false)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      if (reduceMotion) renderStatic()
    }
    const ro = new ResizeObserver(resize)
    ro.observe(host)

    /* --- visibility gating (GPU friendly) ----------------------------- */
    let onScreen = true
    const io = new IntersectionObserver((entries) => {
      onScreen = entries[0]?.isIntersecting ?? true
    })
    io.observe(host)

    /* --- animation loop ----------------------------------------------- */
    let raf = 0
    let last = performance.now()
    let t = 0

    const renderFrame = (dt: number) => {
      t += dt
      brain.rotation.y = t * 0.2 // slow continuous 360° (~31s / turn)
      brain.position.y = 0.1 + Math.sin(t * 0.85) * 0.05 // gentle float
      halo.material.opacity = 0.7 + Math.sin(t * 1.1) * 0.15

      for (const m of materials) m.uniforms.uTime.value = t
      pMat.uniforms.uTime.value = t

      const cyc1 = (t * 0.22) % 1
      const cyc2 = (t * 0.22 + 0.5) % 1
      ring1.scale.setScalar(0.95 + cyc1 * 0.55)
      ;(ring1.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - cyc1)
      ring2.scale.setScalar(0.95 + cyc2 * 0.55)
      ;(ring2.material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - cyc2)

      renderer.render(scene, camera)
    }

    const renderStatic = () => {
      brain.rotation.y = 0.6
      for (const m of materials) m.uniforms.uTime.value = 0
      pMat.uniforms.uTime.value = 0
      renderer.render(scene, camera)
    }

    resize() // first sizing (safe: renderStatic is defined above now)

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      if (!onScreen || document.hidden) return // pause when offscreen/tab hidden
      renderFrame(dt)
    }

    if (reduceMotion) {
      renderStatic()
    } else {
      raf = requestAnimationFrame(tick)
    }

    /* --- cleanup ------------------------------------------------------- */
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      io.disconnect()
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose()
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material]
          for (const m of mats) {
            const sm = m as THREE.ShaderMaterial & THREE.MeshBasicMaterial & THREE.SpriteMaterial
            sm.uniforms?.uTex?.value?.dispose?.()
            m.dispose()
          }
        }
      })
      halo.material.map?.dispose()
      ;(halo.material as THREE.SpriteMaterial).dispose()
      ringGeo.dispose()
      haloTex.dispose()
      pMat.uniforms.uTex.value?.dispose?.()
      renderer.dispose()
      if (renderer.domElement.parentElement === host) host.removeChild(renderer.domElement)
      renderer.forceContextLoss?.()
    }
  }, [scale])

  if (failed) {
    // graceful fallback when WebGL is unavailable
    return (
      <div className={`relative ${className}`} aria-hidden="true">
        <img
          src="/brain-hero.jpg"
          alt=""
          className="w-full"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 68% 66% at 50% 50%, #000 46%, rgba(0,0,0,0.55) 68%, transparent 84%)',
            maskImage:
              'radial-gradient(ellipse 68% 66% at 50% 50%, #000 46%, rgba(0,0,0,0.55) 68%, transparent 84%)',
            filter: 'drop-shadow(0 24px 60px rgba(137,87,255,0.35))',
          }}
          decoding="async"
        />
      </div>
    )
  }

  return (
    <div
      ref={hostRef}
      className={`relative aspect-[4/3] w-full ${className}`}
      aria-label="Animated 3D brain"
      role="img"
    />
  )
}

export default Brain3D
