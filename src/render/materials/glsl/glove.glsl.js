// The giant's glove (WO14, from the giant study's gloveFS), kept as plain strings so a later port can rebuild it
// as a Godot shader. A whole ShaderMaterial, not a patch.
//
// The hand is one continuous surface: a signed distance field (palm, wrist, forearm, upper arm and five tapered
// fingers, blended with a smooth union so there are no joins), traced per pixel inside a box that follows the
// hand. All in the hand's own space. Velvet shading: near-black, with a soft sheen where the surface turns away
// from the eye. The arm fades into the dark. It writes its own depth, so the court and creatures sort with it.
// (The study ran on three.js r128: gl_FragDepthEXT and linearToOutputTexel are now gl_FragDepth and the
// tone-mapping and colour-space chunks.)

export const GLOVE_VERTEX = `uniform vec3 uBoxC;uniform vec3 uBoxS;varying vec3 vL;
void main(){vL=position*uBoxS+uBoxC;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;

export const GLOVE_FRAGMENT = `uniform mat4 uM;uniform mat4 uPV;uniform vec3 uE;uniform vec3 uS;uniform float uMaxT;uniform vec3 uCam;
uniform vec3 uJ[20];uniform float uR[5];uniform float uSheen;uniform vec3 uCol;uniform vec3 uLight;varying vec3 vL;
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float sdCap(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-mix(ra,rb,h);}
float sdRB(vec3 p,vec3 b,float r){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float map(vec3 p){
  float d=sdRB(p-vec3(0.,0.,.08),vec3(.33,.02,.3),.24);
  // the arm runs back to his body: wrist to elbow, elbow to shoulder
  d=smin(d,sdCap(p,vec3(0.,0.,-.25),uE,.44,.78),.2);
  d=smin(d,sdCap(p,uE,uS,.78,1.),.3);
  // fingers join each other with a hard min (so they stay apart), then melt into the palm with a smooth one
  float fd=1e5;
  for(int f=0;f<5;f++){float r=uR[f];
    for(int k=0;k<3;k++){float t0=float(k)/3.,t1=float(k+1)/3.;fd=min(fd,sdCap(p,uJ[f*4+k],uJ[f*4+k+1],r*(1.-.24*t0),r*(1.-.24*t1)));}}
  return smin(d,fd,.12);}
vec3 nrm(vec3 p){vec2 e=vec2(.0015,-.0015);return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));}
void main(){
  vec3 rd=normalize(vL-uCam);float t0=length(vL-uCam),t=t0;bool hit=false;
  for(int i=0;i<160;i++){float d=map(uCam+rd*t);if(d<.0015){hit=true;break;}t+=d;if(t>t0+uMaxT)break;}
  if(!hit)discard;
  vec3 p=uCam+rd*t,n=nrm(p);
  float ndv=clamp(dot(n,-rd),0.,1.),fr=pow(1.-ndv,2.4);
  float fuzz=.8+.4*fract(sin(dot(floor(p*260.),vec3(12.9898,78.233,37.719)))*43758.5453);
  vec3 col=uCol*(.35+.8*max(dot(n,uLight),0.))+vec3(.2,.185,.25)*fr*uSheen*fuzz;
  col*=1.-smoothstep(.6,4.2,length(p-vec3(0.,0.,-.25)));
  vec4 cp=uPV*uM*vec4(p,1.);gl_FragDepth=(cp.z/cp.w)*.5+.5;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
