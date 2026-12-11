// The glass loot shell's GLSL (WO16), kept as plain strings so a later port can rebuild it as a Godot shader.
// A fresnel fake, no real transmission: nearly clear in the middle, a strong rim where the surface turns away,
// and one sharp highlight from a fixed light in view space. The glowing core is a separate small sphere inside.

export const GLASS_VERTEX = `varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

export const GLASS_FRAGMENT = `uniform vec3 uColor;
uniform vec3 uLight;
uniform float uBase;
uniform float uRim;
uniform float uRimPower;
uniform float uSpec;
uniform float uSpecPower;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float rim = pow(1.0 - max(dot(n, v), 0.0), uRimPower) * uRim;
  vec3 h = normalize(uLight + v);
  float spec = pow(max(dot(n, h), 0.0), uSpecPower) * uSpec;
  float a = clamp(uBase + rim + spec, 0.0, 1.0);
  gl_FragColor = vec4(uColor * (uBase + rim) + vec3(spec), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
