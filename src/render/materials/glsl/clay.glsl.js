// (WO27) The plasticine skin, from the Psygnosis clay lab (three.js r128), as plain GLSL strings so a later port
// can rebuild it as a Godot shader. Each entry is [three.js chunk, what replaces it]; src/render/materials/clay.js
// applies them by name and counts them (a chunk three.js no longer has fails loudly in the Dev build).
//
// Vertex: a displacement along the normal made of hand-made lumps fixed per creature (uLump), a small boil that
// changes only when a new pose is struck (uBoil, re-seeded per pose, times uBoilA and the global uBoilG), and up to
// four dents (uDents: xyz position, w depth; uDentR radius). The normal is rebuilt from the displaced surface.
// Fragment: a bump field with no texture files: soft partial thumb presses (two offset cells; ridges on one side
// only, so they don't read as target circles), finger-smoothing strokes and tool drags, fine parallel score lines
// (uScore), faint colour mottling and a few round lint specks. Roughness varies a little with the mottling.
// Ported as written, except: the lab's smoothstep(a, b, x) with a > b (undefined in GLSL; the game's Metal-backed
// WebGL2 can return garbage for it) is written 1 - smoothstep(b, a, x), which is what the lab's GPU gave.

export const CLAY_NOISE = `float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;

export const CLAY_VERTEX = [
  ['#include <common>', `#include <common>
uniform float uSeed;uniform float uBoil;uniform float uLump;uniform float uBoilA;uniform float uBoilG;uniform float uDentR;uniform vec4 uDents[4];varying vec3 vObj;
${CLAY_NOISE}
float clayD(vec3 p){float d=(vn(p*1.6+uSeed)-.5)*2.*uLump+(vn(p*4.1-uSeed*1.7)-.5)*uLump*.6;
d+=(vn(p*5.3+vec3(uBoil*7.13,uBoil*3.1,uBoil*1.7))-.5)*.026*uBoilA*uBoilG;
for(int i=0;i<4;i++){vec4 q=uDents[i];d-=q.w*(1.-smoothstep(0.,uDentR,length(p-q.xyz)));}
return d;}`],
  ['#include <beginnormal_vertex>', `vec3 nn=normalize(normal);vec3 ax=abs(nn.y)>.92?vec3(1.,0.,0.):vec3(0.,1.,0.);vec3 tg=normalize(cross(nn,ax));vec3 bt=cross(nn,tg);
vec3 d0=position+nn*clayD(position);vec3 d1=position+tg*.03;d1+=nn*clayD(d1);vec3 d2=position+bt*.03;d2+=nn*clayD(d2);
vec3 pn=normalize(cross(d1-d0,d2-d0));if(dot(pn,nn)<0.)pn=-pn;
vec3 objectNormal=pn;`],
  ['#include <begin_vertex>', 'vec3 transformed=d0;vObj=position;'],
];

export const CLAY_FRAGMENT = [
  ['#include <common>', `#include <common>
uniform float uSeed;uniform float uBoil;uniform float uPrintK;uniform float uPrintG;uniform float uScore;uniform float uDrag;uniform float uScale;uniform float uMot;varying vec3 vObj;
${CLAY_NOISE}
float print1(vec3 q,float salt){vec3 ci=floor(q);float hr=h31(ci+salt);if(hr<.62)return 0.;
vec3 c=ci+.5+(vec3(h31(ci+3.7+salt),h31(ci+9.1+salt),h31(ci+5.3+salt))-.5)*.45+(vec3(h31(ci+uBoil),h31(ci+uBoil+1.3),h31(ci+uBoil+2.7))-.5)*.05;
vec3 d=q-c;vec3 ax=normalize(vec3(h31(ci+1.1+salt),h31(ci+2.2+salt),h31(ci+4.4+salt))-.5);float al=dot(d,ax);float r=length(d-ax*al+ax*al*1.45);
float rad=.3+.12*hr;float mask=1.-smoothstep(rad*.35,rad,r);vec3 sd=normalize(vec3(h31(ci+6.6+salt),h31(ci+7.7+salt),h31(ci+8.8+salt))-.5);
float arc=smoothstep(-.15,.45,dot(normalize(d+1e-4),sd));float ph=r*120.+vn(q*3.+salt)*14.+vn(q*9.)*4.;float rf=clamp(1.-fwidth(ph)*.5,0.,1.);
return (sin(ph)*.1*rf*arc-.5)*mask;}
float drag1(vec3 q){vec3 ci=floor(q);float hr=h31(ci+11.);if(hr<.55)return 0.;vec3 d=q-ci-.5;vec3 ax=normalize(vec3(h31(ci+12.),h31(ci+13.),h31(ci+14.))-.5);float al=dot(d,ax);float pr=length(d-ax*al);
return -(1.-smoothstep(0.,.06,pr))*(1.-smoothstep(.25,.45,abs(al)))*.9;}
float clayH(vec3 p){vec3 q=p*uScale*2.2;float h=(print1(q,0.)+print1(q+vec3(.5),7.))*uPrintK*uPrintG;
h+=drag1(p*uScale*1.5+uSeed)*uDrag*uPrintG;
vec3 a1=normalize(vec3(sin(uSeed),.35,cos(uSeed)));float sm=vn(vec3(dot(p,a1)*uScale*16.,dot(p,a1.zxy)*uScale*2.,dot(p,a1.yzx)*uScale*2.)+uSeed);h+=(sm-.5)*.45*uPrintG*uPrintK;
if(uScore>0.){float sc=vn(vec3(p.x*75.,p.y*7.,p.z*75.)+uSeed);h+=(sc-.5)*1.6*uScore*clamp(1.-fwidth(p.x*75.)*.4,0.,1.);}
h+=(vn(p*90.)-.5)*.25;return h;}`],
  ['#include <color_fragment>', `#include <color_fragment>
float CH=clayH(vObj);float mo=vn(vObj*2.4+uSeed*3.);diffuseColor.rgb*=mix(1.,.86+.26*mo,uMot);
vec3 lq=vObj*uScale*55.+uSeed;float lint=step(.968,h31(floor(lq)))*step(length(fract(lq)-.5),.28);diffuseColor.rgb*=1.-lint*.4*uMot;diffuseColor.rgb*=1.+clamp(CH,-1.,0.)*.1;`],
  ['#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor=clamp(roughnessFactor+(mo-.5)*.14,.3,1.);`],
  ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float hh=CH*.0032/max(uScale,.2);
vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
vec2 dh=vec2(dFdx(hh),dFdy(hh));vec3 gr=sign(det)*(dh.x*r1+dh.y*r2);normal=normalize(abs(det)*normal-gr);`],
];

// (WO27) The painted stone wall round the set (the Trap Door cellar nod): Voronoi stones in purple-grey, each its
// own shade, rounded at the edges, with dark mortar between. It patches a standard material: the stone colour and
// a bump replace the base colour and normal. vObj is the object-space position; stones are laid on the cylinder's
// unrolled surface (angle times radius, height), or on a flat wall's x and y (uFlat, the pitch's long sides).
export const STONE_VERTEX = [
  ['#include <common>', `#include <common>
varying vec3 vObj;`],
  ['#include <begin_vertex>', 'vec3 transformed=vec3(position);vObj=position;'],
];

export const STONE_FRAGMENT = [
  ['#include <common>', `#include <common>
uniform vec3 uStone;uniform vec3 uMortar;uniform float uSize;uniform float uVary;uniform float uMortarW;uniform float uRadius;uniform float uFlat;varying vec3 vObj;
${CLAY_NOISE}
vec2 h22(vec2 p){return vec2(h31(vec3(p,1.7)),h31(vec3(p,9.2)));}
vec3 stone(vec2 p){vec2 i=floor(p),f=fract(p);float d1=8.,d2=8.;vec2 id=vec2(0.);
for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(float(x),float(y));vec2 o=g+.15+.7*h22(i+g)-f;float d=dot(o,o);
if(d<d1){d2=d1;d1=d;id=i+g;}else if(d<d2)d2=d;}
return vec3(sqrt(d2)-sqrt(d1),id);}
vec2 stoneUV(){return uFlat>.5?vec2(vObj.x,vObj.y)/uSize:vec2(atan(vObj.x,vObj.z)*uRadius,vObj.y)/uSize;}`],
  ['#include <color_fragment>', `#include <color_fragment>
vec3 SV=stone(stoneUV()*vec2(.75,1.));float edge=smoothstep(0.,uMortarW,SV.x);
float shade=1.+(h31(vec3(SV.yz,3.1))-.5)*uVary+(vn(vec3(stoneUV()*6.,0.))-.5)*.18;
diffuseColor.rgb=mix(uMortar,uStone*shade,edge);`],
  ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float sh=smoothstep(0.,uMortarW*2.5,SV.x)*.05+vn(vec3(stoneUV()*9.,1.))*.01;
vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
vec2 dh=vec2(dFdx(sh),dFdy(sh));vec3 gr=sign(det)*(dh.x*r1+dh.y*r2);normal=normalize(abs(det)*normal-gr);`],
];
