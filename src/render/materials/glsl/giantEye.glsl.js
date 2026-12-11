// The giant's eye opening (WO14, from the giant study's aperture()), kept as plain strings so a later port can
// rebuild it as a Godot shader. Each entry: [three.js chunk it is inserted at, the code that replaces that chunk].
//
// Each eye is cut by an opening that belongs to the face, not to the eyeball: an upper edge and a lower edge,
// measured in eye radii in front of the eye (uAp takes a world point into the eye's own unscaled space).
// Outside it nothing is drawn, so the blurred face shows through. The upper edge droops (heavy lids), slants
// (anger, uK), squeezes; the lower edge arches up in a smile (uArch). Near the edges the eye darkens, as if
// shadowed by lids. The same patch goes on the sclera, iris, pupil and cornea.

export const EYE_VERTEX = [
  ['#include <common>', `#include <common>
varying vec3 vWP;`],
  ['#include <project_vertex>', `#include <project_vertex>
vWP=(modelMatrix*vec4(transformed,1.)).xyz;`],
];

export const EYE_FRAGMENT = [
  ['#include <common>', `#include <common>
uniform mat4 uAp;uniform float uTop;uniform float uBot;uniform float uK;uniform float uArch;uniform float uDroop;varying vec3 vWP;
float apY(out float yU,out float yL){vec3 q=(uAp*vec4(vWP,1.)).xyz;float x=q.x;
yU=uTop*(1.-.62*x*x)-.1*x*x+uK*x-uDroop*x*x*.2;
yL=uBot*(1.-.55*x*x)+.08*x*x+uArch*(1.-x*x);
return q.y;}`],
  ['#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
float yU,yL;float py=apY(yU,yL);float apM=smoothstep(yU+.05,yU-.04,py)*smoothstep(yL-.05,yL+.04,py);if(apM<.02)discard;`],
  ['#include <tonemapping_fragment>', `gl_FragColor.rgb*=apM*(1.-.62*smoothstep(yU-.42,yU,py))*(1.-.3*smoothstep(yL+.25,yL,py));
#include <tonemapping_fragment>`],
];
