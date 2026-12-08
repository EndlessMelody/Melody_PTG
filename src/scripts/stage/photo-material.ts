// The one material every photo plane uses. At rest it is exactly MeshBasicMaterial with the
// photo as its map: unlit, sRGB in and out, no tone mapping (IMMERSIVE-DIRECTION.md §4, ΔE < 1).
// Two effects are added, each with an identity value:
//   - focus rack: a mip bias (0 = sharp), as in the brief's `focus` shader, not a post blur;
//   - iris mask: the photo seen through a 9-blade aperture in screen space (off = no mask);
//   - sensor (Ch 05): photons on a Bayer mosaic resolving to the photo (off = the photo as is);
//   - darkroom (Ch 07): a print developing in the tray under the safelight (off = as is).
import { MeshBasicMaterial, Vector2, Vector4 } from 'three';
import { BLADES } from './iris';

export function photoMaterial() {
  const uniforms = {
    uBias: { value: 0 },
    /** Mask centre (CSS px), radius (CSS px), on (1) / off (0). */
    uMask: { value: new Vector4(0, 0, 0, 0) },
    /** Blade rotation and roundness (0 = polygon, 1 = circle), as in iris.ts. */
    uIris: { value: new Vector2(0, 1) },
    /** Device pixel ratio and canvas height in device pixels (gl_FragCoord → CSS px). */
    uView: { value: new Vector2(1, 1) },
    /** Ch 05: resolve (0 dark sensor → 1 photo), on (1) / off (0), photosites per UV unit. */
    uSensor: { value: new Vector4(1, 0, 1, 1) },
    /** Ch 05: mip level that averages one photosite, and how much of its shape shows (0–1). */
    uSite: { value: new Vector2(0, 0) },
    /** Ch 07: develop (0 paper → 1 print), safelight (1 red → 0 daylight), on (1) / off (0). */
    uDevelop: { value: new Vector4(1, 0, 0, 0) },
    /** A band of the view (CSS px: top, bottom) the plane may draw in; on (1) / off (0). */
    uClip: { value: new Vector4(0, 0, 0, 0) },
  };
  const material = new MeshBasicMaterial({ toneMapped: false, transparent: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        /* glsl */ `uniform float uBias;
        uniform vec4 uMask;
        uniform vec2 uIris;
        uniform vec2 uView;
        uniform vec4 uSensor;
        uniform vec2 uSite;
        uniform vec4 uDevelop;
        uniform vec4 uClip;
        #ifdef USE_MAP
        // A print in the developer: the paper darkens where the photo is darkest first, under a
        // red safelight, the bath still moving over it; then lifted into daylight. Pure function
        // of develop / safelight, so scrolling back runs it backwards.
        vec3 developColour( vec3 photo ) {
          float dev = uDevelop.x;
          float lum = dot( photo, vec3( 0.2126, 0.7152, 0.0722 ) );
          vec3 paper = vec3( 0.93, 0.91, 0.87 );
          float start = lum * 0.55;
          float t = smoothstep( start, start + 0.45, dev );
          vec3 colour = mix( paper, photo, t );
          vec3 safe = vec3( 0.78, 0.27, 0.21 );
          return colour * mix( vec3( 1.0 ), safe, uDevelop.y );
        }
        float sensorHash( vec2 c ) {
          return fract( sin( dot( c, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
        }
        // Light as the sensor records it: each photosite catches photons (brighter parts of the
        // scene fill first), keeps only its colour filter's channel (RGGB), then the mosaic is
        // pieced together into the photograph. Pure function of 'resolve': reversible by scroll.
        vec3 sensorColour( vec3 photo ) {
          float r = uSensor.x;
          vec2 cells = uSensor.zw;
          vec2 g = vMapUv * cells;
          vec2 c = floor( g );
          vec2 f = fract( g );
          vec3 site = textureLod( map, ( c + 0.5 ) / cells, uSite.x ).rgb;
          float lum = dot( site, vec3( 0.2126, 0.7152, 0.0722 ) );
          float h = sensorHash( c );
          float e = smoothstep( 0.0, 0.45, r ) * ( 0.35 + 1.2 * sqrt( lum ) );
          float caught = smoothstep( h, h + 0.12, e );
          float spark = smoothstep( h, h + 0.03, e ) - smoothstep( h + 0.03, h + 0.22, e );
          vec2 m = mod( c, 2.0 );
          float k = m.x + m.y;
          vec3 cfa = k < 0.5 ? vec3( 1.0, 0.0, 0.0 ) : k > 1.5 ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 1.0, 0.0 );
          // A microlens over each site: a soft rounded square with a dark gap.
          float d = length( max( abs( f - 0.5 ) - 0.27, 0.0 ) );
          float lens = mix( 1.0, 1.0 - smoothstep( 0.14, 0.23, d ), uSite.y );
          vec3 raw = ( site * cfa * 1.8 * caught + vec3( 0.55 * spark ) + 0.012 ) * lens;
          vec3 colour = mix( raw, site, smoothstep( 0.62, 0.86, r ) );
          return mix( colour, photo, smoothstep( 0.8, 1.0, r ) );
        }
        #endif
        void main() {`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `#ifdef USE_MAP
          vec2 uvMap = vMapUv;
          if ( uDevelop.z > 0.5 ) {
            // The bath over the print: a slow ripple that settles as the image comes up.
            float still = 1.0 - smoothstep( 0.55, 1.0, uDevelop.x );
            uvMap += 0.004 * still * vec2( sin( vMapUv.y * 38.0 + uDevelop.x * 22.0 ), sin( vMapUv.x * 31.0 - uDevelop.x * 17.0 ) );
          }
          diffuseColor *= texture2D( map, uvMap, uBias );
          if ( uDevelop.z > 0.5 ) diffuseColor.rgb = developColour( diffuseColor.rgb );
          if ( uSensor.y > 0.5 ) diffuseColor.rgb = sensorColour( diffuseColor.rgb );
        #endif`,
      )
      .replace(
        '#include <alphamap_fragment>',
        /* glsl */ `#include <alphamap_fragment>
        if ( uClip.z > 0.5 ) {
          float y = ( uView.y - gl_FragCoord.y ) / uView.x;
          if ( y < uClip.x || y > uClip.y ) discard;
        }
        if ( uMask.w > 0.5 ) {
          vec2 p = vec2( gl_FragCoord.x, uView.y - gl_FragCoord.y ) / uView.x;
          vec2 rel = ( p - uMask.xy ) / max( uMask.z, 1.0 );
          float r = length( rel );
          float sector = 2.0 * PI / ${BLADES.toFixed(1)};
          float local = mod( atan( rel.y, rel.x ) + uIris.x, sector ) - sector * 0.5;
          float shape = mix( r * cos( local ) / cos( PI / ${BLADES.toFixed(1)} ), r, uIris.y );
          float edge = 1.5 / max( uMask.z, 1.0 );
          diffuseColor.a *= 1.0 - smoothstep( 1.0 - edge, 1.0 + edge, shape );
        }`,
      );
  };
  material.customProgramCacheKey = () => 'melody-photo';
  return { material, uniforms };
}
