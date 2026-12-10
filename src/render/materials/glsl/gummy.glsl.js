// The gummy skin's GLSL (creature lab, gummy()), kept as plain strings so a later port can rebuild it as a
// Godot shader. Each entry: [three.js chunk it is inserted at, the code that replaces that chunk]. The chunk's
// own include is kept where the lab kept it. Organic flesh: lumpy and never symmetrical, mottled colour, a
// paler belly, darker toward the silhouette, a dark nucleus seen through the body, warm light bleeding into the
// shadow side, a broken-up wet sheen.

export const NOISE = `float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
`;

export const GUMMY_VERTEX = [
  ['#include <common>', `#include <common>
uniform float uTime;uniform float uPhase;uniform float uAmp;uniform float uBr;varying vec3 vObj;
${NOISE}float lump(vec3 p){return ((vn(p*1.5+uPhase)*.7+vn(p*3.3-uPhase+vec3(0.,uTime*.22,0.))*.3)-.5)*2.0*uAmp+(vn(p*6.0+uPhase*2.0)-.5)*uAmp*.2+(sin(p.y*2.1+uTime*1.3+uPhase)*.6+sin(atan(p.z,p.x)*3.0+uTime*.9+uPhase*1.7)*.4)*uBr;}
vec3 disp(vec3 p,vec3 n){return p+n*lump(p);}`],
  ['#include <beginnormal_vertex>', `vec3 nn=normalize(normal);vec3 ax=abs(nn.y)>.92?vec3(1.,0.,0.):vec3(0.,1.,0.);vec3 tg=normalize(cross(nn,ax));vec3 bt=cross(nn,tg);
vec3 d0=disp(position,nn);vec3 d1=disp(position+tg*.04,nn);vec3 d2=disp(position+bt*.04,nn);
vec3 pn=normalize(cross(d1-d0,d2-d0));if(dot(pn,nn)<0.)pn=-pn;
vec3 objectNormal=pn;`],
  ['#include <begin_vertex>', 'vec3 transformed=d0;vObj=position;'],
];

export const GUMMY_FRAGMENT = [
  ['#include <common>', `#include <common>
uniform vec3 uRimCol;uniform vec3 uDeep;uniform vec3 uNuc;uniform vec3 uCamObj;uniform vec3 uKeyV;uniform float uNucR;uniform float uGlass;uniform float uWet;uniform float uBump;uniform float uFleck;uniform float uDetail;uniform float uPearl;uniform float uPhase;uniform float uH;varying vec3 vObj;
${NOISE}`],
  ['#include <color_fragment>', `#include <color_fragment>
float mot=vn(vObj*2.3+uPhase*3.0);float gran=vn(vObj*42.0);float hgt=clamp(vObj.y/uH,0.,1.);
diffuseColor.rgb*=mix(1.22,.84,hgt);
diffuseColor.rgb=mix(diffuseColor.rgb,uDeep,clamp((mot-.45)*.55,0.,.35));
diffuseColor.rgb*=1.0-(.1+.12*uDetail)*smoothstep(.55,.8,gran);
vec3 cp=vObj*uFleck;vec3 ci=floor(cp);float hr=h31(ci);vec3 cq=vec3(h31(ci+3.1),h31(ci+7.7),h31(ci+5.3))*.6+.2;
float fl=smoothstep(.17,.09,length(fract(cp)-cq))*step(.55,hr);float flL=step(.82,hr);
diffuseColor.rgb=mix(diffuseColor.rgb,flL>.5?vec3(.93,.9,.82):diffuseColor.rgb*.38,fl*.8);`],
  ['#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor=clamp(roughnessFactor+(mot-.5)*.3+gran*.1-(uWet-.3)*.6,.1,1.);roughnessFactor=mix(roughnessFactor,.14,fl*flL);`],
  ['#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float pfd=clamp(1.3-length(fwidth(vObj))*45.,0.,1.);
vec3 pq=vObj*60.;vec3 bn=vec3(vn(pq),vn(pq+19.7),vn(pq-11.3))-.5;pq=vObj*170.;vec3 bn2=vec3(vn(pq),vn(pq+7.1),vn(pq-3.3))-.5;
normal=normalize(normal+(bn+bn2*.7)*uBump*pfd);`],
  ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
vec3 Vv=normalize(vViewPosition);float ndv=clamp(abs(dot(Vv,normal)),0.,1.);float fr=pow(1.-ndv,1.8);
vec3 rd=normalize(vObj-uCamObj);vec3 oc=uNuc-vObj;float tn=dot(oc,rd);float dn=length(oc-rd*tn);
float nuc=uNucR>0.?smoothstep(uNucR,uNucR*.3,dn)*step(0.,tn)*smoothstep(.15,.6,ndv):0.;
diffuseColor.rgb=mix(diffuseColor.rgb,uRimCol,fr*.6);
diffuseColor.rgb*=1.-nuc*.55;
float sss=smoothstep(.4,-.7,dot(normal,uKeyV));
totalEmissiveRadiance*=mix(1.15,.75,hgt)*(.7+.6*mot)*(1.-nuc*.6)*(1.-fr*.5);
totalEmissiveRadiance+=uDeep*sss*.32*(1.-nuc*.5);
if(uGlass>=0.){diffuseColor.a=clamp(uGlass+fr*1.25,0.,1.);}
totalEmissiveRadiance+=uPearl*fr*(.5+.5*cos(6.2831*(fr*1.4+vec3(0.0,.33,.67))))*.55;`],
];
