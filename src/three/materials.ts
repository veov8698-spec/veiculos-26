import * as THREE from 'three'
import { brushedTex, fabricTex, filmWrinkleTex, floorMatTex, glassScratchTex, imgTex, lampOpticsTex, leatherTex, meshTex, microTex, noiseTex, perforatedTex, scuffTex, suedeTex, treadPlateTex } from './tex'
import carbonC from './assets/carbon_c.jpg'
import carbonN from './assets/carbon_n.jpg'
import carbonR from './assets/carbon_r.jpg'
import rubberN from './assets/rubber_n.jpg'
import rubberR from './assets/rubber_r.jpg'

export interface LiveryTextures {
  side: THREE.Texture
  sideL: THREE.Texture
  top: THREE.Texture
  front: THREE.Texture
  chromeSide?: THREE.Texture
  chromeSideL?: THREE.Texture
  chromeTop?: THREE.Texture
  hasChrome?: boolean
  box: THREE.Vector4 // xmin, length, height, half-width range
}

const std = (p: THREE.MeshStandardMaterialParameters, name: string) => {
  const m = new THREE.MeshStandardMaterial(p)
  m.name = name
  return m
}
const phys = (p: THREE.MeshPhysicalMaterialParameters, name: string) => {
  const m = new THREE.MeshPhysicalMaterial(p)
  m.name = name
  return m
}

/** Real woven carbon (ambientCG Fabric004, CC0): colour + tangent normal + roughness */
const carbonSet = (rep: number) => ({
  map: imgTex(carbonC, { srgb: true, repeat: [rep, rep], aniso: 16 }),
  normalMap: imgTex(carbonN, { repeat: [rep, rep], aniso: 16 }),
  roughnessMap: imgTex(carbonR, { repeat: [rep, rep], aniso: 8 }),
})
/** Fine-grain moulded polymer / rubber (ambientCG Rubber004, CC0) */
const polymerSet = (rep: number) => ({
  normalMap: imgTex(rubberN, { repeat: [rep, rep], aniso: 8 }),
  roughnessMap: imgTex(rubberR, { repeat: [rep, rep], aniso: 8 }),
})

export interface PaintOpts {
  /** wheel-centre x (front, rear), tyre radius, arch radius — used for arch mud spray */
  wheels?: { fx: number; rx: number; R: number; Ra: number }
  /** bonnet panel outline in car space: rear edge x0, front edge x1, half-width z — drawn as a flush panel gap */
  hood?: { x0: number; x1: number; z: number }
  /** 0..1 amount of paint wear (scratches on the underside / rear, stone chips, sun-fade, abrasion) */
  wear?: number
  /** per-car seed for subtle stamped sheet-metal micro-dents & reflection distortion */
  dentSeed?: number
}

const dummyBlackTex = (() => {
  const data = new Uint8Array([0, 0, 0, 255])
  const t = new THREE.DataTexture(data, 1, 1)
  t.needsUpdate = true
  return t
})()

export function makePaint(l: LiveryTextures, baseColor = 0xffffff, flake = 0.0, po: PaintOpts = {}) {
  const wh = po.wheels ?? { fx: 1.25, rx: -1.25, R: 0.33, Ra: 0.4 }
  const uniforms = {
    uSide: { value: l.side },
    uSideL: { value: l.sideL },
    uTop: { value: l.top },
    uFront: { value: l.front },
    uChromeSide: { value: l.chromeSide ?? dummyBlackTex },
    uChromeSideL: { value: l.chromeSideL ?? dummyBlackTex },
    uChromeTop: { value: l.chromeTop ?? dummyBlackTex },
    uHasChrome: { value: l.hasChrome ? 1.0 : 0.0 },
    uDentSeed: { value: po.dentSeed ?? 1.7 },
    uBox: { value: l.box },
    uDirt: { value: 0 },
    uWet: { value: 0 },
    uWh: { value: new THREE.Vector4(wh.fx, wh.rx, wh.R, wh.Ra) },
    uFlake: { value: flake },
    uCarInv: { value: new THREE.Matrix4() },
    uHood: { value: new THREE.Vector4(po.hood?.x0 ?? 0, po.hood?.x1 ?? 0, po.hood?.z ?? 0, po.hood ? 1 : 0) },
    uWear: { value: po.wear ?? 0.6 },
  }
  // Multi-layer showroom automotive basecoat + mirror liquid clearcoat (zero chalky plastic haze!)
  const m = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: 0.15,
    roughness: 0.22,
    clearcoat: 1,
    clearcoatRoughness: 0.012,
    ior: 1.56,
    envMapIntensity: 1.62,
    specularIntensity: 1.0,
  })
  m.name = 'MI_AutomotivePaint_Clearcoat'
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 uCarInv;\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmat4 carMat = uCarInv * modelMatrix;\nvWPos = (carMat * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(carMat) * objectNormal);',
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uSide; uniform sampler2D uSideL; uniform sampler2D uTop; uniform sampler2D uFront;
uniform sampler2D uChromeSide; uniform sampler2D uChromeSideL; uniform sampler2D uChromeTop;
uniform float uHasChrome; uniform float uDentSeed; uniform mat4 uCarInv;
uniform vec4 uBox; uniform float uDirt; uniform float uWet; uniform vec4 uWh; uniform float uFlake;
uniform vec4 uHood; uniform float uWear;
varying vec3 vWPos; varying vec3 vWNrm;
float gDirt; float gDrop; float gNz; float gFlake; float gScr; float gMark; float gDust;
float gScratch; float gAbr; float gChip; float gSun; float gHaze; float gGap; float gChrome;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
// one layer of randomly oriented, tapered hairline scratches (one short scratch per cell, never crossing the cell border)
float scr(vec2 p, float scale, float thick, float dens, float fpw){
  vec2 q=p*scale; vec2 id=floor(q); vec2 f=fract(q)-0.5;
  if(h21(id+19.3)>dens) return 0.0;
  float a=h21(id)*3.14159;
  vec2 dir=vec2(cos(a),sin(a));
  vec2 off=(vec2(h21(id+7.7),h21(id+3.1))-0.5)*0.24;
  vec2 d=f-off;
  float along=dot(d,dir); float across=dot(d,vec2(-dir.y,dir.x));
  float len=0.12+0.1*h21(id+11.1);
  float w=max(thick,fpw)*scale;
  float cover=min(1.0,thick/max(fpw,1e-5));
  float taper=1.0-smoothstep(len*0.35,len,abs(along));
  return (1.0-smoothstep(w*0.3,w,abs(across)))*taper*cover;
}
float h31(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.03; a*=.5;} return s; }
// Subtle realistic stamped sheet-metal rally micro-dents & shallow panel waviness (bends passing specular reflections!)
vec3 bodyDentDelta(vec3 p, vec3 wn, float seed) {
  vec3 acc = vec3(0.0);
  // 8 deterministic subtle sheet-metal rally dimples on doors, fenders & quarter panels
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float s0 = h21(vec2(fi * 3.17 + seed, 1.37));
    float s1 = h21(vec2(fi * 5.73 + seed, 7.91));
    float s2 = h21(vec2(fi * 9.11 + seed, 4.23));
    float side = (mod(fi, 2.0) < 0.5) ? 1.0 : -1.0;
    vec3 c = vec3(
      mix(-1.55, 1.45, s0),
      mix(0.32, 0.88, s1),
      side * mix(0.76, 0.94, s2)
    );
    // Put 2 shallow micro-dings on hood / roof shoulders too
    if (i == 6) c = vec3(mix(0.95, 1.55, s0), 0.82, (s1 - 0.5) * 0.9);
    if (i == 7) c = vec3(mix(-1.45, -0.75, s0), 0.72, side * 0.86);
    float rad = mix(0.085, 0.165, s2);
    vec3 d = p - c;
    // Slightly elongated horizontally along car airflow / door crease
    vec3 dAniso = vec3(d.x * 0.78, d.y * 1.15, d.z);
    float r2 = dot(dAniso, dAniso) / (rad * rad);
    if (r2 < 5.5) {
      float w = exp(-r2);
      float amp = mix(0.038, 0.068, s1);
      acc += (dAniso / (rad * rad)) * (2.0 * amp * w);
    }
  }
  // Ultra-subtle stamped aluminum sheet-metal oil-canning wave (~42cm wavelength) on doors/fenders
  float waveAmp = 0.014 * (1.0 - abs(wn.y) * 0.55);
  vec3 wq = p * 5.2 + vec3(seed * 2.1, seed * 0.7, seed * 1.3);
  vec3 wGrad = vec3(
    vn(wq + vec3(0.25, 0.0, 0.0)) - vn(wq - vec3(0.25, 0.0, 0.0)),
    vn(wq + vec3(0.0, 0.25, 0.0)) - vn(wq - vec3(0.0, 0.25, 0.0)),
    vn(wq + vec3(0.0, 0.0, 0.25)) - vn(wq - vec3(0.0, 0.0, 0.25))
  );
  return acc + wGrad * waveAmp;
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 wn = normalize(vWNrm);
  vec3 an = pow(abs(wn), vec3(10.0)); an /= (an.x+an.y+an.z+1e-5);
  float u = (vWPos.x - uBox.x)/uBox.y;
  vec2 uvSide = vec2(u, vWPos.y/uBox.z);
  vec2 uvTop = vec2(u, 1.0 - (vWPos.z + uBox.w)/(2.0*uBox.w));
  vec3 cs = vWPos.z >= 0.0
    ? texture2D(uSide, uvSide).rgb
    : texture2D(uSideL, uvSide).rgb;
  vec3 ct = texture2D(uTop, uvTop).rgb;
  float uF = wn.x > 0.0 ? 0.5 - vWPos.z/(2.0*uBox.w) : 0.5 + vWPos.z/(2.0*uBox.w);
  vec3 cf = texture2D(uFront, vec2(uF, vWPos.y/uBox.z)).rgb;
  diffuseColor.rgb *= cs*an.z + ct*an.y + cf*an.x;
  float chS = vWPos.z >= 0.0 ? texture2D(uChromeSide, uvSide).r : texture2D(uChromeSideL, uvSide).r;
  float chT = texture2D(uChromeTop, uvTop).r;
  gChrome = clamp((chS * an.z + chT * an.y) * uHasChrome, 0.0, 1.0);
  float fp = length(fwidth(vWPos));
  float nz = fbm(vWPos*vec3(5.0,8.0,5.0));
  gNz = fbm(vWPos*2.3 + 7.0);
  float hh = vWPos.y;
  // road grime climbing from the sills
  gDirt = uDirt * clamp(smoothstep(0.98, 0.12, hh + (nz-0.5)*0.7), 0.0, 1.0);
  // mud spray around / behind each wheel arch
  float archM = 0.0;
  float archAO = 0.0;
  for (int i = 0; i < 2; i++) {
    float wx = i == 0 ? uWh.x : uWh.y;
    vec2 d = vec2(vWPos.x - wx, vWPos.y - uWh.z);
    float dist = length(d);
    archAO = max(archAO, smoothstep(uWh.w + 0.16, uWh.w + 0.01, dist));
    float behind = smoothstep(0.3, -0.6, d.x / uWh.w);
    archM = max(archM, smoothstep(uWh.w + 0.36*(0.35+behind), uWh.w + 0.015, dist + (nz-0.5)*0.28));
  }
  archM *= (1.0 - smoothstep(0.62, 0.95, hh)) * (0.14 + uDirt*0.95);
  // break the spray into patchy splatter instead of a uniform tint
  archM *= 0.25 + 0.75*smoothstep(0.35, 0.72, fbm(vWPos*vec3(16.0,16.0,16.0)+3.0)) * (0.7 + 0.3*vn(vWPos*90.0));
  gDirt = clamp(max(gDirt, archM), 0.0, 1.0);
  float splat = smoothstep(0.76, 0.86, vn(vWPos*46.0)*0.6 + vn(vWPos*140.0)*0.4) * uDirt * smoothstep(1.1,0.2,hh) * (0.5 + 0.5*vn(vWPos*7.0));
  gDirt = clamp(gDirt + splat*0.75, 0.0, 1.0);
  // fine dust on horizontal panels ONLY when car actually has stage dirt (eliminates grey chalk haze on clean cars!)
  gDust = smoothstep(0.55, 0.96, wn.y) * (uDirt * 0.42) * (0.45 + gNz);
  vec3 dustCol = mix(vec3(0.46,0.42,0.35), vec3(0.62,0.57,0.48), nz);
  diffuseColor.rgb = mix(diffuseColor.rgb, dustCol, clamp(gDust,0.0,0.48));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.12,0.085,0.05), vec3(0.27,0.205,0.135), nz), smoothstep(0.0,0.35,gDirt)*0.94);
  // mineral water marks running down side panels
  float stk = vn(vec3(vWPos.x*38.0, vWPos.y*1.8, vWPos.z*38.0));
  gMark = smoothstep(0.72, 0.9, stk) * (1.0 - abs(wn.y)) * (1.0 - gDirt) * (0.18 + 0.35*uDirt);
  diffuseColor.rgb *= 1.0 - 0.025*gMark;

  // ---------- paint wear: subtle realistic stage wear + deep exterior cavity ambient occlusion ----------
  float ffp = length(fwidth(vWPos));
  float yy = vWPos.y;
  float mLow = smoothstep(0.56, 0.08, yy);
  float mRear = smoothstep(-0.25, -0.75, wn.x) * smoothstep(1.05, 0.25, yy);
  float mFront = smoothstep(0.25, 0.75, wn.x) * smoothstep(0.9, 0.3, yy);
  float mPatch = smoothstep(0.55, 0.85, fbm(vWPos*1.7 + 11.0));
  float wd = uWear * (0.35 + 0.65 * clamp(uDirt * 2.2, 0.0, 1.0));
  float dens = (0.03 + 0.48*mLow + 0.35*mRear + 0.10*mFront + 0.22*mPatch*(0.4 + mLow)) * wd;
  vec2 pp = (abs(wn.z) >= abs(wn.y) && abs(wn.z) >= abs(wn.x)) ? vWPos.xy + vec2(sign(vWPos.z)*17.3, 3.0)
          : (abs(wn.y) >= abs(wn.x) ? vWPos.xz + vec2(7.0, 29.0) : vWPos.zy + vec2(41.0, 11.0));
  float sc1 = scr(pp, 1.7, 0.0042, dens*0.42, ffp);
  float sc2 = scr(pp + 3.3, 4.6, 0.0030, dens*0.65, ffp);
  float sc3 = scr(pp + 9.1, 13.0, 0.0020, dens*0.75, ffp) * 0.85;
  gScratch = clamp(max(max(sc1, sc2), sc3), 0.0, 1.0);
  float abN = smoothstep(0.54, 0.80, fbm(vWPos*vec3(5.0, 30.0, 5.0) + 2.0));
  gAbr = abN * (smoothstep(0.28, 0.05, yy)*0.85 + mRear*smoothstep(0.38, 0.12, yy)*0.55) * wd;
  gChip = smoothstep(0.81, 0.85, vn(vWPos*210.0)) * (mFront*0.85 + mLow*0.75) * wd * (1.0 - smoothstep(0.003, 0.01, ffp));
  gSun = 0.0;
  gHaze = smoothstep(0.55, 0.88, fbm(vWPos*3.0 + 21.0)) * wd * 0.35;
  float lumW = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  vec3 exposed = mix(vec3(0.58, 0.60, 0.64), vec3(0.18, 0.19, 0.21), smoothstep(0.25, 0.6, lumW));
  float dmgK = 1.0 - gDirt*0.6;
  diffuseColor.rgb = mix(diffuseColor.rgb, exposed, gScratch*0.52*dmgK);
  diffuseColor.rgb = mix(diffuseColor.rgb, exposed*0.7, gAbr*0.18*dmgK);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.12, 0.13), gChip*0.8);
  // Deep physical body self-occlusion: grounds lower sills, wheel-arch wells, downward undercuts & panel creases!
  float sillAO = mix(0.54, 1.0, smoothstep(0.04, 0.48, yy));
  float undercutAO = mix(0.58, 1.0, smoothstep(-0.72, 0.18, wn.y));
  diffuseColor.rgb *= sillAO * undercutAO * (1.0 - 0.44 * archAO);
  // Chrome foil vinyl boost: preserve mirror-bright liquid metallic reflectance where gChrome > 0
  float chClean = gChrome * (1.0 - gDirt * 0.72);
  vec3 chCol = clamp(diffuseColor.rgb * 1.28 + vec3(0.08), vec3(0.24), vec3(0.97));
  diffuseColor.rgb = mix(diffuseColor.rgb, chCol, chClean * 0.85);

  // bonnet shut-line: painted flush into the panel (no floating geometry)
  gGap = 0.0;
  if (uHood.w > 0.5 && wn.y > 0.3) {
    float inZ = step(abs(vWPos.z), uHood.z + 0.012);
    float inX = step(uHood.x - 0.012, vWPos.x) * step(vWPos.x, uHood.y + 0.012);
    float dE = min(inZ > 0.5 ? min(abs(vWPos.x - uHood.x), abs(vWPos.x - uHood.y)) : 9.0, inX > 0.5 ? abs(abs(vWPos.z) - uHood.z) : 9.0);
    gGap = 1.0 - smoothstep(0.0013, 0.0013 + max(ffp*1.4, 0.0007), dE);
    diffuseColor.rgb *= 1.0 - 0.88*gGap;
  }
  // micro-scratches (swirl-like, footprint faded to avoid aliasing)
  float sf = 1.0 - smoothstep(0.0012, 0.0035, fp);
  float s1 = smoothstep(0.88, 0.97, vn(vec3(vWPos.x*420.0, vWPos.y*14.0, vWPos.z*14.0)));
  float s2 = smoothstep(0.88, 0.97, vn(vec3(vWPos.x*12.0, vWPos.y*380.0, vWPos.z*30.0)));
  float s3 = smoothstep(0.9, 0.98, vn(vec3(vWPos.x*20.0, vWPos.y*16.0, vWPos.z*400.0)));
  gScr = max(max(s1, s2), s3) * sf * (0.5 + gNz) * (1.0 - gDirt);
  // sparse metallic flake — only a few percent of micro-cells, fades with distance
  float ff = 1.0 - smoothstep(0.0007, 0.0022, fp);
  gFlake = step(0.972, h31(floor(vWPos*1150.0))) * ff * uFlake * 6.0;
  gDrop = uWet * smoothstep(0.80, 0.84, vn(vWPos*95.0));
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = clamp(roughnessFactor + (gNz-0.5)*0.09 + gMark*0.1, 0.05, 1.0);
roughnessFactor = clamp(roughnessFactor + gSun*0.12 + gHaze*0.03, 0.05, 1.0);
roughnessFactor = mix(roughnessFactor, 0.018, gChrome * (1.0 - gDirt * 0.72));
roughnessFactor = mix(roughnessFactor, 0.62, clamp(gScratch*0.7 + gAbr*0.8 + gChip + gGap, 0.0, 1.0));
roughnessFactor = mix(roughnessFactor, 0.55, clamp(gDust*1.2, 0.0, 0.7));
roughnessFactor = mix(roughnessFactor, 0.95, gDirt);
roughnessFactor = mix(roughnessFactor*(1.0-0.6*uWet), 0.03, gDrop);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
float baseMetal = clamp(0.16 + gFlake*0.68, 0.0, 0.85);
metalnessFactor = mix(baseMetal, 1.0, gChrome * (1.0 - gDirt * 0.72)) * (1.0 - gDirt * 0.84);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 dn = vec3(vn(vWPos*95.0+3.0)-.5, vn(vWPos*95.0+9.0)-.5, 0.0);
  dn = mat3(viewMatrix) * dn;
  vec3 dentWorld = bodyDentDelta(vWPos, normalize(vWNrm), uDentSeed) * mat3(uCarInv);
  vec3 dentV = mat3(viewMatrix) * dentWorld;
  dentV -= normal * dot(dentV, normal);
  normal = normalize(normal + (0.9*gDrop + 0.35*gDirt)*dn*0.35 + dentV);
}`,
      )
      .replace(
        '#include <clearcoat_normal_fragment_maps>',
        `#include <clearcoat_normal_fragment_maps>
#ifdef USE_CLEARCOAT
{
  // orange-peel: low-amplitude, ~18 mm wavelength waviness + subtle sheet-metal dent reflection distortion!
  float pf = 1.0 - smoothstep(0.004, 0.012, length(fwidth(vWPos)));
  vec3 q = vWPos*42.0;
  vec3 g = vec3(vn(q+vec3(.5,0,0))-vn(q-vec3(.5,0,0)), vn(q+vec3(0,.5,0)-3.1)-vn(q-vec3(0,.5,0)-3.1), vn(q+vec3(0,0,.5)+6.7)-vn(q-vec3(0,0,.5)+6.7));
  g = mat3(viewMatrix) * g;
  g -= clearcoatNormal * dot(g, clearcoatNormal);
  vec3 dentCC = mat3(viewMatrix) * (bodyDentDelta(vWPos, normalize(vWNrm), uDentSeed) * mat3(uCarInv));
  dentCC -= clearcoatNormal * dot(dentCC, clearcoatNormal);
  clearcoatNormal = normalize(clearcoatNormal + g * 0.026 * pf * (1.0 - gDirt) + dentCC * 1.15);
}
#endif`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
#ifdef USE_CLEARCOAT
material.clearcoatRoughness = clamp(mix(material.clearcoatRoughness, 0.003, gChrome * (1.0 - gDirt * 0.72)) + gScr*0.2 + gMark*0.04 + gScratch*0.38 + gAbr*0.32 + gHaze*0.05 + gSun*0.06, 0.0, 1.0);
material.clearcoat *= 1.0 - clamp(gDust*0.8 + gDirt + gScratch*0.45 + gAbr*0.8 + gChip + gSun*0.3 + gGap, 0.0, 0.95);
#endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  // Subtle crisp mirror-chrome studio horizon glint on clean chrome foil vinyl panels (photorealistic liquid chrome wrap!)
  float chR = gChrome * (1.0 - gDirt * 0.78);
  if (chR > 0.02) {
    vec3 chV = normalize(vViewPosition);
    vec3 chRef = inverseTransformDirection(reflect(-chV, normal), viewMatrix);
    float chFr = pow(1.0 - clamp(dot(chV, normal), 0.0, 1.0), 3.0);
    float band = smoothstep(-0.08, 0.14, chRef.y) * (1.0 - smoothstep(0.18, 0.62, chRef.y));
    float hi = pow(max(dot(chRef, normalize(vec3(0.45, 0.72, 0.52))), 0.0), 28.0);
    vec3 chGlint = diffuseColor.rgb * (0.28 * band + 0.55 * hi + 0.18 * chFr);
    outgoingLight += chGlint * chR;
  }
}
#include <opaque_fragment>`,
      )
  }
  m.userData.uniforms = uniforms
  m.customProgramCacheKey = () => 'paint-livery-v9-dents-chrome'
  return m
}

/**
 * Automotive glass: darker tint (much less see-through), Fresnel reflectivity and a procedural
 * SCENERY reflection (sky, haze, tree-line, ground, sun glare) driven by the world-space reflection vector,
 * so the glass always mirrors an outdoor rally environment even in the studio.
 */
function glassFresnel(m: THREE.MeshPhysicalMaterial, key: string, boost: number, scenery: number) {
  m.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
float gHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gNoise(float x){ float i = floor(x); float f = fract(x); f = f*f*(3.0-2.0*f); return mix(gHash(vec2(i, 1.0)), gHash(vec2(i+1.0, 1.0)), f); }
vec3 glassScenery(vec3 r){
  float az = atan(r.x, r.z);
  float y = r.y;
  vec3 skyTop = vec3(0.20, 0.42, 0.78);
  vec3 skyHor = vec3(0.86, 0.91, 0.97);
  vec3 col = mix(skyHor, skyTop, pow(clamp(y, 0.0, 1.0), 0.55));
  // soft clouds
  float cl = gNoise(az*3.0 + y*9.0) * 0.6 + gNoise(az*9.0 - y*14.0) * 0.4;
  col = mix(col, vec3(1.0), smoothstep(0.55, 0.9, cl) * smoothstep(0.05, 0.4, y) * 0.55);
  // forest tree-line silhouette near the horizon
  float tl = 0.06 + 0.11 * gNoise(az*14.0) + 0.05 * gNoise(az*41.0) + 0.02 * gNoise(az*97.0);
  float tree = 1.0 - smoothstep(tl - 0.015, tl + 0.015, y);
  vec3 forest = mix(vec3(0.05, 0.11, 0.05), vec3(0.16, 0.26, 0.11), gNoise(az*60.0 + y*40.0));
  col = mix(col, forest, tree * step(-0.02, y));
  // ground: gravel / dirt road
  vec3 gnd = mix(vec3(0.34, 0.29, 0.23), vec3(0.15, 0.13, 0.11), clamp(-y*2.2, 0.0, 1.0));
  col = mix(col, gnd, smoothstep(0.0, -0.05, y));
  // sun glare
  vec3 sunDir = normalize(vec3(-0.45, 0.62, 0.55));
  float sd = max(dot(r, sunDir), 0.0);
  col += vec3(1.0, 0.93, 0.78) * (pow(sd, 90.0) * 2.6 + pow(sd, 8.0) * 0.22);
  return col;
}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
  vec3 gV = normalize(vViewPosition);
  float gNdV = clamp(dot(gV, normal), 0.0, 1.0);
  float fr = pow(1.0 - gNdV, 4.0);
  vec3 rWorld = inverseTransformDirection(reflect(-gV, normal), viewMatrix);
  vec3 sc = glassScenery(rWorld);
  float refl = clamp(0.16 + fr * 0.85, 0.0, 1.0) * ${scenery.toFixed(2)};
  outgoingLight = mix(outgoingLight, sc * 0.95, refl * 0.55) + sc * refl * 0.22;
  diffuseColor.a = clamp(diffuseColor.a + fr*${boost.toFixed(2)} + refl * 0.22, 0.0, 1.0);
}
#include <opaque_fragment>`,
      )
  }
  m.customProgramCacheKey = () => key
  return m
}

/** classify a rim colour: silver / gold are machined-anodised metal, everything else is painted */
function rimFinish(hex: number): 'machined' | 'painted' {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  const silver = hsl.s < 0.12 && hsl.l > 0.4 && hsl.l < 0.75
  const gold = hsl.s > 0.35 && hsl.h > 0.08 && hsl.h < 0.16
  return silver || gold ? 'machined' : 'painted'
}

export function makeMaterials(paint: THREE.MeshPhysicalMaterial, opts: { rim: number; rimMetal?: number; caliper: number; spring: number; tire: 'gravel' | 'asphalt' | 'snow' | 'mud' }) {
  const micro = microTex([10, 10])
  const brush = brushedTex([2, 2])
  const finish = rimFinish(opts.rim)
  const tireTint = opts.tire === 'gravel' || opts.tire === 'mud' ? 0x1d1a17 : 0x121212
  const M = {
    paint,
    // --- exterior trim: sleek piano-gloss black & satin motorsport black for trims/bezels, fine-weave carbon ONLY for aero blades!
    glossBlack: phys({ color: 0x060709, metalness: 0.16, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.04, clearcoatRoughnessMap: scuffTex([3, 3], 0.5, 'gloss'), envMapIntensity: 2.2 }, 'MI_Trim_PianoGlossBlack'),
    satinBlack: std({ ...polymerSet(18), roughnessMap: scuffTex([4, 4], 0.8, 'satin'), bumpMap: scuffTex([4, 4], 0.8, 'satin'), bumpScale: 0.3, color: 0x0f1115, roughness: 0.54, normalScale: new THREE.Vector2(0.35, 0.35), metalness: 0.08, envMapIntensity: 1.05 }, 'MI_Trim_SatinBlack'),
    carbonGloss: phys({ ...carbonSet(26), color: 0x868b94, metalness: 0.14, roughness: 0.34, normalScale: new THREE.Vector2(0.45, 0.45), clearcoat: 1, clearcoatRoughness: 0.018, envMapIntensity: 1.85 }, 'MI_CarbonFiber_FineWeave'),
    carbonDash: std({ ...polymerSet(16), color: 0x0d0f13, metalness: 0.06, roughness: 0.58, normalScale: new THREE.Vector2(0.45, 0.45), envMapIntensity: 0.55 }, 'MI_Interior_SoftTouchBlack'),
    plasticTrim: std({ ...polymerSet(14), bumpMap: scuffTex([3, 3], 1.1, 'trim'), bumpScale: 0.45, color: 0x131416, roughness: 0.92, normalScale: new THREE.Vector2(0.9, 0.9), metalness: 0 }, 'MI_Plastic_Textured_Black'),
    plasticGrey: std({ ...polymerSet(10), color: 0x383a3e, roughness: 0.92, normalScale: new THREE.Vector2(0.6, 0.6) }, 'MI_Plastic_Grey'),
    rubberSeal: std({ ...polymerSet(8), color: 0x08090a, roughness: 0.96, normalScale: new THREE.Vector2(0.7, 0.7) }, 'MI_Rubber_Seal'),
    glass: glassFresnel(
      phys(
        {
          color: 0x04080c,
          metalness: 0.06,
          roughness: 0.04,
          roughnessMap: glassScratchTex(false),
          bumpMap: glassScratchTex(true),
          bumpScale: 0.09,
          transparent: true,
          opacity: 0.72,
          envMapIntensity: 1.65,
          clearcoat: 1,
          clearcoatRoughness: 0.045,
          clearcoatRoughnessMap: glassScratchTex(false),
          depthWrite: false,
          ior: 1.53,
          specularIntensity: 1,
        },
        'MI_Glass_Tinted',
      ),
      'glass-fr-v6',
      0.36,
      0.58,
    ),
    glassRear: glassFresnel(
      phys(
        {
          color: 0x030609,
          metalness: 0.06,
          roughness: 0.048,
          roughnessMap: glassScratchTex(false),
          bumpMap: glassScratchTex(true),
          bumpScale: 0.1,
          transparent: true,
          opacity: 0.8,
          envMapIntensity: 1.75,
          clearcoat: 1,
          clearcoatRoughness: 0.05,
          clearcoatRoughnessMap: glassScratchTex(false),
          depthWrite: false,
          ior: 1.53,
          specularIntensity: 1,
        },
        'MI_Glass_RearPrivacy',
      ),
      'glass-fr-v6b',
      0.34,
      0.65,
    ),
    mirror: phys({ color: 0xf8fbff, metalness: 1, roughness: 0.004, envMapIntensity: 2.8, clearcoat: 1, clearcoatRoughness: 0, side: THREE.DoubleSide }, 'MI_Mirror_SilveredGlass'),
    lensClear: phys(
      {
        color: 0xf4f8ff,
        metalness: 0,
        roughness: 0.025,
        transmission: 0.82,
        thickness: 0.045,
        ior: 1.54,
        transparent: true,
        opacity: 0.96,
        normalMap: lampOpticsTex([2, 1]),
        normalScale: new THREE.Vector2(0.38, 0.38),
        envMapIntensity: 2.8,
        clearcoat: 1,
        clearcoatRoughness: 0.01,
        depthWrite: false,
      },
      'MI_Lens_Headlight_Polycarbonate',
    ),
    lensRed: phys(
      {
        color: 0xc40812,
        attenuationColor: new THREE.Color(0x880008),
        attenuationDistance: 0.04,
        metalness: 0,
        roughness: 0.035,
        transmission: 0.68,
        thickness: 0.038,
        ior: 1.53,
        transparent: true,
        opacity: 0.92,
        normalMap: lampOpticsTex([2, 1]),
        normalScale: new THREE.Vector2(0.34, 0.34),
        envMapIntensity: 2.6,
        clearcoat: 1,
        clearcoatRoughness: 0.015,
        depthWrite: false,
      },
      'MI_Lens_Tail_Red',
    ),
    lensAmber: phys({ color: 0xd98a10, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 1.4, clearcoat: 1, depthWrite: false }, 'MI_Lens_Amber'),
    chrome: std({ color: 0xe6e9ee, metalness: 1, roughness: 0.1, envMapIntensity: 1.2 }, 'MI_Chrome_Reflector'),
    // vacuum-metallised aluminium used inside lamp housings: less mirror-like than chrome, slightly dimpled
    reflector: std({ color: 0xaeb3bb, metalness: 1, roughness: 0.24, bumpMap: micro, bumpScale: 0.35, envMapIntensity: 0.95 }, 'MI_Reflector_VapourAluminium'),
    aluminium: std({ color: 0xc9ccd2, map: brush, metalness: 1, roughness: 0.32, roughnessMap: brush, envMapIntensity: 1.0 }, 'MI_Aluminium_Brushed'),
    aluminiumDark: std({ color: 0x575b62, map: brush, metalness: 1, roughness: 0.42, envMapIntensity: 0.9 }, 'MI_Aluminium_Anodised_Grey'),
    stainless: std({ color: 0xd7d9dc, metalness: 1, roughness: 0.22, envMapIntensity: 1.1 }, 'MI_StainlessSteel'),
    steelPainted: std({ color: 0x2a2d31, metalness: 0.6, roughness: 0.52, bumpMap: micro, bumpScale: 0.4 }, 'MI_PaintedSteel_Gunmetal'),
    cage: std({ color: 0x6b6f75, metalness: 1, roughness: 0.38, bumpMap: micro, bumpScale: 0.5, envMapIntensity: 0.85 }, 'MI_CageTube_Chromoly'),
    weld: std({ color: 0x4a4540, metalness: 0.95, roughness: 0.55, envMapIntensity: 0.8 }, 'MI_Weld_Bead'),
    foam: std({ color: 0xe86a10, roughness: 0.9, bumpMap: micro, bumpScale: 1 }, 'MI_Padding_Foam'),
    cast: std({ color: 0x7c7e83, metalness: 0.95, roughness: 0.52, bumpMap: noiseTex('cast', 256, 32, 3), bumpScale: 0.8, envMapIntensity: 0.9 }, 'MI_CastIron_Brake'),
    discRub: std({ color: 0xa8a6a2, metalness: 1, roughness: 0.34, map: brushedTex([1, 1], 170), envMapIntensity: 1 }, 'MI_Brake_Rotor_Surface'),
    caliper: phys({ color: opts.caliper, metalness: 0.15, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.12 }, 'MI_Caliper_Painted'),
    rim:
      finish === 'machined'
        ? phys({ color: opts.rim, metalness: opts.rimMetal ?? 0.91, roughness: 0.27, roughnessMap: scuffTex([4, 4], 1.15, 'rimm'), bumpMap: scuffTex([5, 5], 0.95, 'rimmb'), bumpScale: 0.24, clearcoat: 0.88, clearcoatRoughness: 0.12, clearcoatRoughnessMap: scuffTex([4, 4], 1.15, 'rimm'), envMapIntensity: 1.38 }, 'MI_Rim_Alloy_Anodised')
        : phys({ color: opts.rim, metalness: opts.rimMetal ?? 0.46, roughness: 0.37, roughnessMap: scuffTex([4, 4], 1.2, 'rimp'), clearcoat: 0.82, clearcoatRoughness: 0.14, clearcoatRoughnessMap: scuffTex([4, 4], 1.15, 'rimp'), envMapIntensity: 1.14, bumpMap: scuffTex([5, 5], 1.1, 'rimpb'), bumpScale: 0.34 }, 'MI_Rim_Alloy_Painted'),
    // dark satin inner barrel so wheel cavity looks solid and finished
    rimBarrel: std({ color: 0x26292e, metalness: 0.88, roughness: 0.42, map: brush, envMapIntensity: 0.85 }, 'MI_Rim_Barrel_Anodised'),
    lug: std({ color: 0xb9bcc2, metalness: 1, roughness: 0.24, envMapIntensity: 1.2 }, 'MI_Lug_Nut_Steel'),
    spring: phys({ color: opts.spring, metalness: 0.2, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.15 }, 'MI_CoilSpring_Painted'),
    damper: std({ color: 0x1b1c1e, metalness: 0.9, roughness: 0.38 }, 'MI_Damper_Body'),
    damperRod: std({ color: 0xdfe1e4, metalness: 1, roughness: 0.1, envMapIntensity: 1.3 }, 'MI_Damper_Rod_Chrome'),
    rubberBlack: std({ ...polymerSet(6), color: 0x101010, roughness: 1.0, normalScale: new THREE.Vector2(0.8, 0.8) }, 'MI_Rubber_Boot'),
    exhaust: std({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 0.32, envMapIntensity: 1.1 }, 'MI_Exhaust_HeatTinted'),
    exhaustRaw: std({ color: 0x8b8b8a, metalness: 1, roughness: 0.48, bumpMap: micro, bumpScale: 0.4 }, 'MI_Exhaust_Steel'),
    heatShield: std({ color: 0xb9bdc4, map: brush, metalness: 1, roughness: 0.4, bumpMap: treadPlateTex([6, 6], true), bumpScale: 1.4 }, 'MI_HeatShield_Embossed'),
    hole: std({ color: 0x020202, roughness: 1, metalness: 0 }, 'MI_Void_Interior'),
    meshGrille: std({ color: 0x9a9ea5, map: meshTex([10, 4]), metalness: 0.9, roughness: 0.5, bumpMap: meshTex([10, 4]), bumpScale: 1.2 }, 'MI_Grille_Mesh'),
    armorPlate: std({ color: 0x8f949b, map: brush, metalness: 1, roughness: 0.46, bumpMap: noiseTex('arm', 256, 24, 3), bumpScale: 1.2 }, 'MI_Skid_Aluminium'),
    bolt: std({ color: 0x8a8d92, metalness: 1, roughness: 0.3 }, 'MI_Bolt_Steel'),
    // --- interior
    seatFabric: std({ color: 0xffffff, map: fabricTex('#121214', '#2c2c31', [3, 3]), bumpMap: fabricTex('#121214', '#2c2c31', [3, 3]), bumpScale: 1.6, roughness: 0.92, envMapIntensity: 0.4 }, 'MI_Seat_TechnicalFabric'),
    seatSuede: std({ color: 0xffffff, map: suedeTex([4, 4]), roughness: 1, envMapIntensity: 0.3 }, 'MI_Suede_Alcantara'),
    leather: std({ color: 0x161617, roughness: 0.55, bumpMap: noiseTex('lea', 256, 64, 2), bumpScale: 1.4, envMapIntensity: 0.55 }, 'MI_Leather_Synthetic'),
    thread: std({ color: 0xf2c200, roughness: 0.7, emissive: 0x241c00 }, 'MI_Stitch_Thread'),
    harness: std({ color: 0x1a1c20, roughness: 0.82, bumpMap: fabricTex('#15171a', '#25282d', [20, 3]), bumpScale: 1.2, envMapIntensity: 0.4 }, 'MI_Harness_Webbing'),
    harnessRed: std({ color: 0xb01018, roughness: 0.8, envMapIntensity: 0.4 }, 'MI_Harness_Webbing_Red'),
    checker: std({ color: 0x2a2d32, map: treadPlateTex([5, 5]), bumpMap: treadPlateTex([5, 5], true), bumpScale: 2.2, metalness: 0.85, roughness: 0.48, envMapIntensity: 0.45 }, 'MI_Floor_TreadPlate'),
    floorMat: std({ color: 0xffffff, map: floorMatTex([4, 4], false), bumpMap: floorMatTex([4, 4], true), bumpScale: 2.4, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.25 }, 'MI_FloorMat_Black_Ribbed'),
    interiorPlastic: std({ ...polymerSet(12), color: 0x0b0c0e, roughness: 0.9, normalScale: new THREE.Vector2(0.9, 0.9), envMapIntensity: 0.35 }, 'MI_Interior_Plastic_Matte'),
    interiorMetal: std({ color: 0x70747a, metalness: 1, roughness: 0.5, map: brush, envMapIntensity: 0.6 }, 'MI_Interior_Bulkhead_Aluminium'),
    // real full-grain leather steering wheel rim (pebbled grain: albedo + bump) with a satin clear sheen
    wheelLeather: phys({ color: 0xffffff, map: leatherTex([10, 2], false), bumpMap: leatherTex([10, 2], true), bumpScale: 2.2, roughness: 0.46, clearcoat: 0.35, clearcoatRoughness: 0.42, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x303036), envMapIntensity: 0.85 }, 'MI_Leather_Wheel_FullGrain'),
    wheelPerf: phys({ color: 0xffffff, map: perforatedTex([0.3, 0.45], false), bumpMap: perforatedTex([0.3, 0.45], true), bumpScale: 2.6, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45, envMapIntensity: 0.8 }, 'MI_Leather_Wheel_Perforated'),
    dashLeather: phys({ color: 0xffffff, map: leatherTex([8, 16], false, '#141416'), bumpMap: leatherTex([8, 16], true), bumpScale: 1.6, roughness: 0.58, clearcoat: 0.2, clearcoatRoughness: 0.5, envMapIntensity: 0.6 }, 'MI_Leather_DashSkin'),
    ledAmbient: new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.4 }),
    wrapFilmBase: phys({ color: 0xf2f6fb, transparent: true, opacity: 0.22, roughness: 0.07, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, bumpMap: filmWrinkleTex(), bumpScale: 2.4, envMapIntensity: 2.4, ior: 1.45, depthWrite: false, side: THREE.DoubleSide }, 'MI_Wheel_PlasticWrap_Film'),
    gripSuede: std({ color: 0xffffff, map: suedeTex([10, 3]), roughness: 1, envMapIntensity: 0.3 }, 'MI_Steering_Suede'),
    gearKnob: std({ color: 0xcfd1d6, metalness: 1, roughness: 0.2, envMapIntensity: 1 }, 'MI_Shifter_Knob_Alu'),
    boot: std({ ...carbonSet(6), color: 0x9a9a9c, roughness: 1.0, envMapIntensity: 0.4, normalScale: new THREE.Vector2(0.6, 0.6) }, 'MI_Shifter_Boot'),
    extinguisher: phys({ color: 0xc00d12, metalness: 0.2, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.15 }, 'MI_Extinguisher_Red'),
    wireBlue: std({ color: 0x1346c8, roughness: 0.6 }, 'MI_Wire_Blue'),
    wireRed: std({ color: 0xc8161d, roughness: 0.6 }, 'MI_Wire_Red'),
    wireBlack: std({ color: 0x0c0c0d, roughness: 0.6 }, 'MI_Wire_Black'),
    switchRed: std({ color: 0xd11a1a, roughness: 0.4, emissive: 0x330000 }, 'MI_Switch_Cover_Red'),
    ledWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfeaff, emissiveIntensity: 3.2, roughness: 0.3 }),
    ledRed: new THREE.MeshStandardMaterial({ color: 0xff2010, emissive: 0xff1608, emissiveIntensity: 2.6, roughness: 0.3 }),
    ledAmber: new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xff8a10, emissiveIntensity: 2.0, roughness: 0.3 }),
    // --- tyres (raw abraded motorsport vulcanized rubber normal + coarse matte roughness)
    rubber: std({ color: tireTint, roughness: 0.93, roughnessMap: imgTex(rubberR, { repeat: [16, 4], aniso: 8 }), normalMap: imgTex(rubberN, { repeat: [16, 4], aniso: 16 }), normalScale: new THREE.Vector2(2.35, 2.35), bumpMap: scuffTex([6, 2], 1.1, 'tirerash'), bumpScale: 0.42, metalness: 0, envMapIntensity: 0.4 }, 'MI_Tire_Rubber_Tread'),
    plate: std({ color: 0xffffff, roughness: 0.45, metalness: 0.1 }, 'MI_Plate_Retroreflective'),
    plateFrame: std({ color: 0x131416, roughness: 0.5, metalness: 0.6 }, 'MI_Plate_Frame'),
    strapYellow: std({ color: 0xf2b800, roughness: 0.75 }, 'MI_Tow_Strap'),
    towRed: std({ color: 0xcf1111, metalness: 0.4, roughness: 0.42 }, 'MI_Tow_Hook_Red'),
    shell: [] as THREE.Material[],
  }
  M.shell = [M.paint, M.glass, M.glassRear, M.glossBlack, M.satinBlack, M.carbonGloss, M.plasticTrim, M.rubberSeal, M.lensClear, M.lensRed, M.lensAmber, M.meshGrille, M.plate]
  M.seatFabric.name = 'MI_Seat_TechnicalFabric'
  return M
}
export type Mats = ReturnType<typeof makeMaterials>
