import * as THREE from 'three'

// Light that every paint shares: soft shadows with a second, wider map far away, and haze that lies low. It is written into three's own pieces of shader before anything is compiled, so all things in the city get it.
/** Half the side of the near shadow map and how deep it looks, and the same for the far one, in metres. */
export const NEAR = { half: 46, near: 1, far: 190 }, FAR = { half: 190, near: 1, far: 620, back: 330 }
/** Things with this layer throw a shadow on the far map. */
export const CASTS = 3
/** Things with this layer are in the picture that water and wet roads mirror. */
export const MIRRORED = 4
export const uLight = {
  /** x: how thick the low haze is for one metre at the ground, seen from the height of the eye (0 where the raymarched mist does it), y: one through its depth. */
  uHaze: { value: new THREE.Vector4() },
  /** 0 dry to 1 raining: what looks up gets darker and shines. */
  uWet: { value: 0 },
  /** Of a room under the open sky: how much of the daylight its paint gives back, and the light of its own lamps. */
  uRoom: { value: new THREE.Vector2(1, 0) },
  /** x: how wide a shadow gets for each metre behind its caster (0: a fixed small blur), y: 1 when there is a far map, z: 1 in the picture of the mirror, where one look must do. */
  uSoft: { value: new THREE.Vector4() },
  /** The near shadow map again, small and without comparing: says how far away the caster is. */
  tHide: { value: null as THREE.Texture | null },
  tFar: { value: null as THREE.Texture | null },
  /** From a place on the near map to the place on the far map. */
  uFar: { value: new THREE.Matrix4() },
}
/** To be called first by every material that has its own onBeforeCompile. */
export const share = (s: { uniforms: Record<string, THREE.IUniform> }) => { Object.assign(s.uniforms, uLight) }
type Any = THREE.Material & { isMeshStandardMaterial?: boolean; isMeshLambertMaterial?: boolean; isMeshBasicMaterial?: boolean; isPointsMaterial?: boolean; isLineBasicMaterial?: boolean; isSpriteMaterial?: boolean }
THREE.Material.prototype.onBeforeCompile = function (this: Any, s) { if (this.isMeshStandardMaterial || this.isMeshLambertMaterial || this.isMeshBasicMaterial || this.isPointsMaterial || this.isLineBasicMaterial || this.isSpriteMaterial) share(s) }

const chunk = THREE.ShaderChunk as Record<string, string>, turn = (name: string, from: string, to: string) => { if (!chunk[name].includes(from)) throw new Error('shader piece ' + name); chunk[name] = chunk[name].replace(from, to) }
// --- haze: thick at the ground and thinner higher up, as 1 / (1 + height / depth)^2: its mean along a line of sight is just the product of both ends, so it costs one division. ---
turn('fog_pars_vertex', 'varying float vFogDepth;', 'varying float vFogDepth, vFogHigh;')
turn('fog_vertex', 'vFogDepth = - mvPosition.z;', 'vFogDepth = - mvPosition.z; vFogHigh = cameraPosition.y + dot( viewMatrix[ 1 ].xyz, mvPosition.xyz );')
turn('fog_pars_fragment', 'varying float vFogDepth;', 'varying float vFogDepth, vFogHigh; uniform vec4 uHaze;')
turn('fog_fragment', '	gl_FragColor.rgb = mix(', `	if ( uHaze.x > 0. ) { float up = 1. + max( vFogHigh, 0. ) * uHaze.y; fogFactor = 1. - ( 1. - fogFactor ) * up / ( up + uHaze.x * vFogDepth ); }
	gl_FragColor.rgb = mix(`)
// --- shadows of high quality. three calls that kind "basic": the other levels keep three's own small blur and never see this code. ---
const DISC = Array.from({ length: 12 }, (_, i) => { const r = Math.sqrt((i + .5) / 12), a = i * 2.39996323; return `vec2(${(Math.cos(a) * r).toFixed(4)},${(Math.sin(a) * r).toFixed(4)})` }).join(',')
/** The sun is a disc: right behind an edge a shadow is sharp, and the farther its caster, the wider it blurs. First some looks at how far the casters are, then as wide a mean as that asks for. Beyond the near map there is the far one. */
const SOFT = `
		uniform vec4 uSoft; uniform sampler2D tHide; uniform highp sampler2DShadow tFar; uniform mat4 uFar;
		const vec2 DISC[ 12 ] = vec2[ 12 ]( ${DISC} );
		float farShade( vec3 p, mat2 spin ) {
			vec3 f = ( uFar * vec4( p, 1. ) ).xyz; vec2 o = abs( f.xy - .5 ); float edge = max( o.x, o.y ); if ( uSoft.y < .5 || edge > .5 || f.z > 1. ) return 1.;
			float s = 0.; for ( int i = 0; i < 4; i ++ ) s += textureLod( tFar, vec3( f.xy + spin * DISC[ i * 3 + 1 ] * .0011, f.z ), 0. );
			return mix( s * .25, 1., smoothstep( .44, .5, edge ) );
		}
		float nearShade( sampler2DShadow map, float texel, vec3 p, float bias, mat2 spin, vec2 lean ) {
			float n = 0., sum = 0., s = 0., wide = 1.4 * texel; for ( int i = 0; i < 6; i ++ ) { vec2 q = spin * DISC[ i * 2 + 1 ] * .0165; float d = p.z + dot( lean, q ) - textureLod( tHide, p.xy + q, 0. ).r - .0022; if ( d > 0. ) { n += 1.; sum += d; } }
			p.z += bias; if ( n < .5 ) { for ( int i = 0; i < 4; i ++ ) { vec2 q = DISC[ i * 3 ] * wide; s += textureLod( map, vec3( p.xy + q, p.z + dot( lean, q ) ), 0. ); } return s * .25; }
			wide = clamp( sum / n * uSoft.x, wide, .0165 ); if ( wide < 5. * texel ) spin = mat2( 1. ); // narrow ones are smooth without grain
			if ( wide < 2.6 * texel ) { for ( int i = 0; i < 6; i ++ ) { vec2 q = DISC[ i * 2 ] * wide; s += textureLod( map, vec3( p.xy + q, p.z + dot( lean, q ) ), 0. ); } return s / 6.; }
			for ( int i = 0; i < 12; i ++ ) { vec2 q = spin * DISC[ i ] * wide; s += textureLod( map, vec3( p.xy + q, p.z + dot( lean, q ) ), 0. ); } return s / 12.;
		}
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			vec3 p = shadowCoord.xyz, ax = dFdx( p ), ay = dFdy( p ); float det = ax.x * ay.y - ax.y * ay.x; vec2 lean = abs( det ) > 1e-12 ? clamp( vec2( ay.y * ax.z - ax.y * ay.z, ax.x * ay.z - ay.x * ax.z ) / det, -6., 6. ) : vec2( 0. ); // how the surface itself leans in the map: it must not shade itself
			vec2 o = abs( p.xy - .5 ); float edge = max( o.x, o.y ), k = smoothstep( .43, .49, edge ), a = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ) * PI2, c = cos( a ), z = sin( a ), lit = 1.; mat2 spin = mat2( c, z, - z, c ); if ( p.z > 1. || gFacing <= 0. ) return 1.; if ( uSoft.z > .5 ) return k < 1. ? textureLod( shadowMap, vec3( p.xy, p.z + shadowBias ), 0. ) : 1.;
			if ( k < 1. ) lit = nearShade( shadowMap, 1. / shadowMapSize.x, p, shadowBias * .3, spin, lean ); if ( k > 0. ) lit = mix( lit, farShade( p + vec3( 0., 0., shadowBias ), spin ), k ); return mix( 1., lit, shadowIntensity );
		}`
{ // three is pinned to one version: should its text ever change, this stops at once instead of drawing nonsense
  const at = chunk.shadowmap_pars_fragment.replace(/#if defined\( SHADOWMAP_TYPE_PCF \)(?=\s*uniform sampler2DShadow directionalShadowMap)/, '#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC )'), i = at.lastIndexOf('float getShadow('); let j = at.indexOf('{', i), deep = 0; do { if (at[j] === '{') deep++; else if (at[j] === '}') deep-- } while (deep && ++j < at.length)
  if (i < 0 || at === chunk.shadowmap_pars_fragment || !/SHADOWMAP_TYPE_VSM/.test(at.slice(0, i))) throw new Error('shader piece shadows'); chunk.shadowmap_pars_fragment = at.slice(0, i) + SOFT + at.slice(j + 1)
  // What looks away from the sun is dark anyway: no look into the shadow map is spent on it. On every level.
  const was = chunk.shadowmap_pars_fragment; chunk.shadowmap_pars_fragment = '\nfloat gFacing = 1.;\n' + was.replaceAll('bool frustumTest = inFrustum && shadowCoord.z <= 1.0;', 'bool frustumTest = inFrustum && shadowCoord.z <= 1.0 && gFacing > 0.0;'); if (chunk.shadowmap_pars_fragment.length < was.length + 40) throw new Error('shader piece facing')
  // Against stripes on walls a shadow is looked up eleven centimetres off the surface, so in the low sun it began a step beside the feet. The flat ground throws none on itself and needs hardly any of that.
  turn('shadowmap_vertex', 'shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias', 'shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias * ( abs( worldPosition.y ) < .04 && shadowWorldNormal.y > .995 ? .08 : 1. )')
  turn('lights_fragment_begin', 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]', 'gFacing = dot( geometryNormal, directLight.direction ); directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]')
}
/** What the effects need to know of the scene. sun: the light of Sky.tsx; dir and glow: where it stands and what colour it has, as strong as it shines now. */
export const stage = { city: null as THREE.Object3D | null, /** Matrices and numbers of the trees near the viewer, for the far shadows. */ trees: null as (() => { m: Float32Array; n: number; x: number; z: number }[]) | null, /** The effects of the whole picture, for whoever measures. */ composer: null as object | null, sun: null as THREE.DirectionalLight | null, /** Counts frames. The near shadows are drawn anew in the even ones, the mirror and the far shadows in the odd ones, so that no frame has to do it all. */ frame: 0, /** The near shadows are drawn anew in this frame. */ fresh: true, dir: new THREE.Vector3(0, 1, 0), glow: new THREE.Color(), sky: new THREE.Color(), grey: 0, /** What the events nearby give off (specks.ts). */ airs: null as (() => { k: number; n: number; x: number; y: number; z: number; r: number }[]) | null, /** Heads of the street lamps, in metres of the map. */ lamps: [] as [number, number, number][] }
