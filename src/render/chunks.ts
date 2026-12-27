// A three.js közös shaderdarabjainak cseréje. Azért globális, mert így BÁRKI anyaga (vonat, fülke, állomás) külön teendő nélkül megkapja
// a lépcsőzetes árnyékot, a légköri párát, a közös tónusleképezést, és a darabkezelő összevont rajzolását.
// Mellékhatásos modul: a legelső anyag lefordítása előtt importálni kell (materials.ts, pbr.ts, view.ts megteszi).
import { ShaderChunk, ShaderLib } from 'three';
import { paramNum } from '../core/query.ts';
import { HEV, LIT, WET } from './shared.ts';

/** A köd/pára élő paraméterei: 6 × vec4. [0] rgb: kioltás 1/m, w: be; [1..4] a horizont színe a Naphoz mért iránytól; [5] xz: Nap iránya vízszintesen, y: szemmagasság, w: skálamagasság */
export const ATM = new Float32Array(24);

const C = ShaderChunk as unknown as Record<string, string>;
const replace = (chunk: string, from: string | RegExp, to: string): void => { const s = C[chunk].replace(from, () => to); if (s === C[chunk]) console.error('shaderdarab nem cserélhető:', chunk); C[chunk] = s; };

// --- összevont rajzolás (batch.ts) -------------------------------------------------------------------------------------------------
// modelMatrix[3].x: -1 = darabgeometria (a darab sorszáma a hevNS.w csúcsattribútumban), >= 0 = példányos rajz: a futamtábla első sora.
C.batching_pars_vertex = /* glsl */ `
#ifdef USE_BATCHING
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	attribute vec4 hevNS;
	vec3 hevTint = vec3( 1.0 );
	mat4 hevBatch() {
		float base = modelMatrix[ 3 ].x;
		if ( base < 0.0 ) return mat4( 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0, 0.0, texelFetch( batchingTexture, ivec2( int( hevNS.w + 0.5 ), 0 ), 0 ).xyz, 1.0 );
		int run = int( base + 0.5 ) + gl_DrawID, i = int( texelFetch( batchingIdTexture, ivec2( run & 1023, run >> 10 ), 0 ).r ) + gl_InstanceID;
		ivec2 t = ivec2( ( i & 255 ) << 2, i >> 8 );
		vec4 a = texelFetch( batchingTexture, t, 0 ), b = texelFetch( batchingTexture, t + ivec2( 1, 0 ), 0 ), c = texelFetch( batchingTexture, t + ivec2( 2, 0 ), 0 ), d = texelFetch( batchingTexture, t + ivec2( 3, 0 ), 0 );
		vec3 o = texelFetch( batchingTexture, ivec2( int( d.x + 0.5 ), 0 ), 0 ).xyz;
		hevTint = d.yzw;
		return mat4( a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w + o.x, b.w + o.y, c.w + o.z, 1.0 );
	}
#endif`;
C.batching_vertex = /* glsl */ `
#ifdef USE_BATCHING
	mat4 batchingMatrix = hevBatch();
	#if defined( USE_BATCHING_COLOR ) && defined( HEV_VCOLOR )
		vColor.rgb *= hevTint;
	#endif
#endif`;
replace('color_pars_vertex', 'varying vec4 vColor;', 'varying vec4 vColor;\n	#define HEV_VCOLOR');
replace('color_vertex', 'vColor *= getBatchingColor( getIndirectIndex( gl_DrawID ) );', '// batching_vertex szorozza be');
replace('project_vertex', 'mvPosition = modelViewMatrix * mvPosition;', `
#ifdef USE_BATCHING
	mvPosition = viewMatrix * mvPosition;
#else
	mvPosition = modelViewMatrix * mvPosition;
#endif`);
replace('worldpos_vertex', 'worldPosition = modelMatrix * worldPosition;', `
	#ifndef USE_BATCHING
		worldPosition = modelMatrix * worldPosition;
	#endif`);

// --- levegőperspektíva -------------------------------------------------------------------------------------------------------------
// Hullámhosszfüggő kioltás és az ég horizontszínével egyező beszórás, a tónusleképezés ELŐTT.
replace('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth;\n	varying vec3 vHevRel;');
replace('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z;\n	vHevRel = mvPosition.xyz * mat3( viewMatrix );');
C.fog_pars_fragment = /* glsl */ `
#ifdef USE_FOG
	uniform vec3 fogColor;
	uniform float fogNear;
	uniform float fogFar;
	uniform float fogDensity;
	uniform vec4 hevAtm[ 6 ];
	varying float vFogDepth;
	varying vec3 vHevRel;
	vec3 hevHorizon( vec3 dir ) {
		float c = dot( dir.xz, hevAtm[ 5 ].xz ) / max( length( dir.xz ), 1e-4 ), p = max( c, 0.0 ); p *= p; p *= p; p *= p;
		return max( hevAtm[ 1 ].rgb + hevAtm[ 2 ].rgb * c + hevAtm[ 3 ].rgb * c * c + hevAtm[ 4 ].rgb * p, vec3( 0.0 ) );
	}
	vec3 hevFog( vec3 color ) {
		float d = length( vHevRel );
		vec3 dir = vHevRel / max( d, 1e-4 );
		// exponenciális légkör: a szemtől d-ig vett átlagos sűrűség
		float k = vHevRel.y / hevAtm[ 5 ].w, avg = abs( k ) < 1e-3 ? 1.0 : ( 1.0 - exp( - k ) ) / k;
		vec3 T = exp( - hevAtm[ 0 ].rgb * d * avg );
		return color * T + hevHorizon( dir ) * ( 1.0 - T );
	}
#endif`;
C.tonemapping_fragment = /* glsl */ `
#ifdef USE_FOG
	gl_FragColor.rgb = hevAtm[ 0 ].w > 0.0 ? hevFog( gl_FragColor.rgb ) : mix( gl_FragColor.rgb, fogColor, smoothstep( fogNear, fogFar, vFogDepth ) );
#endif
` + C.tonemapping_fragment;
C.fog_fragment = '';

// --- tónusleképezés: AgX, enyhe filmes kontraszttal és telítettséggel -----------------------------------------------------------------
replace('tonemapping_pars_fragment', /vec3 CustomToneMapping\(\s*vec3 color\s*\)\s*\{[^}]*\}/, /* glsl */ `
vec3 CustomToneMapping( vec3 color ) {
	color = AgXToneMapping( color );
	float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = max( mix( vec3( l ), color, 1.36 ), vec3( 0.0 ) );
	color = pow( color, vec3( 1.2 ) ) * 1.09;
	return color * vec3( 1.012, 1.0, 0.985 ); // leheletnyi melegítés: a fotók fehéregyensúlya
}`);

// --- lépcsőzetes napárnyék ------------------------------------------------------------------------------------------------------------
// Három irányfény ugyanazzal az iránnyal: csak az elsőnek van megvilágító szerepe, a másik kettő a távolabbi árnyékfokozat térképe.
C.shadowmap_pars_fragment += `
#define HEV_TAPS ${paramNum('taps', 9)}
uniform float hevLit[ 1 ];
` + /* glsl */ `float hevSunVis = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2 && defined( SHADOWMAP_TYPE_PCF )
	// 5×5-ös sátorszűrő 9 hardveres mintával: zajmentes, texelhatár nélküli él
	float hevTent( sampler2DShadow map, vec2 size, vec3 c ) {
		#if HEV_TAPS == 4
			vec2 h = 0.75 / size; // 4 hardveres minta: kissé keményebb él, kevesebb mint fele mintavétel
			return 0.25 * ( texture( map, c + vec3( - h.x, - h.y, 0.0 ) ) + texture( map, c + vec3( h.x, - h.y, 0.0 ) ) + texture( map, c + vec3( - h.x, h.y, 0.0 ) ) + texture( map, c + vec3( h.x, h.y, 0.0 ) ) );
		#else
		vec2 uv = c.xy * size + 0.5, b = floor( uv ), s = uv - b; b = ( b - 0.5 ) / size;
		vec3 u = vec3( ( 4.0 - 3.0 * s.x ), 7.0, 1.0 + 3.0 * s.x ), v = vec3( ( 4.0 - 3.0 * s.y ), 7.0, 1.0 + 3.0 * s.y );
		vec3 x = vec3( ( 3.0 - 2.0 * s.x ) / u.x - 2.0, ( 3.0 + s.x ) / 7.0, s.x / u.z + 2.0 ) / size.x, y = vec3( ( 3.0 - 2.0 * s.y ) / v.x - 2.0, ( 3.0 + s.y ) / 7.0, s.y / v.z + 2.0 ) / size.y;
		float r = 0.0;
		r += u.x * v.x * texture( map, vec3( b + vec2( x.x, y.x ), c.z ) ) + u.y * v.x * texture( map, vec3( b + vec2( x.y, y.x ), c.z ) ) + u.z * v.x * texture( map, vec3( b + vec2( x.z, y.x ), c.z ) );
		r += u.x * v.y * texture( map, vec3( b + vec2( x.x, y.y ), c.z ) ) + u.y * v.y * texture( map, vec3( b + vec2( x.y, y.y ), c.z ) ) + u.z * v.y * texture( map, vec3( b + vec2( x.z, y.y ), c.z ) );
		r += u.x * v.z * texture( map, vec3( b + vec2( x.x, y.z ), c.z ) ) + u.y * v.z * texture( map, vec3( b + vec2( x.y, y.z ), c.z ) ) + u.z * v.z * texture( map, vec3( b + vec2( x.z, y.z ), c.z ) );
		return r / 144.0;
		#endif
	}
	vec3 hevBiased( vec3 c, float bias ) {
		#ifdef USE_REVERSED_DEPTH_BUFFER
			c.z -= bias;
		#else
			c.z += bias;
		#endif
		return c;
	}
	float hevSunShadow() {
		vec3 c0 = vDirectionalShadowCoord[ 0 ].xyz, c1 = vDirectionalShadowCoord[ 1 ].xyz, c2 = vDirectionalShadowCoord[ 2 ].xyz;
		vec2 e0 = abs( c0.xy * 2.0 - 1.0 ), e1 = abs( c1.xy * 2.0 - 1.0 ), e2 = abs( c2.xy * 2.0 - 1.0 );
		float m0 = max( e0.x, e0.y ), m1 = max( e1.x, e1.y ), m2 = max( e2.x, e2.y ), s = 1.0;
		if ( m0 < 0.985 ) {
			s = hevTent( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, hevBiased( c0, directionalLightShadows[ 0 ].shadowBias ) );
			if ( m0 > 0.88 ) s = mix( s, hevTent( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, hevBiased( c1, directionalLightShadows[ 1 ].shadowBias ) ), smoothstep( 0.88, 0.985, m0 ) );
		} else if ( m1 < 0.985 ) {
			s = hevTent( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, hevBiased( c1, directionalLightShadows[ 1 ].shadowBias ) );
			if ( m1 > 0.88 ) s = mix( s, texture( directionalShadowMap[ 2 ], hevBiased( c2, directionalLightShadows[ 2 ].shadowBias ) ), smoothstep( 0.88, 0.985, m1 ) );
		} else if ( m2 < 0.985 ) {
			s = hevTent( directionalShadowMap[ 2 ], directionalLightShadows[ 2 ].shadowMapSize, hevBiased( c2, directionalLightShadows[ 2 ].shadowBias ) );
			s = mix( s, 1.0, smoothstep( 0.85, 0.985, m2 ) );
		}
		return mix( 1.0, s, directionalLightShadows[ 0 ].shadowIntensity );
	}
#endif`;
{
  const s = C.lights_fragment_begin, a = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), b = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
  if (a < 0 || b < a) console.error('lights_fragment_begin szerkezete megváltozott');
  C.lights_fragment_begin = (s.slice(0, a) + /* glsl */ `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	{
		DirectionalLight directionalLight = directionalLights[ 0 ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2 && defined( SHADOWMAP_TYPE_PCF )
			if ( receiveShadow && directLight.visible ) hevSunVis = hevSunShadow();
		#endif
		directLight.color *= hevSunVis;
		if ( hevSunVis > 0.0 && directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
#endif

` + s.slice(b)).replace(/(getPointLightInfo\([^;]*;)([\s\S]*?)(RE_Direct\()/, '$1$2if ( directLight.visible ) $3').replace(/(getSpotLightInfo\([^;]*;)([\s\S]*?)(RE_Direct\()/, '$1$2if ( directLight.visible ) $3');
  // Nappal a pont- és reflektorlámpák intenzitása 0: a ciklus akkor is lefut képpontonként. ?lampskip=0 visszaadja a régi hurkot.
  if (paramNum('lampskip', 1)) {
    const wrap = (src: string, begin: string): string => {
      const i = src.indexOf(begin); if (i < 0) { console.error('lámpaciklus nem található:', begin); return src; }
      let depth = 0, end = -1;
      for (let j = i; j < src.length; j++) {
        if (src.startsWith('#if', j)) depth++;
        else if (src.startsWith('#endif', j) && --depth === 0) { end = j; break; }
      }
      if (end < 0) { console.error('lámpaciklus #endif hiányzik:', begin); return src; }
      return src.slice(0, i) + begin + '\n	if ( hevLit[ 0 ] > 0.02 ) {' + src.slice(i + begin.length, end) + '	}\n' + src.slice(end);
    };
    C.lights_fragment_begin = wrap(wrap(C.lights_fragment_begin, '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'), '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )');
  }
}
// Eső után: a felfelé néző felületek sötétebbek és tükrözőbbek, foltokban. A fülke saját anyagot használ, azt nem érinti.
C.lights_physical_pars_fragment = 'uniform float hevWet[ 1 ];\n' + C.lights_physical_pars_fragment;
C.lights_physical_fragment = /* glsl */ `
#ifdef USE_ALPHATEST
	diffuseColor.rgb *= 1.0 - hevWet[ 0 ] * 0.28; // lomb, fű: csak sötétebb, a tükröződése deresnek látszana
#else
if ( hevWet[ 0 ] > 0.01 ) {
	float hevUp = smoothstep( 0.35, 0.9, dot( normal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) );
	diffuseColor.rgb *= 1.0 - hevWet[ 0 ] * mix( 0.18, 0.4, hevUp ); roughnessFactor = mix( roughnessFactor, max( 0.24, roughnessFactor * 0.52 ), hevWet[ 0 ] * hevUp );
}
#endif
` + C.lights_physical_fragment;
// A pára és az éjszaka uniformja minden beépített anyagban. A Float32Array-t a three hivatkozásként másolja, ezért elég egy helyen írni.
for (const k of Object.keys(ShaderLib)) {
  const u = (ShaderLib as unknown as Record<string, { uniforms: Record<string, unknown> }>)[k].uniforms;
  u.hevAtm = { value: ATM }; u.hevLit = { value: LIT }; u.hevWet = { value: WET };
}
