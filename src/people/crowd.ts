// Emberek kirajzolása: 8 alak × 3 részletesség, közös póztextúra. A modell (people.glb), a pózok shadere és a ruhák a saját metrós játékból
// jönnek (Desktop/jatek); az alaptestek: Blender Studio Human Base Meshes, CC0. Itt a HÉV fényeihez, árnyékához és párájához kötve.
import { BufferAttribute, BufferGeometry, Color, DataTexture, DynamicDrawUsage, FloatType, Group, InstancedBufferAttribute, InstancedMesh, LinearFilter, LinearMipmapLinearFilter, type Matrix4, MeshDepthMaterial, MeshStandardMaterial, NearestFilter, RGBADepthPacking, RGBAFormat, SRGBColorSpace, Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { HEV } from '../render/shared.ts';
import { ACT, type Act, type Body, POSE } from './motion.ts';

export const KINDS = 8, LOOK = 9;
/** az alakok termete az 1,75 m-es modellhez képest */
export const SIZE: readonly number[] = [1.017, 0.955, 0.995, 0.94, 1.04, 0.97, 0.915, 0.985];
/** kiegészítők bitjei; a modellben a _MAT harmadik csatornája jelöli őket */
export const WEAR = { backpack: 1, shoulderBag: 2, handbag: 4, beanie: 8, scarf: 16, headphones: 32, glasses: 64, cap: 128 } as const;
const NEAR = 5.5, MID = 16, CLOTH = [0x2b3a55, 0x5e2a2c, 0x46543f, 0x8a7a5a, 0x4a4a50, 0xa39c8e, 0x26262b, 0x34384a, 0x7d5337, 0x3a5963, 0xb9b2a4, 0x53303c, 0x6b6f72, 0x2d2f33, 0x9a4a2e, 0x2f6b5a, 0xc7b48a].map((h) => new Color(h).toArray()), PANTS = [0x1c2233, 0x2a2a2c, 0x3b3a36, 0x454d5c, 0x5a5042, 0x15161a].map((h) => new Color(h).toArray());

function wearOf(kind: number, r: () => number): number {
  const w = WEAR, bag = kind === 0 || kind === 3 || kind === 7 ? w.backpack : kind === 2 || kind === 6 ? w.handbag : kind === 4 ? 0 : w.shoulderBag; let o = kind === 4 ? (r() < 0.45 ? w.backpack : 0) : r() < 0.68 ? bag : 0, k = r();
  if (k < 0.02) o |= w.beanie; else if (k < 0.15 && (kind === 0 || kind === 4 || kind === 7)) o |= w.cap; if (r() < 0.07) o |= w.scarf; k = r(); if (k < (kind === 7 ? 0.45 : kind === 2 || kind === 6 ? 0 : 0.14) && !(o & (w.beanie | w.cap))) o |= w.headphones; if (r() < (kind === 2 || kind === 6 ? 0.6 : 0.16)) o |= w.glasses; return o;
}
/** egy alak megjelenése: két ruhaszín, kiegészítők, testalkat, egyéni szám */
export const dress = (r: () => number, kind: number): number[] => { const a = CLOTH[Math.floor(r() * CLOTH.length)], b = PANTS[Math.floor(r() * PANTS.length)], w = wearOf(kind, r), k = r() + r() + r() - 1.5; return [...a, ...b, w, k < 0 ? k * 0.16 : k * 0.25, r() * 6.28]; };
/** várakozás közbeni elfoglaltság */
export const pastime = (r: () => number): Act => { const k = r(); return k < 0.3 ? ACT.phone : k < 0.34 ? ACT.call : k < 0.39 ? ACT.read : ACT.auto; };

const VERT_PARS = /* glsl */ `
attribute vec3 aCol; attribute vec4 aMat; attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; uniform highp sampler2D tPose;
varying vec3 vPC; varying vec4 vPM; varying vec3 vFace; varying vec2 vVar; varying vec4 vWear; varying vec3 vPL;
vec3 hvPos, hvNor;
// Forgatás egy tengely körül: x-nél a tengely alatti pont hátrafelé, y-nál az elöl lévő balra, z-nél a tengely fölötti jobbra megy.
void rX(inout vec3 p, inout vec3 n, float y, float z, float a){ float c = cos(a), s = sin(a); vec2 q = vec2(p.y-y, p.z-z); p.y = y+q.x*c-q.y*s; p.z = z+q.x*s+q.y*c; n.yz = vec2(n.y*c-n.z*s, n.y*s+n.z*c); }
void rY(inout vec3 p, inout vec3 n, float x, float z, float a){ float c = cos(a), s = sin(a); vec2 q = vec2(p.x-x, p.z-z); p.x = x+q.x*c+q.y*s; p.z = z+q.y*c-q.x*s; n.xz = vec2(n.x*c+n.z*s, n.z*c-n.x*s); }
void rZ(inout vec3 p, inout vec3 n, float x, float y, float a){ float c = cos(a), s = sin(a); vec2 q = vec2(p.x-x, p.y-y); p.x = x+q.x*c-q.y*s; p.y = y+q.x*s+q.y*c; n.xy = vec2(n.x*c-n.y*s, n.x*s+n.y*c); }
void hvPerson(vec2 uv0) {
	vec3 hP0 = position, p = position, n = normal, vC = aCol; vec4 vM = aMat; vPL = position;
    // uv.x ≥ 1: fej (1…2 bőr, 2…3 haj), a tört rész az arctextúra helye
    float cls = floor(uv.x+1e-4); vFace = vec3(uv.x-cls, uv.y, cls); vVar = fract(iC.z*vec2(3.73,5.31)); bool head = cls > 0.5;
    float r8 = head ? 0.0 : floor(uv.x*8.0), reg = mod(r8,4.0), limb = head ? 0.0 : (uv.y-0.5)*2.0; bool arm = r8 > 3.5;
    if (head || p.y > 1.46) { // egyéni fejforma: szélesség, mélység, magasság, állkapocs; a nyaknál nullára fut; a szem és a szemüveg is követi
      vec4 h = fract(iC.z*vec4(9.1,6.7,4.3,13.1)+vVar.xyxy)-0.5; float k = smoothstep(1.46,1.56,p.y), jaw = smoothstep(1.66,1.55,p.y); p.x *= 1.0+k*(h.x*0.11+h.w*0.13*jaw); p.z *= 1.0+k*h.y*0.09; p.y += k*(p.y-1.50)*h.z*0.09; }
    float part = floor(vM.z*16.0+0.5); vec3 seed = fract(iC.z*vec3(2.31,4.77,7.13)+part*0.37);
    if (part > 0.5) { if (vC.r > 0.8) { float q = floor(seed.x*8.0); vC = q < 1.0 ? vec3(0.018,0.019,0.023) : q < 2.0 ? vec3(0.030,0.042,0.075) : q < 3.0 ? vec3(0.115,0.060,0.030) : q < 4.0 ? vec3(0.075,0.085,0.060) : q < 5.0 ? vec3(0.150,0.018,0.022) : q < 6.0 ? vec3(0.17,0.16,0.14) : q < 7.0 ? vec3(0.30,0.27,0.22) : vec3(0.035,0.075,0.085); if (part == 5.0 || part == 4.0) vC = mix(vC, vec3(0.42,0.36,0.25), step(0.72, seed.y)); } }
    else if (reg > 0.5 && reg < 1.5) vC *= iA.rgb; else if (reg > 1.5 && reg < 2.5) vC *= iB.rgb; else if (reg > 2.5) { bool sole = hP0.y < 0.024; vC = seed.x < 0.42 ? vC : seed.x < 0.62 ? (sole ? vec3(0.62,0.60,0.56) : vec3(0.55,0.54,0.51)) : seed.x < 0.80 ? (sole ? vec3(0.45,0.43,0.39) : vec3(0.020,0.022,0.028)) : seed.x < 0.92 ? (sole ? vec3(0.05) : vec3(0.13,0.072,0.036)) : (sole ? vec3(0.6) : vec3(0.05,0.07,0.13)); } vM.z = 0.0; vWear = vec4(reg, part, iC.z, abs(limb)*(arm ? 1.0 : -1.0)); bool gone = part > 0.5 && mod(floor(iC.y/exp2(part-1.0)+0.01), 2.0) < 0.5;
    { ivec2 at = ivec2(0, int(iC.x+0.5)); vec4 P0 = texelFetch(tPose, at, 0), P1 = texelFetch(tPose, at+ivec2(1,0), 0), P2 = texelFetch(tPose, at+ivec2(2,0), 0), P7 = texelFetch(tPose, at+ivec2(7,0), 0);
      if (cls > 1.5 && (mod(floor(iC.y/8.0+0.01), 2.0) > 0.5 || iC.y > 127.5)) p -= (p-vec3(0.0,1.645,0.045))*vec3(0.17,0.17,0.15)*smoothstep(1.655,1.69,p.y); // sapka alatt lapul a haj
      vec3 q = p; float y0 = hP0.y, w = abs(limb), sg = arm ? sign(limb) : -sign(limb), trunk = arm || head || part == 1.0 ? 1.0 : smoothstep(1.00,1.30,y0);
      if (!head && w < 0.99) { float b = iC.w*smoothstep(0.80,1.02,y0)*smoothstep(1.44,1.22,y0); q.x *= 1.0+b*0.62; q.z = (q.z+0.02)*(1.0+b*(q.z > 0.0 ? 1.15 : 0.55))-0.02; } if (arm) q.x += sg*iC.w*0.075*w; // testalkat: derék és has
      q.z += 0.006*P7.z*smoothstep(1.05,1.25,y0)*smoothstep(1.42,1.30,y0)*(1.0-w); // lélegzet
      if (iB.w > 1.5) { float k = smoothstep(1.42,1.50,y0); q = mix(q, vec3(0.0,1.47,0.0)+(q-vec3(0.0,1.47,0.0))*vec3(1.24,1.17,1.22), head ? 1.0 : k); if (!head && !arm && w < 0.5) q.x *= mix(0.90, 1.0, k); } // gyerek: nagyobb fej, keskenyebb törzs
      if (head || y0 > 1.47) { float k = smoothstep(1.465,1.555,y0); rZ(q, n, 0.0, 1.52, P2.w*k); rX(q, n, 1.52, -0.01, P2.z*k); rY(q, n, 0.0, -0.01, P2.y*k); }
      if (arm && w > 0.0) { vec4 A = texelFetch(tPose, at+ivec2(sg > 0.0 ? 5 : 6, 0), 0);
        rX(q, n, 1.1375, 0.0, -A.w*smoothstep(1.195,1.08,y0)); rY(q, n, sg*0.2232, 0.0, -sg*A.z*smoothstep(1.36,1.16,y0)); rX(q, n, 1.4135, 0.01, -A.x*w); rZ(q, n, sg*0.178, 1.4135, sg*A.y*w); }
      if (trunk > 0.0) { rY(q, n, 0.0, 0.0, P1.z*trunk); rX(q, n, 1.02, 0.0, P1.w*trunk); rZ(q, n, 0.0, 1.02, P2.x*trunk); }
      if (arm || w < 0.001) { // törzs, fej, kar; a kabát és a szoknya alja a két combot követi
        if (!arm && !head && part < 0.5 && reg > 0.5 && reg < 2.5 && y0 < 0.96) { float aL = texelFetch(tPose, at+ivec2(3,0), 0).x, aR = texelFetch(tPose, at+ivec2(4,0), 0).x, f = smoothstep(-0.07,0.07,q.z), a = mix(mix(aR, aL, smoothstep(-0.11,0.11,q.x)), mix(max(aL,aR), min(aL,aR), f), 0.55); rX(q, n, 0.93, 0.0, a*smoothstep(0.96,0.72,y0)*mix(0.86, 1.0, smoothstep(0.9,1.3,-a))); }
        rY(q, n, 0.0, 0.0, P0.w); rX(q, n, 0.97, 0.0, P1.x); rZ(q, n, 0.0, 0.97, P1.y); q += P0.xyz;
      } else { vec4 L = texelFetch(tPose, at+ivec2(sg > 0.0 ? 3 : 4, 0), 0);
        rX(q, n, 0.09, -0.02, L.z*smoothstep(0.135,0.075,y0)); rX(q, n, 0.50, 0.0, L.y*smoothstep(0.57,0.45,y0)); rX(q, n, 0.93, 0.0, L.x*w); rY(q, n, sg*0.095, 0.0, (sg > 0.0 ? P7.x : P7.y)*w); rZ(q, n, sg*0.095, 0.93, L.w*w);
        vec3 h = vec3(sg*0.095, 0.93, 0.0), e = h, m = n; rY(h, m, 0.0, 0.0, P0.w); rX(h, m, 0.97, 0.0, P1.x); rZ(h, m, 0.0, 0.97, P1.y); vec3 r = q; rY(r, n, 0.0, 0.0, P0.w*(1.0-w)); rX(r, n, 0.97, 0.0, P1.x*(1.0-w)); rZ(r, n, 0.0, 0.97, P1.y*(1.0-w)); q = r+(h-e)*w+P0.xyz; }
      p = gone ? vec3(0.0, 0.9, 0.0) : q*iA.w; }
	hvPos = p; hvNor = n; vPC = vC; vPM = vM;
}`;
const FRAG_PARS = /* glsl */ `
uniform sampler2D tFace, hevNoise; varying vec3 vPC; varying vec4 vPM; varying vec3 vFace; varying vec2 vVar; varying vec4 vWear; varying vec3 vPL; float hvRough; vec3 hvN;
void wearCloth(inout vec3 base, inout float rough, inout vec3 N){
  float reg = vWear.x, part = vWear.y, arm = max(vWear.w, 0.0), y = vPL.y, dist = length(vViewPosition); vec3 h = fract(vWear.z*vec3(3.17,6.91,11.3)); float fine = smoothstep(14.0, 5.0, dist);
  vec2 g = texture2D(hevNoise, vec2(vPL.x*0.9+vPL.z*1.3, y*2.6)).rg-0.5;
  if (part > 0.5) { if (part > 3.5 && part < 5.5) { float k = sin((part < 4.5 ? atan(vPL.x, vPL.z-0.05)*42.0 : y*260.0)); base *= 1.0-0.16*fine*(0.5+0.5*k); rough = 0.95; if (part > 4.5 && h.y < 0.5) base = mix(base, vec3(0.45,0.42,0.36), 0.75*step(0.5, fract(y*13.0))); } return; }
  if (reg > 0.5 && reg < 1.5) {
    vec3 two = h.y < 0.45 ? base*0.30+0.004 : h.y < 0.75 ? mix(base, vec3(0.52,0.49,0.43), 0.80) : base*vec3(0.55,0.62,0.80)+vec3(0.004,0.006,0.012); float v = 0.0;
    if (h.x < 0.13) v = smoothstep(0.46,0.50,fract(y*8.5))*(1.0-smoothstep(0.96,1.0,fract(y*8.5))); // csíkos
    else if (h.x < 0.25) v = smoothstep(1.262,1.266,y)*(1.0-arm*step(y,1.20)); // válltoldás
    else if (h.x < 0.35) v = smoothstep(0.55,0.65,arm); // elütő ujj
    else if (h.x < 0.45) { vec2 q = fract(vec2(vPL.x+vPL.z, y)*9.0); v = 0.5*step(0.5,q.x)+0.5*step(0.5,q.y); base *= 1.0-0.25*step(0.90,q.x)-0.25*step(0.90,q.y); } // kockás
    else if (h.x < 0.60) { float q = y*11.5+0.6*g.x, w = fract(q)-0.5; N += (vec3(0.0, -sin(w*6.2832)*0.55*fine, 0.0)); base *= 1.0-0.42*smoothstep(0.40,0.5,abs(w))*(0.4+0.6*fine); rough = 0.52; } // steppelt dzseki
    else if (h.x < 0.68) v = step(abs(y-1.24), 0.045); // mellkascsík
    base = mix(base, two, v);
    float bend = arm > 0.3 ? smoothstep(0.16,0.0,abs(y-1.13)) : smoothstep(0.20,0.0,abs(y-0.98))+0.25; N += (vec3(g.x, g.y*1.6, g.y)*0.62*bend*fine);
  } else if (reg > 1.5 && reg < 2.5) {
    float blue = smoothstep(0.004,0.03,base.b-base.r), thigh = smoothstep(0.03,0.09,vPL.z)*smoothstep(0.50,0.62,y)*smoothstep(0.88,0.74,y); base *= 1.0+blue*(0.55*thigh+0.5*smoothstep(0.10,0.0,abs(y-0.52))*step(0.02,vPL.z))*(0.7+g.x); base *= 1.0-0.35*fine*smoothstep(0.004,0.0,abs(vPL.z+0.012))*step(0.1,abs(vPL.x));
    float bend = smoothstep(0.13,0.0,abs(y-0.50))+smoothstep(0.24,0.10,y)*0.9+0.15; N += (vec3(g.x, g.y*1.7, g.y)*0.60*bend*fine);
  }
}
`;

const pose = { value: null as DataTexture | null }, face = { value: null as Texture | null };
function material(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 }); m.customProgramCacheKey = () => 'ember2';
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, { tPose: pose, tFace: face, hevNoise: HEV.hevNoise });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <beginnormal_vertex>', 'hvPerson(uv); vec3 objectNormal = hvNor;').replace('#include <begin_vertex>', 'vec3 transformed = hvPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <color_fragment>', `
	{ vec3 b = vPC; hvRough = vPM.x; hvN = vec3(0.0); vec4 t = texture2D(tFace, vFace.xy);
	if (vFace.z > 0.5) {
		if (vFace.z > 1.5) { if (t.a < 0.42) discard; hvRough = 0.66; } else hvRough = mix(0.52, 0.80, t.a);
		vec3 skin = mix(vec3(0.80,0.72,0.66), vec3(1.05,1.0,0.98), smoothstep(0.0,0.9,vVar.x))*mix(vec3(0.42,0.36,0.33), vec3(1.0), smoothstep(0.02,0.09,vVar.x)), hair = mix(vec3(0.42,0.43,0.47), vec3(1.22,1.10,0.96), vVar.y); b = t.rgb*mix(skin, hair, t.a);
	} else { float g = texture2D(hevNoise, vec2(vPL.x+vPL.z, vPL.y)*11.0).b; b *= 1.0+(g-0.5)*0.22; wearCloth(b, hvRough, hvN); }
	diffuseColor.rgb = b*(0.35+0.65*vPM.w); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(hvRough, 0.05, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPM.y;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n	normal = normalize(normal + hvN * 0.8);');
  };
  return m;
}
function depth(): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking }); m.customProgramCacheKey = () => 'ember2-arnyek';
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => { s.uniforms.tPose = pose; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', 'hvPerson(uv); vec3 transformed = hvPos;'); }; return m;
}

type Geo = Map<string, BufferGeometry>;
let assets: Promise<Geo> | null = null;
/** people.glb: a nagy pontosságot nem igénylő adatok 8 bitre csomagolva */
export function loadPeople(base: string): Promise<Geo> {
  return (assets ??= Promise.all([
    fetch(new URL('models/people.glb', base)).then((r) => { if (!r.ok) throw new Error(`people.glb: ${r.status}`); return r.arrayBuffer(); }),
    fetch(new URL('tex/faces.webp', base)).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
  ]).then(([buf, img]) => {
    const t = new Texture(img as unknown as HTMLImageElement); t.flipY = false; t.colorSpace = SRGBColorSpace; t.generateMipmaps = true; t.minFilter = LinearMipmapLinearFilter; t.magFilter = LinearFilter; t.anisotropy = 4; t.needsUpdate = true; face.value = t;
    const v = new DataView(buf), jl = v.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), at = 28 + jl, W: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    const get = (i: number): Float32Array | Uint16Array | Uint32Array => { const a = g.accessors[i], o = at + (g.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * W[a.type]; return a.componentType === 5126 ? new Float32Array(buf.slice(o, o + n * 4)) : a.componentType === 5125 ? new Uint32Array(buf.slice(o, o + n * 4)) : new Uint16Array(buf.slice(o, o + n * 2)); };
    const pack = (a: ArrayLike<number>, k: number, signed: boolean): BufferAttribute => { const n = a.length / k, d = signed ? new Int8Array(n * 4) : new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) d[i * 4 + j] = signed ? Math.round(a[i * k + j] * 127) : Math.max(0, Math.min(255, Math.round(a[i * k + j] * 255))); return new BufferAttribute(d, 4, true); };
    const out: Geo = new Map();
    for (const m of g.meshes) { const p = m.primitives[0], A = p.attributes, q = new BufferGeometry(); q.setAttribute('position', new BufferAttribute(get(A.POSITION), 3)); q.setAttribute('normal', pack(get(A.NORMAL), 3, true)); q.setAttribute('uv', new BufferAttribute(get(A.TEXCOORD_0), 2)); q.setAttribute('aCol', new BufferAttribute(get(A._COL), 3)); q.setAttribute('aMat', pack(get(A._MAT), 4, false)); q.setIndex(new BufferAttribute(get(p.indices), 1)); out.set(m.name, q); }
    return out;
  }));
}

/** Emberek egy csoportja. Képkockánként: begin, put…, end. */
export class Crowd {
  readonly group = new Group(); private mesh: InstancedMesh[] = []; private attr: InstancedBufferAttribute[][] = []; private count = new Int32Array(KINDS * 3); private data: Float32Array; private tex: DataTexture; private rows = 0; private cap: number;
  constructor(geo: Geo, cap: number) {
    this.cap = cap; this.data = new Float32Array(cap * POSE); this.tex = new DataTexture(this.data, POSE / 4, cap, RGBAFormat, FloatType); this.tex.magFilter = this.tex.minFilter = NearestFilter; pose.value = this.tex; const mat = material(), dep = depth();
    for (let k = 0; k < KINDS; k++) for (let l = 0; l < 3; l++) {
      const per = l === 2 ? Math.ceil((cap / KINDS) * 1.7) : 24, g = geo.get(`person${k}${['', '_mid', '_lo'][l]}`)!.clone(), at = ['iA', 'iB', 'iC'].map((n) => { const q = new InstancedBufferAttribute(new Float32Array(per * 4), 4); q.setUsage(DynamicDrawUsage); g.setAttribute(n, q); return q; });
      const m = new InstancedMesh(g, mat, per); m.instanceMatrix.setUsage(DynamicDrawUsage); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.customDepthMaterial = dep; m.count = 0; m.visible = false; m.name = `ember${k}-${l}`; this.mesh.push(m); this.attr.push(at); this.group.add(m);
    }
  }
  get visible(): number { return this.rows; }
  begin(): void { this.count.fill(0); this.rows = 0; }
  /** m: a talp helye és iránya, +Z az orr felé */
  put(kind: number, dist: number, look: ArrayLike<number>, body: Body, seated: boolean, m: Matrix4): boolean {
    let k = kind * 3 + (dist > MID ? 2 : dist > NEAR ? 1 : 0); while (k % 3 < 2 && this.count[k] >= this.mesh[k].instanceMatrix.count) k++; const M = this.mesh[k], j = this.count[k]; if (this.rows >= this.cap || j >= M.instanceMatrix.count) return false; this.count[k]++; const row = this.rows++; this.data.set(body.pose, row * POSE); m.toArray(M.instanceMatrix.array, j * 16);
    const [A, B, C] = this.attr[k]; A.setXYZW(j, look[0], look[1], look[2], SIZE[kind]); B.setXYZW(j, look[3], look[4], look[5], seated ? 1 : 0); C.setXYZW(j, row, look[6], look[8], look[7]); return true;
  }
  end(): void { this.mesh.forEach((m, k) => { m.count = this.count[k]; m.visible = m.count > 0; if (!m.visible) return; m.instanceMatrix.needsUpdate = true; for (const a of this.attr[k]) a.needsUpdate = true; }); if (this.rows) this.tex.needsUpdate = true; }
  dispose(): void { for (const m of this.mesh) { m.geometry.dispose(); m.dispose(); } this.tex.dispose(); }
}
