// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Materials of the glass lab (C672 sections 2 and 11.3).
 *
 *  THE ONE-LAYER RULE, enforced here: the transmission pass sees only the
 *  opaque list, so exactly ONE material is transmissive, `liquid`; every other
 *  see-through body (wall, plate, tube, bubble, froth, meniscus, ground faces)
 *  is an alpha-blended "see-through skin": MeshPhysicalMaterial whose output
 *  alpha is a Fresnel term and whose reflections add at full strength
 *  (premultiplied blending: specular + diffuse*tint*a + behind*(1-a)), with
 *  depthWrite false, drawn after the liquid by renderOrder.  Parameters are the
 *  table of design 11.3.  Liquid ior 1.36 is the spike's; the value of a real
 *  mixture belongs to the consumer.
 *
 *  Schematic variants: every skin carries a `uFade` uniform (1 - schematic
 *  weight); the liquid fades by its transmission; flat fills and the outline
 *  material are MeshBasicMaterial / LineBasicMaterial whose opacity is the
 *  schematic weight.
 */
import type * as T from "three";
import type { Tier } from "./quality.js";
import type { ModeWeights } from "./modes.js";

type Three = typeof import("three");

export interface SkinSpec {
  base: number; rim: number; power: number; tint: number;
  roughness: number; ior: number; env: number; double: boolean;
}

/** Design 11.3 table.  Tint colours are numeric (0xRRGGBB) on purpose. */
export const SKINS = {
  wall: { base: 0.02, rim: 0.95, power: 3.2, tint: 0x07120e, roughness: 0.03, ior: 1.47, env: 3.4, double: true },
  groundGlass: { base: 0.6, rim: 0.3, power: 2, tint: 0x5fc9a4, roughness: 0.35, ior: 1.47, env: 0.8, double: true },
  plate: { base: 0.22, rim: 0.5, power: 2.5, tint: 0xa8c8be, roughness: 0.3, ior: 1.47, env: 1.8, double: true },
  tube: { base: 0.06, rim: 0.8, power: 2.2, tint: 0x24443a, roughness: 0, ior: 1.47, env: 3.0, double: true },
  bubble: { base: 0.04, rim: 0.8, power: 1.8, tint: 0x505c60, roughness: 0, ior: 1.6, env: 2.6, double: false },
  froth: { base: 0.018, rim: 0.6, power: 2.6, tint: 0xb4c2c8, roughness: 0, ior: 1.45, env: 2.2, double: false },
  meniscus: { base: 0.05, rim: 0.7, power: 1.5, tint: 0x3a4a4a, roughness: 0, ior: 1.36, env: 3.0, double: true },
} as const satisfies Record<string, SkinSpec>;
export type SkinName = keyof typeof SKINS;

/** Liquid: the single transmissive material.  Real = colourless over 1.5 m,
 *  augmented = the ramp colour over 7.5 cm. */
export const LIQUID = { ior: 1.36, thickness: 0.07, realColour: 0xf2f8fa, realDistance: 1.5, augDistance: 0.075 } as const;

/** Everything the kit can build, and whether it is transmissive: the registry
 *  the test reads. */
export const MATERIAL_REGISTRY: ReadonlyArray<{ name: string; transmissive: boolean }> = [
  ...(Object.keys(SKINS) as SkinName[]).map((name) => ({ name, transmissive: false })),
  { name: "liquid", transmissive: true },
  { name: "steel", transmissive: false },
  { name: "ptfe", transmissive: false },
  { name: "legendBand", transmissive: false },
  { name: "packingSkin", transmissive: false },
  { name: "schematicFill", transmissive: false },
  { name: "schematicLine", transmissive: false },
];

export function createMaterialKit(THREE: Three, tier: Tier) {
  const skins: T.MeshPhysicalMaterial[] = [];
  const liquids: T.MeshPhysicalMaterial[] = [];
  const fills: T.MeshBasicMaterial[] = [];
  const all: T.Material[] = [];
  const track = <M extends T.Material>(m: M): M => { all.push(m); return m; };
  let weights: ModeWeights = { augmented: 0, schematic: 0 };

  function skin(name: SkinName, over: Partial<SkinSpec> = {}): T.MeshPhysicalMaterial {
    const s = { ...SKINS[name], ...over };
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: s.roughness, metalness: 0, ior: s.ior,
      side: s.double ? THREE.DoubleSide : THREE.FrontSide,
      transparent: true, premultipliedAlpha: true, depthWrite: false, envMapIntensity: s.env,
    });
    const uA = { value: new THREE.Vector3(s.base, s.rim, s.power) };
    const uTint = { value: new THREE.Color(s.tint) };
    const uFade = { value: 1 - weights.schematic };
    m.userData = { uA, uTint, uFade, skin: name };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uA = uA; sh.uniforms.uTint = uTint; sh.uniforms.uFade = uFade;
      sh.fragmentShader = "uniform vec3 uA; uniform vec3 uTint; uniform float uFade;\n" + sh.fragmentShader
        .replace("#include <opaque_fragment>", `
          float ndv_ = abs( dot( normalize( vViewPosition ), normalize( vNormal ) ) );
          float a_ = clamp( uA.x + uA.y * pow( 1.0 - ndv_, uA.z ), 0.0, 1.0 );
          gl_FragColor = vec4( ( totalSpecular + totalDiffuse * uTint * a_ ) * uFade, a_ * uFade );`)
        .replace("#include <premultiplied_alpha_fragment>", "");
    };
    m.customProgramCacheKey = () => "glassy";
    skins.push(m);
    return track(m);
  }

  function mixLiquid(m: T.MeshPhysicalMaterial): void {
    const aug = weights.augmented, sch = weights.schematic;
    const tint = m.userData.tint as T.Color;
    m.attenuationColor.set(LIQUID.realColour).lerp(tint, aug);
    m.attenuationDistance = Math.exp(Math.log(LIQUID.realDistance) * (1 - aug) + Math.log(LIQUID.augDistance) * aug);
    if (m.transmission > 0 || m.userData.transmissive) m.transmission = 1 - sch;
    else {
      m.opacity = 1 - sch;
      //  the tinted skin of the low tier follows the liquid's colour too (it kept the colour it was built with: every plate of a
      //  column was one green on a phone)
      (m.userData.uTint as { value: T.Color } | undefined)?.value.set(LIQUID.realColour).lerp(tint, aug);
    }
  }

  const kit = {
    all, skins, liquids, tier,
    glassSkin: (variant: Exclude<SkinName, "groundGlass" | "bubble" | "froth"> = "wall") => skin(variant),
    groundGlass: () => skin("groundGlass"),
    bubble: () => skin("bubble"),
    froth: () => skin("froth"),
    /** The ONE transmissive material.  On a tier without the transmission pass
     *  it is a tinted skin (and not transmissive). */
    liquid({ tint }: { tint: T.Color }): T.MeshPhysicalMaterial {
      let m: T.MeshPhysicalMaterial;
      if (tier.liquidTransmission) {
        m = new THREE.MeshPhysicalMaterial({
          color: 0xffffff, roughness: 0, metalness: 0, transmission: 1, ior: LIQUID.ior,
          thickness: LIQUID.thickness, depthWrite: false, envMapIntensity: 1.1, specularIntensity: 1,
        });
        m.userData = { tint: tint.clone(), transmissive: true };
      } else {
        m = skin("plate", { base: 0.3, rim: 0.4, tint: tint.getHex(), ior: LIQUID.ior });
        m.userData = { ...m.userData, tint: tint.clone(), transmissive: false };
      }
      liquids.push(m);
      all.push(m);
      mixLiquid(m);
      return m;
    },
    steel: () => track(new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.22, metalness: 1 })),
    ptfe: () => track(new THREE.MeshStandardMaterial({ color: 0xf3f1ec, roughness: 0.55 })),
    /** The PACKING SKIN (C705): an OPAQUE material that draws jittered discs at the
     *  true particle pitch on a bed's cylinder; used above the instance cap and
     *  always for a powder.  `map` comes from `packingSkinTexture` (pure layout,
     *  instances.ts).  Not transmissive: the one-layer rule holds. */
    packingSkin: (map: T.Texture, colour: number) => track(new THREE.MeshStandardMaterial({
      color: colour, map, roughness: 0.8, metalness: 0, bumpMap: map, bumpScale: 1.5 })),
    /** A legend swatch: unlit, so it shows the exact ramp colour. */
    legendBand: (colour: T.Color) => track(new THREE.MeshBasicMaterial({ color: colour })),
    /** Flat unlit fill of a schematic twin; opacity follows the schematic weight. */
    schematicFill(colour: number, alpha = 1): T.MeshBasicMaterial {
      const m = track(new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: weights.schematic * alpha,
        depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
      m.userData.alpha = alpha;
      fills.push(m);
      return m;
    },
    schematicLine: (() => {
      let line: T.LineBasicMaterial | null = null;
      return () => line ??= track(new THREE.LineBasicMaterial({ color: 0x1b2430, transparent: true,
        opacity: weights.schematic, depthWrite: false }));
    })(),
    /** Apply a mode blend to every material the kit built. */
    setWeights(w: ModeWeights): void {
      weights = w;
      for (const s of skins) (s.userData.uFade as { value: number }).value = 1 - w.schematic;
      for (const l of liquids) if (l.userData.transmissive || skins.includes(l)) mixLiquid(l);
      for (const f of fills) f.opacity = w.schematic * (f.userData.alpha as number);
      const line = kit.schematicLine();
      line.opacity = w.schematic;
    },
    weights: () => weights,
  };
  return kit;
}
export type MaterialKit = ReturnType<typeof createMaterialKit>;
