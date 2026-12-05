import * as THREE from 'three'
import { brushedTex, carbonTex, fabricTex, meshTex, microTex, noiseTex, suedeTex, treadPlateTex } from './tex'

export interface LiveryTextures {
  side: THREE.Texture
  top: THREE.Texture
  front: THREE.Texture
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

export function makePaint(l: LiveryTextures, baseColor = 0xffffff, flake = 0.0) {
  const uniforms = {
    uSide: { value: l.side },
    uTop: { value: l.top },
    uFront: { value: l.front },
    uBox: { value: l.box },
    uDirt: { value: 0 },
    uWet: { value: 0 },
  }
  const m = new THREE.MeshPhysicalMaterial({
    color: baseColor,
    metalness: 0.25 + flake,
    roughness: 0.34,
    clearcoat: 1,
    clearcoatRoughness: 0.035,
    envMapIntensity: 1.0,
  })
  m.name = 'MI_AutomotivePaint_Clearcoat'
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);',
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform sampler2D uSide; uniform sampler2D uTop; uniform sampler2D uFront;
uniform vec4 uBox; uniform float uDirt; uniform float uWet;
varying vec3 vWPos; varying vec3 vWNrm;
float gDirt; float gDrop;
float h31(vec3 p){ p=fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vn(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.03; a*=.5;} return s; }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 wn = normalize(vWNrm);
  vec3 an = pow(abs(wn), vec3(6.0)); an /= (an.x+an.y+an.z+1e-5);
  float u = (vWPos.x - uBox.x)/uBox.y;
  float uS = vWPos.z >= 0.0 ? u : 1.0 - u;
  vec3 cs = texture2D(uSide, vec2(uS, vWPos.y/uBox.z)).rgb;
  vec3 ct = texture2D(uTop, vec2(u, 1.0 - (vWPos.z + uBox.w)/(2.0*uBox.w))).rgb;
  float uF = wn.x > 0.0 ? 0.5 - vWPos.z/(2.0*uBox.w) : 0.5 + vWPos.z/(2.0*uBox.w);
  vec3 cf = texture2D(uFront, vec2(uF, vWPos.y/uBox.z)).rgb;
  diffuseColor.rgb *= cs*an.z + ct*an.y + cf*an.x;
  float nz = fbm(vWPos*vec3(5.0,8.0,5.0));
  float hh = vWPos.y;
  gDirt = uDirt * clamp(smoothstep(0.98, 0.12, hh + (nz-0.5)*0.7), 0.0, 1.0);
  float splat = step(0.78, vn(vWPos*38.0)) * uDirt * smoothstep(1.2,0.2,hh);
  gDirt = clamp(gDirt + splat*0.8, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.17,0.12,0.07), vec3(0.36,0.28,0.18), nz), gDirt*0.93);
  gDrop = uWet * smoothstep(0.80, 0.84, vn(vWPos*95.0));
}`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.95, gDirt);
roughnessFactor = mix(roughnessFactor*(1.0-0.6*uWet), 0.03, gDrop);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 pn = vec3(vn(vWPos*520.0)-.5, vn(vWPos*520.0+17.0)-.5, vn(vWPos*520.0+31.0)-.5);
  vec3 dn = vec3(vn(vWPos*95.0+3.0)-.5, vn(vWPos*95.0+9.0)-.5, 0.0);
  normal = normalize(normal + 0.012*pn*(1.0-gDirt) + (0.9*gDrop + 0.35*gDirt)*dn*0.35);
}`,
      )
  }
  m.userData.uniforms = uniforms
  m.customProgramCacheKey = () => 'paint-livery-v1'
  return m
}

export function makeMaterials(paint: THREE.MeshPhysicalMaterial, opts: { rim: number; rimMetal?: number; caliper: number; spring: number; tire: 'gravel' | 'asphalt' | 'snow' | 'mud' }) {
  const carbonA = carbonTex([4, 4])
  const micro = microTex([10, 10])
  const brush = brushedTex([2, 2])
  const M = {
    paint,
    // --- exterior trim
    carbonGloss: phys({ map: carbonA, bumpMap: carbonA, bumpScale: 0.35, color: 0xffffff, metalness: 0.2, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.03 }, 'MI_CarbonFiber_Twill_Gloss'),
    carbonDash: phys({ map: carbonTex([3, 3]), bumpMap: carbonTex([3, 3]), bumpScale: 0.3, color: 0xcfcfd2, metalness: 0.1, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 0.55 }, 'MI_CarbonFiber_Dash'),
    plasticTrim: std({ color: 0x151617, roughness: 0.72, metalness: 0, bumpMap: micro, bumpScale: 1.6, roughnessMap: noiseTex('pl', 256, 16, 3, 150, 255) }, 'MI_Plastic_Textured_Black'),
    plasticGrey: std({ color: 0x3a3c40, roughness: 0.66, bumpMap: micro, bumpScale: 1.2 }, 'MI_Plastic_Grey'),
    rubberSeal: std({ color: 0x0a0a0a, roughness: 0.88, bumpMap: micro, bumpScale: 0.8 }, 'MI_Rubber_Seal'),
    glass: phys({ color: 0x0b1215, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.34, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false, ior: 1.52, specularIntensity: 1 }, 'MI_Glass_Tinted'),
    glassRear: phys({ color: 0x050809, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false, ior: 1.52 }, 'MI_Glass_RearPrivacy'),
    mirror: phys({ color: 0x4d5a61, metalness: 1, roughness: 0.035, envMapIntensity: 1.35, clearcoat: 0.3 }, 'MI_Mirror_SmokedReflective'),
    lensClear: phys({ color: 0xf2f6ff, metalness: 0, roughness: 0, transparent: true, opacity: 0.16, envMapIntensity: 2.4, clearcoat: 1, clearcoatRoughness: 0, depthWrite: false, ior: 1.49 }, 'MI_Lens_Headlight_Polycarbonate'),
    lensRed: phys({ color: 0x8a0509, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.62, envMapIntensity: 1.6, clearcoat: 1, depthWrite: false }, 'MI_Lens_Tail_Red'),
    lensAmber: phys({ color: 0xd98a10, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 1.4, clearcoat: 1, depthWrite: false }, 'MI_Lens_Amber'),
    chrome: std({ color: 0xf2f4f8, metalness: 1, roughness: 0.06, envMapIntensity: 1.4 }, 'MI_Chrome_Reflector'),
    aluminium: std({ color: 0xc9ccd2, map: brush, metalness: 1, roughness: 0.32, roughnessMap: brush, envMapIntensity: 1.0 }, 'MI_Aluminium_Brushed'),
    aluminiumDark: std({ color: 0x575b62, map: brush, metalness: 1, roughness: 0.42, envMapIntensity: 0.9 }, 'MI_Aluminium_Anodised_Grey'),
    stainless: std({ color: 0xd7d9dc, metalness: 1, roughness: 0.22, envMapIntensity: 1.1 }, 'MI_StainlessSteel'),
    steelPainted: std({ color: 0x2a2d31, metalness: 0.85, roughness: 0.5, bumpMap: micro, bumpScale: 0.4 }, 'MI_PaintedSteel_Gunmetal'),
    cage: std({ color: 0x6b6f75, metalness: 1, roughness: 0.38, bumpMap: micro, bumpScale: 0.5, envMapIntensity: 0.85 }, 'MI_CageTube_Chromoly'),
    weld: std({ color: 0x4a4540, metalness: 0.95, roughness: 0.55, envMapIntensity: 0.8 }, 'MI_Weld_Bead'),
    foam: std({ color: 0xe86a10, roughness: 0.9, bumpMap: micro, bumpScale: 1 }, 'MI_Padding_Foam'),
    cast: std({ color: 0x7c7e83, metalness: 0.95, roughness: 0.52, bumpMap: noiseTex('cast', 256, 32, 3), bumpScale: 0.8, envMapIntensity: 0.9 }, 'MI_CastIron_Brake'),
    discRub: std({ color: 0xb6b4b0, metalness: 1, roughness: 0.3, map: brushedTex([1, 1], 170), envMapIntensity: 1 }, 'MI_Brake_Rotor_Surface'),
    caliper: phys({ color: opts.caliper, metalness: 0.2, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 }, 'MI_Caliper_Painted'),
    rim: phys({ color: opts.rim, metalness: opts.rimMetal ?? 0.9, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.1, envMapIntensity: 1.1 }, 'MI_Rim_Alloy'),
    rimBarrel: std({ color: 0x8e9197, metalness: 1, roughness: 0.38, map: brush, envMapIntensity: 1 }, 'MI_Rim_Barrel_Raw'),
    lug: std({ color: 0xb9bcc2, metalness: 1, roughness: 0.2, envMapIntensity: 1.2 }, 'MI_Lug_Nut_Steel'),
    spring: phys({ color: opts.spring, metalness: 0.3, roughness: 0.4, clearcoat: 0.8 }, 'MI_CoilSpring_Painted'),
    damper: std({ color: 0x1b1c1e, metalness: 0.9, roughness: 0.34 }, 'MI_Damper_Body'),
    damperRod: std({ color: 0xdfe1e4, metalness: 1, roughness: 0.1, envMapIntensity: 1.3 }, 'MI_Damper_Rod_Chrome'),
    rubberBlack: std({ color: 0x0d0d0d, roughness: 0.85, bumpMap: micro, bumpScale: 1 }, 'MI_Rubber_Boot'),
    exhaust: std({ color: 0xffffff, vertexColors: true, metalness: 1, roughness: 0.3, envMapIntensity: 1.1 }, 'MI_Exhaust_HeatTinted'),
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
    checker: std({ color: 0xffffff, map: treadPlateTex([5, 5]), bumpMap: treadPlateTex([5, 5], true), bumpScale: 3, metalness: 1, roughness: 0.38, envMapIntensity: 0.6 }, 'MI_Floor_TreadPlate'),
    interiorPlastic: std({ color: 0x101112, roughness: 0.85, bumpMap: micro, bumpScale: 1.5, envMapIntensity: 0.4 }, 'MI_Interior_Plastic_Matte'),
    interiorMetal: std({ color: 0x70747a, metalness: 1, roughness: 0.5, map: brush, envMapIntensity: 0.6 }, 'MI_Interior_Bulkhead_Aluminium'),
    gripSuede: std({ color: 0xffffff, map: suedeTex([10, 3]), roughness: 1, envMapIntensity: 0.3 }, 'MI_Steering_Suede'),
    gearKnob: std({ color: 0xcfd1d6, metalness: 1, roughness: 0.18, envMapIntensity: 1 }, 'MI_Shifter_Knob_Alu'),
    boot: std({ color: 0x1a1a1c, map: carbonA, roughness: 0.6, envMapIntensity: 0.4 }, 'MI_Shifter_Boot'),
    extinguisher: phys({ color: 0xc00d12, metalness: 0.3, roughness: 0.38, clearcoat: 0.7 }, 'MI_Extinguisher_Red'),
    wireBlue: std({ color: 0x1346c8, roughness: 0.6 }, 'MI_Wire_Blue'),
    wireRed: std({ color: 0xc8161d, roughness: 0.6 }, 'MI_Wire_Red'),
    wireBlack: std({ color: 0x0c0c0d, roughness: 0.6 }, 'MI_Wire_Black'),
    switchRed: std({ color: 0xd11a1a, roughness: 0.4, emissive: 0x330000 }, 'MI_Switch_Cover_Red'),
    ledWhite: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfeaff, emissiveIntensity: 3.2, roughness: 0.3 }),
    ledRed: new THREE.MeshStandardMaterial({ color: 0xff2010, emissive: 0xff1608, emissiveIntensity: 2.6, roughness: 0.3 }),
    ledAmber: new THREE.MeshStandardMaterial({ color: 0xffa020, emissive: 0xff8a10, emissiveIntensity: 2.0, roughness: 0.3 }),
    // --- tyres
    rubber: std({ color: 0x131313, roughness: 0.93, roughnessMap: noiseTex('rub', 512, 24, 4, 140, 255), bumpMap: noiseTex('rubb', 512, 64, 3), bumpScale: 1.4, metalness: 0 }, 'MI_Tire_Rubber_Tread'),
    plate: std({ color: 0xffffff, roughness: 0.45, metalness: 0.1 }, 'MI_Plate_Retroreflective'),
    plateFrame: std({ color: 0x131416, roughness: 0.5, metalness: 0.6 }, 'MI_Plate_Frame'),
    strapYellow: std({ color: 0xf2b800, roughness: 0.75 }, 'MI_Tow_Strap'),
    towRed: std({ color: 0xcf1111, metalness: 0.5, roughness: 0.4 }, 'MI_Tow_Hook_Red'),
    shell: [] as THREE.Material[],
  }
  M.shell = [M.paint, M.glass, M.glassRear, M.carbonGloss, M.plasticTrim, M.rubberSeal, M.lensClear, M.lensRed, M.lensAmber, M.meshGrille, M.plate]
  M.seatFabric.name = 'MI_Seat_TechnicalFabric'
  return M
}
export type Mats = ReturnType<typeof makeMaterials>
