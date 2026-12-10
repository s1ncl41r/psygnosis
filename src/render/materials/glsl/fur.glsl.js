// The fur skin's GLSL (creature lab, furMat()), kept as plain strings so a later port can rebuild it as a
// Godot shader. Fur is a stack of shells: each shell pushes the body outward by its fraction of the fur
// length, droops and trails behind (uLag), and discards all but its hair tips. Hair is shorter round the face.
// Each entry: [three.js chunk it is inserted at, the code that replaces that chunk].

export const FUR_VERTEX = [
  ['#include <common>', `#include <common>
uniform float uTime;uniform float uPhase;uniform float uShell;uniform float uLen;uniform float uFaceY;uniform vec3 uLag;varying vec3 vObj;`],
  ['#include <begin_vertex>', `float fa=length(vec2(atan(position.x,position.z)*.75,(position.y-uFaceY)*1.5));float fl=uLen*mix(.22,1.,smoothstep(.2,.8,fa));float s2=uShell*uShell;
vec3 transformed=position+normalize(normal)*fl*uShell+uLag*s2;transformed.y-=fl*.4*s2;transformed.x+=sin(uTime*2.+position.y*3.+uPhase)*.014*s2;vObj=position;`],
];

export const FUR_FRAGMENT = [
  ['#include <common>', `#include <common>
uniform float uShell;uniform float uDens;varying vec3 vObj;
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}`],
  ['#include <color_fragment>', `#include <color_fragment>
vec3 cp=vObj*uDens;float hr=h31(floor(cp));float fd=length(fract(cp)-.5);
if(uShell>0.&&(hr<uShell*.85+.08||fd>.66*(1.-uShell*.7)))discard;
diffuseColor.rgb*=mix(.4,1.25,uShell)*(.85+.3*hr);`],
  ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance*=mix(.35,1.1,uShell);`],
];
