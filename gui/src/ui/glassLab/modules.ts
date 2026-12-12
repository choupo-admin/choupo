// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  three.js and the addons the glass lab uses, imported on demand in ONE
 *  promise (the pattern of plotting/PlantLayout3D.tsx): a page without a glass
 *  apparatus never downloads them.
 */
export interface GlassLabModules {
  THREE: typeof import("three");
  OrbitControls: typeof import("three/examples/jsm/controls/OrbitControls.js").OrbitControls;
  EffectComposer: typeof import("three/examples/jsm/postprocessing/EffectComposer.js").EffectComposer;
  RenderPass: typeof import("three/examples/jsm/postprocessing/RenderPass.js").RenderPass;
  GTAOPass: typeof import("three/examples/jsm/postprocessing/GTAOPass.js").GTAOPass;
  UnrealBloomPass: typeof import("three/examples/jsm/postprocessing/UnrealBloomPass.js").UnrealBloomPass;
  OutputPass: typeof import("three/examples/jsm/postprocessing/OutputPass.js").OutputPass;
  SMAAPass: typeof import("three/examples/jsm/postprocessing/SMAAPass.js").SMAAPass;
}

let cached: Promise<GlassLabModules> | null = null;

export function loadGlassLabModules(): Promise<GlassLabModules> {
  cached ??= (async () => {
    const [THREE, orbit, comp, render, gtao, bloom, output, smaa] = await Promise.all([
      import("three"),
      import("three/examples/jsm/controls/OrbitControls.js"),
      import("three/examples/jsm/postprocessing/EffectComposer.js"),
      import("three/examples/jsm/postprocessing/RenderPass.js"),
      import("three/examples/jsm/postprocessing/GTAOPass.js"),
      import("three/examples/jsm/postprocessing/UnrealBloomPass.js"),
      import("three/examples/jsm/postprocessing/OutputPass.js"),
      import("three/examples/jsm/postprocessing/SMAAPass.js"),
    ]);
    return {
      THREE, OrbitControls: orbit.OrbitControls, EffectComposer: comp.EffectComposer, RenderPass: render.RenderPass,
      GTAOPass: gtao.GTAOPass, UnrealBloomPass: bloom.UnrealBloomPass, OutputPass: output.OutputPass, SMAAPass: smaa.SMAAPass,
    };
  })().catch((e) => { cached = null; throw e; });
  return cached;
}
