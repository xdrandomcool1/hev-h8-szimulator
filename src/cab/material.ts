// A fülke anyagai. Egyetlen PBR-anyag minden átlátszatlan felületre (csúcsonkénti szín, érdesség, fémesség, fajta), sütött égbolt-fénytérképpel,
// saját napárnyéktérképpel és analitikus ablaktükröződéssel. A jelenet lámpáit NEM a three fényhurka számolja, hanem a CabView adja át uniformban,
// így a megjelenítő árnyékfokozataitól és a kocsiszekrénytől független.
import { Color, DoubleSide, Matrix3, Matrix4, MeshStandardMaterial, ShaderChunk, ShaderMaterial, type Texture, Vector3, Vector4 } from 'three';
import type { CabAssets } from './assets.ts';

export interface CabUniforms {
  tDetail: { value: Texture | null }; tLight: { value: Texture | null }; tShadow: { value: Texture | null }; uLmScale: { value: Vector3 };
  /** Nap: irány a kocsi keretében, besugárzás */ uSunDir: { value: Vector3 }; uSun: { value: Color }; uSunOn: { value: number };
  /** égbolt és talaj besugárzása */ uSky: { value: Color }; uGround: { value: Color }; /** fülkelámpa és műszervilágítás */ uCabLamp: { value: Color }; uInstr: { value: number };
  uShadowMat: { value: Matrix4 }; uToCab: { value: Matrix3 }; uLamp: { value: Float32Array }; uHi: { value: number }; uHiCol: { value: Color };
  /** szélvédőnyílás: félszélesség, alja, teteje, osztó x */ uOpen: { value: Vector4 }; /** oldalablak: z0, z1, y0, y1 */ uSide: { value: Vector4 }; /** roló alja */ uBlind: { value: number };
  uRain: { value: number }; uTime: { value: number }; uWipe: { value: number }; uOdo: { value: number }; uDoors: { value: Vector3 }; uCabPos: { value: Matrix4 };
}
export function cabUniforms(a: CabAssets): CabUniforms {
  const m = a.json.meta, o = m.opening, w = m.sideWindow;
  return {
    tDetail: { value: a.tex?.detail ?? null }, tLight: { value: a.tex?.light ?? null }, tShadow: { value: null }, uLmScale: { value: new Vector3().fromArray(m.light ?? [1, 6, 1.5]) },
    uSunDir: { value: new Vector3(0.3, 0.8, -0.4).normalize() }, uSun: { value: new Color(3, 2.9, 2.7) }, uSunOn: { value: 1 }, uSky: { value: new Color(1, 1.1, 1.2) }, uGround: { value: new Color(0.3, 0.3, 0.25) }, uCabLamp: { value: new Color(0, 0, 0) }, uInstr: { value: 0 },
    uShadowMat: { value: new Matrix4() }, uToCab: { value: new Matrix3() }, uLamp: { value: new Float32Array(16) }, uHi: { value: -1 }, uHiCol: { value: new Color(0.5, 0.42, 0.15) },
    uOpen: { value: new Vector4(o.half, o.y0, o.y1, o.pillarX) }, uSide: { value: new Vector4(w.z0, w.z1, w.y0, w.y1) }, uBlind: { value: 2.3 }, uRain: { value: 0 }, uTime: { value: 0 }, uWipe: { value: 0 }, uOdo: { value: 0 }, uDoors: { value: new Vector3() }, uCabPos: { value: new Matrix4() },
  };
}
/** Közös GLSL: mit lát egy visszaverődő sugár a fülkében (ablakok, falak). p, r a kocsi keretében. */
const ENV = /* glsl */`
uniform vec3 uSky, uGround, uCabLamp, uSunDir, uSun; uniform vec4 uOpen, uSide; uniform float uBlind;
float cabBox(vec2 p, vec2 a, vec2 b, float s){ vec2 q = smoothstep(a - s, a + s, p) * (1. - smoothstep(b - s, b + s, p)); return q.x * q.y; }
vec3 cabOut(vec3 r, float ro){ float h = smoothstep(-.06 - ro * .5, .10 + ro * .5, r.y); vec3 s = uSky * mix(1.25, .75, clamp(r.y, 0., 1.)); return mix(uGround * .8 + uSun * .035, s, h) / PI; }
vec3 cabEnv(vec3 p, vec3 r, float ro, float vis){
  float w = 0.;
  if (r.z < -1e-3) { float t = (-8.83 - p.z) / r.z; if (t > 0.) { vec3 q = p + r * t; float s = .012 + ro * ro * t * 1.1; w = cabBox(q.xy, vec2(-uOpen.x, uOpen.y), vec2(-uOpen.w - .022, uOpen.z), s) + cabBox(q.xy, vec2(-uOpen.w + .022, uOpen.y), vec2(uOpen.w - .022, min(uOpen.z, uBlind)), s) + cabBox(q.xy, vec2(uOpen.w + .022, uOpen.y), vec2(uOpen.x, 2.43), s); } }
  if (abs(r.x) > 1e-3) { float t = (sign(r.x) * 1.31 - p.x) / r.x; if (t > 0.) { vec3 q = p + r * t; float s = .012 + ro * ro * t * 1.1; w = max(w, cabBox(q.zy, uSide.xz, uSide.yw, s)); } }
  vec3 wall = (uSky * .34 + uSun * .05 + uCabLamp * .30) * mix(vec3(.12, .22, .42), vec3(.62, .64, .62), smoothstep(.2, .7, r.y)) / PI * (.35 + vis);
  return mix(wall, cabOut(r, ro), min(w, 1.));
}`;
const SHADOW = /* glsl */`
uniform sampler2D tShadow; uniform mat4 uShadowMat; uniform float uSunOn;
float cabTap(vec2 uv, float z){ return step(z, texture2D(tShadow, uv).r); }
float cabSun(vec3 p, vec3 n){
  if (uSunOn < .5) return 0.;
  float nl = clamp(dot(n, uSunDir), 0., 1.); vec4 s = uShadowMat * vec4(p + n * (.0035 + .004 * (1. - nl)), 1.); vec3 c = s.xyz * .5 + .5; if (c.z >= 1.) return 1.; float z = c.z - .0010;
  const float N = 1536.; vec2 t = c.xy * N - .5, f = fract(t); vec2 b = (floor(t) + .5) / N; float px = 1. / N;
  float a = 0.; vec4 r;
  // 3x3-as szűrő kétlineáris súlyokkal (4x4 mintapont)
  for (int j = -1; j <= 2; j++) { float wy = j == -1 ? 1. - f.y : j == 2 ? f.y : 1.; for (int i = -1; i <= 2; i++) { float wx = i == -1 ? 1. - f.x : i == 2 ? f.x : 1.; a += wx * wy * cabTap(b + vec2(float(i), float(j)) * px, z); } }
  return a / 9.;
}`;

// A three fényblokkjának eleje kell (geometria, material.dfg, többszörös szórás); a lámpahurkok helyére a saját fényünk kerül.
const LIGHT_HEAD = (() => { const c = ShaderChunk.lights_fragment_begin, i = c.indexOf('IncidentLight directLight;'); if (i < 0) throw new Error('fülke: a three fényblokkja megváltozott'); return c.slice(0, i) + 'IncidentLight directLight;'; })();

export function cabMaterial(a: CabAssets, u: CabUniforms, moving: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map: a.tex?.atlas ?? null, roughness: 1, metalness: 0 }); m.name = moving ? 'fulke-mozgo' : 'fulke-fix';
  m.customProgramCacheKey = () => m.name + '7';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aLm; attribute vec4 aCol, aMat; varying vec2 vLm; varying vec4 vCol, vMatP; varying vec3 vCab; flat varying float vBone;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
      vLm = aLm; vCol = aCol; vMatP = aMat; vCab = transformed; vBone = ${moving ? 'skinIndex.x' : '-9.'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D tDetail, tLight; uniform vec3 uLmScale, uHiCol; uniform float uInstr, uHi, uTime; uniform float uLamp[16]; uniform mat3 uToCab;
      varying vec2 vLm; varying vec4 vCol, vMatP; varying vec3 vCab; flat varying float vBone; ${ENV} ${SHADOW}
      vec3 cabLin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(vec3(.04045), c)); }
      vec3 cabBump(vec3 n, float h, float k){ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, n), r2 = cross(n, sx); float d = dot(sx, r1); vec3 g = sign(d) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(d) * n - k * g); }
      float cKind, cRough, cMetal, cHeight, cBumpK; vec3 cLm;`)
      .replace('#include <map_fragment>', `
      cKind = floor(vMatP.w * 255. + .5); cRough = vMatP.x; cMetal = vMatP.y; cHeight = 0.; cBumpK = 0.; vec3 cb = cabLin(vCol.rgb);
      cLm = texture2D(tLight, vLm).rgb; cLm *= cLm * uLmScale;
      if (cKind == 1.) {
        vec4 d = texture2D(tDetail, vMapUv / .6), e = texture2D(tDetail, vMapUv / 2.7 + .37); float wear = vCol.a;
        cb *= mix(.90, 1.07, e.g) * mix(.96, 1.03, d.g); float sc = d.r * smoothstep(.25, .75, e.b + .15);
        cb = mix(cb, cb * 1.25 + .055, sc * .5); cRough += sc * .22 + (e.g - .5) * .14;
        // lepattogzás: éleken gyakori, sík lapon ritka folt; alatta sötét alapozó és csupasz fém
        float chip = smoothstep(.0, .05, d.g * .62 + e.g * .38 + wear * .34 - 1.045 + .06 * wear), bare = smoothstep(.10, .20, d.g * .62 + e.g * .38 + wear * .34 - 1.045);
        cb = mix(cb, mix(vec3(.16, .13, .10), vec3(.38, .36, .33), bare), chip * .85); cRough = mix(cRough, .55, chip); cMetal = mix(cMetal, .35, bare * chip); cHeight = d.b - chip * .6; cBumpK = .00016;
      } else if (cKind == 2.) { vec4 d = texture2D(tDetail, vMapUv * 5.), e = texture2D(tDetail, vMapUv * 1.1); cb *= mix(.75, 1.25, e.g); cRough += (e.b - .5) * .2; cHeight = d.g * .7 + e.b; cBumpK = .0003; }
      else if (cKind != 3.) cb *= texture2D(map, vMapUv).rgb;
      diffuseColor.rgb = cb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(cRough, .08, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = cMetal;')
      .replace('#include <normal_fragment_maps>', 'if (cBumpK > 0.) { float fade = 1. - smoothstep(.0009, .004, length(fwidth(vCab))); if (fade > 0.) normal = cabBump(normal, cHeight, cBumpK * fade); }')
      .replace('#include <emissivemap_fragment>', `
      if (cKind == 3.) { int li = int(vMatP.z * 255. + .5); float on = li < 16 ? uLamp[li] : 0.; vec3 lc = cb; if (li == 240) { totalEmissiveRadiance += uCabLamp * 1.6; } else { float fr = pow(clamp(dot(normalize(vViewPosition), normal), 0., 1.), .7); totalEmissiveRadiance += (lc * 3.2 + vec3(.25) * lc.r) * on * mix(.45, 1.25, fr); diffuseColor.rgb = lc * mix(.45, .8, on); cRough = .1; } }
      if (cKind == 4.) totalEmissiveRadiance += cb * uInstr * .55;
      if (uHi >= 0. && abs(vBone - uHi) < .5) totalEmissiveRadiance += uHiCol * (.30 + .12 * sin(uTime * 6.)) * (.35 + cb);`)
      .replace('#include <lights_fragment_begin>', `${LIGHT_HEAD}
      vec3 cN = normalize(uToCab * inverseTransformDirection(normal, viewMatrix)), cV = normalize(uToCab * inverseTransformDirection(geometryViewDir, viewMatrix));
      directLight.direction = normalize((viewMatrix * vec4(uSunDir * uToCab, 0.)).xyz); directLight.visible = true;
      directLight.color = uSun * cabSun(vCab, cN) * .78; RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
      float cAmb = max(cLm.r, .09); vec3 cTint = mix(vec3(.82, .91, 1.05), vec3(1.), smoothstep(.0, .55, cAmb));
      float cSky = pow(cAmb, .50); float cFill = .34 + .14 * (1. - smoothstep(.04, .50, cAmb));
      vec3 iblIrradiance = vec3(0.), irradiance = (uSky + uSun * .11) * (cSky * .55 + .45) * cTint * 2.50 + uCabLamp * cLm.g + (uSky + uGround * .75 + uSun * .05) * cFill + vec3(1., .86, .62) * uInstr * cLm.b * 1.8;
      vec3 radiance = vec3(0.), clearcoatRadiance = vec3(0.);`)
      .replace('#include <lights_fragment_maps>', `
      { vec3 rr = reflect(-cV, cN); radiance += cabEnv(vCab, rr, material.roughness, cLm.r) * mix(.62, 1.12, smoothstep(.0, .28, cLm.r + cLm.g * .2)) + uCabLamp * cLm.g * .12; }`)
      .replace('#include <aomap_fragment>', '');
  };
  return m;
}

/** Üvegek: szélvédő (0), oldalablak (1), műszerüveg (2). Enyhe tükröződés, por, eső. */
export function glassMaterial(u: CabUniforms): ShaderMaterial {
  return new ShaderMaterial({
    name: 'fulke-uveg', uniforms: u as never, transparent: true, depthWrite: false, side: DoubleSide,
    vertexShader: /* glsl */`attribute float aKind; varying vec3 vCab, vN, vW; varying vec2 vUv; varying float vK; varying vec4 vP; void main(){ vCab = position; vN = normal; vUv = uv; vK = aKind; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; vP = gl_Position; }`,
    fragmentShader: /* glsl */`
      #include <common>
      uniform sampler2D tDetail; uniform mat3 uToCab; uniform float uRain, uTime, uWipe, uSunOn; varying vec3 vCab, vN, vW; varying vec2 vUv; varying float vK; ${ENV}
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      vec3 drops(vec2 p, float t){ vec2 g = floor(p), f = fract(p) - .5; float r = h21(g); vec2 o = vec2(h21(g + 3.1), h21(g + 7.7)) - .5; float life = fract(r + t * (.08 + r * .10)); float s = .20 * r * smoothstep(0., .06, life) * (1. - smoothstep(.7, 1., life)); vec2 d = f - o * .55; float m = 1. - smoothstep(s * .7, s + .02, length(d)); return vec3(d / max(s, .01), m); }
      void main(){
        vec3 V = normalize(uToCab * vW), N = normalize(vN); if (dot(N, V) > 0.) N = -N; float c = clamp(-dot(N, V), 0., 1.), F = .04 + .96 * pow(1. - c, 5.); vec3 R = reflect(V, N); vec3 col; float al;
        if (vK > 1.5) { col = cabEnv(vCab, R, .02, .5); al = F * 1.15 + .012; col *= 1.; gl_FragColor = vec4(col * al, al * .6); }
        else {
          vec2 q = vK > .5 ? vCab.zy : vCab.xy; vec4 d = texture2D(tDetail, q / 1.7), e = texture2D(tDetail, q * 1.9 + .3); vec2 w = q - vec2(0., 1.68); float rr = length(w), an = atan(w.y, w.x);
          float clean = vK > .5 ? .35 : smoothstep(.10, .14, rr) * (1. - smoothstep(.60, .64, rr)) * smoothstep(.62, .72, an) * (1. - smoothstep(2.15, 2.25, an)) * .8;
          float edge = vK > .5 ? 0. : max(smoothstep(.13, 0., q.y - uOpen.y), 0.); float dust = (.010 + .018 * d.g * d.g + .012 * smoothstep(.55, 1., e.g) + edge * .08) * (1. - clean * .75) + e.r * .035 * (.4 + clean);
          float g = pow(clamp(dot(V, uSunDir), 0., 1.), 6.); vec3 scat = (uSky * .55 + uSun * (.05 + g * 1.6) * uSunOn) / PI; col = scat * dust; al = dust * .55;
          vec3 inR = (uSky * .03 + uCabLamp * .35) / PI; col += inR * F * vec3(.55, .75, 1.);
          if (uRain > .001 && vK < .5) { vec3 a = drops(q * 38., uTime) + drops(q * 71. + 9., uTime * 1.3) * .8; float since = uWipe > 0. ? clamp(1. - clean, .12, 1.) : 1.; float m = clamp(a.z, 0., 1.) * since * step(h21(floor(q * 38.)), .25 + uRain * .75); vec3 dn = vec3(a.xy, 0.); col = mix(col, cabOut(normalize(vec3(V.x - dn.x * .5, -V.y * .5 + dn.y * .7, V.z)), .1) * .9, m * .65); al = mix(al, .78, m * .8); }
          gl_FragColor = vec4(col, al);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, premultipliedAlpha: true,
  });
}

/** Külső tükör: analitikus kép (saját kocsioldal, sínek, talaj, fasor, ég), nem kell hozzá második renderelés. */
export function mirrorMaterial(u: CabUniforms, side: number): ShaderMaterial {
  return new ShaderMaterial({
    name: `fulke-tukor${side}`, uniforms: { ...u, uSideSign: { value: side } } as never, side: DoubleSide,
    vertexShader: /* glsl */`varying vec3 vCab, vN, vW; varying vec2 vUv; void main(){ vec4 q = modelMatrix * vec4(position, 1.); vCab = (uCabPosX * vec4(position, 1.)).xyz; vN = mat3(uCabPosX) * normal; vUv = uv; vW = q.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * q; }`.replace('void main', 'uniform mat4 uMirrorPos; void main').replaceAll('uCabPosX', 'uMirrorPos'),
    fragmentShader: /* glsl */`
      #include <common>
      uniform sampler2D tDetail; uniform mat3 uToCab; uniform float uSideSign, uOdo, uSunOn; uniform vec3 uDoors; varying vec3 vCab, vN, vW; varying vec2 vUv; ${ENV}
      float n2(vec2 p){ return texture2D(tDetail, p).g; }
      void main(){
        vec3 V = normalize(uToCab * vW), N = normalize(vN); vec2 b = vUv - .5; N = normalize(N + vec3(-uSideSign * b.x * .22, b.y * .10, 0.)); vec3 r = reflect(V, N), p = vCab; float S = uSideSign; vec3 col; vec3 E = uSky * .75 + uSun * .28;
        float s = S * p.x, k = S * r.x; float t = 1e5; int hit = 0;
        if (k < -1e-4) { float q = (1.34 - s) / k; vec3 h = p + r * q; if (q > 0. && h.y > .43 && h.y < 3.02 && h.z > -8.6 && h.z < 44.5) { t = q; hit = 1; } }
        if (r.y < -1e-4) { float q = -p.y / r.y; if (q < t) { t = q; hit = 2; } }
        vec3 h = p + r * min(t, 4e3);
        if (hit == 1) {
          float z = mod(h.z + 8.905, 17.81); vec3 g = vec3(.020, .21, .17), wh = vec3(.66, .67, .62); col = h.y > 1.60 ? g : h.y > 1.02 ? wh : g; if (h.y > 2.9) col = g * .7;
          float win = 0.; for (int i = 0; i < 3; i++) { float dz = z - (2.6 + float(i) * 5.6); if (dz > 0. && dz < 1.3 && h.y > .84 && h.y < 2.86) { float op = S < 0. ? uDoors.x : uDoors.y; col = abs(dz - .65) < .62 * op ? vec3(.02) : (h.y > 1.7 && h.y < 2.6 && abs(abs(dz - .65) - .32) < .2 ? vec3(.03, .04, .05) : vec3(.42, .45, .48)); } }
          float wz = mod(z - 4.3, 1.462); if (h.y > 1.72 && h.y < 2.62 && z > 1.2 && wz > .15 && wz < 1.2 && mod(z - 2.6, 5.6) > 1.45) col = vec3(.03, .04, .05) + uSky * .05;
          if (z < .12 || z > 17.69) col *= .15; col *= E / PI * (.75 + .5 * max(0., S * uSunDir.x) * uSunOn);
        } else if (hit == 2) {
          float x = h.x, z = h.z + uOdo; float bal = smoothstep(2.9, 2.2, abs(x)); float x2 = min(abs(abs(x) - .75), abs(abs(x - 4.45) - .75)); float n = n2(vec2(x, z) * .43), m = n2(vec2(x, z) * .05); float lod = exp(-t * .05);
          col = mix(mix(vec3(.10, .13, .045), vec3(.16, .15, .08), m), vec3(.20, .185, .16) * mix(1., .6 + .8 * n, lod), max(bal, smoothstep(2.4, 1.8, abs(x - 4.45)))); float sl = smoothstep(.32, .28, abs(mod(z, .62) - .31)) * step(abs(x), 1.25) * lod; col = mix(col, vec3(.27, .25, .22), sl * .7);
          col = mix(col, vec3(.32, .28, .25), smoothstep(.05 + t * .001, .03, x2) * step(x, 6.)); col *= E / PI * (h.x * S < 2.2 && h.z > -9. && h.z < 44. && abs(x) < 1.5 ? .4 : 1.); col = mix(col, uSky / PI * .85, 1. - exp(-t * .0016));
        } else { float az = r.x / max(abs(r.z), .05); float tr = .035 + .07 * n2(vec2(az * .35 + uOdo * .0007, .2)) + .05 * n2(vec2(az * 1.7 + uOdo * .003, .6)); vec3 tree = mix(vec3(.05, .075, .03), vec3(.11, .14, .05), n2(vec2(az * 3. + uOdo * .003, r.y * 5.))) * E / PI; col = mix(tree, cabOut(r, .0), smoothstep(tr - .008, tr + .008, r.y)); }
        gl_FragColor = vec4(col * .86, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
