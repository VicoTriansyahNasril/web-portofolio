/**
 * GLSL for the 3D bodies. The planet shader is a direct port of the 2D per-pixel shading in
 * engine/realPlanets.ts (`shade`), on the same 0..1 colour scale without colour-space conversion, so a
 * planet looks the same in both renderers.
 */

const VIEW_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormal;
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const planetShader = {
  vertexShader: VIEW_VERT,
  fragmentShader: /* glsl */ `
uniform sampler2D uDay;
uniform sampler2D uNight;
uniform sampler2D uClouds;
uniform bool uHasNight;
uniform bool uHasClouds;
uniform bool uHasAtmo;
uniform bool uGiant;
uniform vec4 uAtmo;
uniform vec3 uLight;
uniform float uCloudShift;
varying vec2 vUv;
varying vec3 vNormal;
void main() {
  vec3 n = normalize(vNormal);
  float lam = dot(n, uLight);
  float nz = max(n.z, 0.0);
  float dif = smoothstep(-0.07, 0.14, lam) * (0.3 + 0.7 * max(0.0, lam));
  float limb = uGiant ? 0.55 + 0.45 * sqrt(nz) : 0.82 + 0.18 * nz;
  float lit = dif * limb + 0.028;
  vec3 c = texture2D(uDay, vUv).rgb;
  float cover = 0.0;
  if (uHasClouds) {
    cover = texture2D(uClouds, vec2(vUv.x - uCloudShift, vUv.y)).r;
    c += (vec3(245.0, 247.0, 250.0) / 255.0 - c) * cover * 0.92;
  }
  if (uHasAtmo) lit += pow(1.0 - nz, 3.0) * uAtmo.w * 0.5 * smoothstep(-0.15, 0.3, lam);
  c *= lit;
  if (uHasNight) {
    float dark = 1.0 - smoothstep(-0.06, 0.1, lam);
    if (dark > 0.0) {
      vec3 nl = texture2D(uNight, vUv).rgb;
      c += nl * vec3(1.0, 0.85, 0.55) * dark * (1.0 - cover * 0.75) * 1.25;
    }
  }
  if (uHasAtmo) {
    float rim = pow(1.0 - nz, 2.2) * uAtmo.w * smoothstep(-0.25, 0.35, lam);
    c += uAtmo.rgb * rim;
  }
  gl_FragColor = vec4(c, 1.0);
}`,
};

/** Saturn's ring: radial colour strip, darkened where the planet blocks the sun */
export const ringShader = {
  vertexShader: /* glsl */ `
varying vec3 vWorld;
varying float vRho;
void main() {
  vRho = length(position.xy); // ring geometry is in planet radii
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`,
  fragmentShader: /* glsl */ `
uniform sampler2D uStrip;
uniform vec3 uLight;
uniform float uRadiusPx;
uniform float uIn;
uniform float uOut;
varying vec3 vWorld;
varying float vRho;
void main() {
  if (vRho < uIn || vRho > uOut) discard;
  vec4 s = texture2D(uStrip, vec2((vRho - uIn) / (uOut - uIn), 0.5));
  float a = s.a;
  vec3 p = vWorld; // the planet sits at the world origin
  float b = dot(p, uLight);
  float c = dot(p, p) - uRadiusPx * uRadiusPx;
  if (b < 0.0 && b * b > c) a *= 0.25;
  gl_FragColor = vec4(s.rgb, a);
}`,
};

/** soft atmosphere haze just outside the limb (screen aligned) */
export const haloShader = {
  vertexShader: /* glsl */ `
varying vec2 vP;
void main() {
  vP = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
  fragmentShader: /* glsl */ `
uniform vec4 uAtmo;
uniform float uR; // planet radius as a fraction of the quad's half size (the haze fades out at 1)
varying vec2 vP;
void main() {
  float d = length(vP);
  if (d > 1.0) discard;
  float k = clamp((d - uR * 0.97) / (1.0 - uR * 0.97), 0.0, 1.0);
  gl_FragColor = vec4(uAtmo.rgb, 0.55 * uAtmo.w * (1.0 - k));
}`,
};

/** the little moons of Jupiter and Saturn: grey, lit from the sun */
export const moonShader = {
  vertexShader: VIEW_VERT,
  fragmentShader: /* glsl */ `
uniform vec3 uLight;
varying vec3 vNormal;
void main() {
  float lam = dot(normalize(vNormal), uLight);
  vec3 lo = vec3(42.0, 39.0, 34.0) / 255.0;
  vec3 mid = vec3(141.0, 134.0, 124.0) / 255.0;
  vec3 hi = vec3(232.0, 225.0, 214.0) / 255.0;
  float k = clamp(lam * 0.5 + 0.5, 0.0, 1.0);
  vec3 c = k < 0.5 ? mix(lo, mid, k * 2.0) : mix(mid, hi, (k - 0.5) * 2.0);
  gl_FragColor = vec4(c, 1.0);
}`,
};
