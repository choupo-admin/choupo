// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  mountGlassLab: renderer, tone mapping, procedural room as the environment,
 *  camera, controls, post chain, the frame loop, view modes and snapshot
 *  (C672 design 7 and 11.3).  A consumer passes `build(kit)` and a numeric
 *  `state`; the kit interpolates between states and never invents one.
 *
 *  Layers: 0 = the opaque room (what GTAO sees), 1 = everything see-through,
 *  the schematic twins and the schematic backdrop (GTAO treats glass as solid,
 *  so it is given a second camera restricted to layer 0).
 */
import type * as T from "three";
import type { GlassLabModules } from "./modules.js";
import { createMaterialKit, type MaterialKit } from "./materials.js";
import { createPool, makeRng, type Pool } from "./instances.js";
import { rampRgb } from "./colourRamp.js";
import { buildRoom, type Room, type RoomOptions } from "./room.js";
import { createTween, type NumRecord } from "./tween.js";
import { createStepDownMonitor, TIERS, tierForWidth, type Tier, type TierName } from "./quality.js";
import { mountGrips, type Grips, type GripSet } from "./grips.js";
import { modeProgress, modeWeights, type ModeWeights, type ViewMode } from "./modes.js";

export interface Kit {
  THREE: typeof import("three");
  scene: T.Scene;
  renderer: T.WebGLRenderer;
  /** the view camera (a scene reads it to keep its labels apart on screen) */
  camera: T.PerspectiveCamera;
  tier: Tier;
  materials: MaterialKit;
  rng: () => number;
  /** the ramp colour at x in [0, 1] */
  ramp(x: number): T.Color;
  /** add a see-through mesh (layer 1) at a renderOrder; returns it */
  see<M extends T.Object3D>(obj: M, order: number): M;
  pool(geometry: T.BufferGeometry, material: T.Material, capacity: number): Pool;
  /** Schematic twin of a mesh: a flat fill and dark outline edges, faded in by the schematic weight. */
  schematicTwin(mesh: T.Mesh, opts?: { fill?: number; alpha?: number; order?: number; edgeAngle?: number; geometry?: T.BufferGeometry; edges?: boolean }): void;
  /** Hook for schematic-only objects (arrows, labels): visible while the schematic weight is above 0;
   *  `onWeight` receives the weight each frame (set an opacity, a scale ...). */
  schematicOnly(obj: T.Object3D, onWeight?: (w: number) => void): void;
  /** register a pickable object under an id (consumer's onPick) */
  pickable(obj: T.Object3D, id: string): void;
}

export interface KitScene<S extends NumRecord> {
  update(state: S, dt: number, t: number): void;
  dispose(): void;
}

export interface MountOptions<S extends NumRecord> {
  modules: GlassLabModules;
  host: HTMLElement;
  build(kit: Kit): KitScene<S>;
  state: S;
  room: RoomOptions;
  /** key light and its shadow box; default is the one-plate demo's */
  light?: { position: [number, number, number]; target: [number, number, number]; extent: number };
  camera?: { position: [number, number, number]; target: [number, number, number]; fov: number; far?: number; minAspect?: number };
  tier?: TierName;
  mode?: ViewMode;
  reducedMotion?: boolean;
  /** render ONE frame at this clock and stop (headless pictures) */
  frozenTime?: number;
  /** the id of the clicked object, and where it was hit (scene coordinates, m) */
  onPick?(id: string, at: { x: number; y: number; z: number }): void;
  grips?: GripSet;
  onTier?(tier: TierName): void;
  /** the lowest tier is still slower than 50 ms: offer the drawing */
  onOfferFallback?(): void;
  /** a debug readout of the median frame time */
  onFrameMs?(ms: number): void;
}

export interface GlassLabHandle<S extends NumRecord> {
  setState(next: S): void;
  /** new values; the parts are built again only when `specs` is another array */
  setGrips(g: GripSet): void;
  setMode(mode: ViewMode): void;
  setPaused(p: boolean): void;
  setReducedMotion(r: boolean): void;
  /** ease the camera to a new position and target (0.9 s; a cut when motion is reduced or frozen) */
  flyTo(cam: { position: [number, number, number]; target: [number, number, number] }): void;
  snapshot(): string;
  tier(): TierName;
  renderOnce(t?: number): void;
  dispose(): void;
}

export function mountGlassLab<S extends NumRecord>(o: MountOptions<S>): GlassLabHandle<S> {
  const { THREE, OrbitControls, EffectComposer, RenderPass, GTAOPass, UnrealBloomPass, OutputPass, SMAAPass } = o.modules;
  let tierName: TierName = o.tier ?? tierForWidth(o.host.clientWidth || 1200);
  let tier = TIERS[tierName];
  let mode: ViewMode = o.mode ?? "augmented", modeFrom: ViewMode = mode, modeElapsed = 1e9;
  let reduced = o.reducedMotion === true, paused = false, disposed = false, hidden = false;
  let weights: ModeWeights = modeWeights(mode, 1);

  const renderer = new THREE.WebGLRenderer({ antialias: !tier.composer, powerPreference: "high-performance" });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  o.host.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";

  const scene = new THREE.Scene();
  const cam = o.camera ?? { position: [0.36, 0.09, 1.1] as [number, number, number], target: [0.02, -0.035, 0] as [number, number, number], fov: 21 };
  const camera = new THREE.PerspectiveCamera(cam.fov, 1, 0.05, cam.far ?? 20);
  const target = new THREE.Vector3(...cam.target);
  const basePos = new THREE.Vector3(...cam.position);
  camera.layers.enable(1);
  const aoCamera = camera.clone();
  aoCamera.layers.set(0);
  scene.add(camera);

  const room: Room = buildRoom(THREE, o.room);
  scene.add(room.group);
  room.captureEnvironment(renderer, scene);
  scene.background = new THREE.Color(0x101214);

  const sun = new THREE.DirectionalLight(0xfff4e6, 2.3);
  const lt = o.light ?? { position: [-1.25, 1.05, 1.15] as [number, number, number], target: [0, 0, 0] as [number, number, number], extent: 0.6 };
  sun.position.set(...lt.position); sun.target.position.set(...lt.target); scene.add(sun.target);
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.blurSamples = 16;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.002;
  Object.assign(sun.shadow.camera, { left: -lt.extent, right: lt.extent, top: lt.extent, bottom: -lt.extent, near: 0.3, far: Math.max(4, 2.2 * Math.hypot(...lt.position)) });
  scene.add(sun);

  // schematic backdrop: a plain light quad in front of the room (and the stand), faded in by the schematic weight
  const backdropMat = new THREE.MeshBasicMaterial({ color: 0xf1f0ec, transparent: true, opacity: 0, depthTest: false, depthWrite: false });
  backdropMat.color.setRGB(3.2, 3.2, 3.15);  // HDR white: after the output tone mapping it reads as near-white paper
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), backdropMat);
  backdrop.position.set(0, 0, -0.5); backdrop.layers.set(1); backdrop.renderOrder = -1; backdrop.frustumCulled = false;
  camera.add(backdrop);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  //  The page must scroll past the canvas (Vítor 12-13: "não faz scroll para
  //  baixo").  The plain wheel scrolls the page; Ctrl (or Cmd) + wheel zooms.
  //  OrbitControls calls preventDefault on the wheel only when enableZoom is
  //  true, so the flag is set per event, in the capture phase on the parent,
  //  before the controls' own listener on the canvas runs.  On a touch screen
  //  one finger scrolls the page and two fingers turn and zoom the view.
  controls.enableZoom = false;
  const zoomGate = (e: WheelEvent) => { controls.enableZoom = e.ctrlKey || e.metaKey; };
  const wheelHost = renderer.domElement.parentElement ?? renderer.domElement;
  wheelHost.addEventListener("wheel", zoomGate, { capture: true, passive: true });
  controls.touches = { ONE: null as unknown as number, TWO: THREE.TOUCH.DOLLY_ROTATE };
  renderer.domElement.style.touchAction = "pan-y";

  // ---------------------------------------------------------------- the built scene
  const schematicObjs: Array<{ obj: T.Object3D; fn?: (w: number) => void }> = [];
  const pickables = new Map<T.Object3D, string>();
  let built: KitScene<S> | null = null, materials: MaterialKit | null = null;
  let twinGeos: T.BufferGeometry[] = [];
  const toDispose: Array<{ dispose(): void }> = [];
  const added: T.Object3D[] = [];
  const tween = createTween(o.state, { reducedMotion: reduced });

  function buildScene(): void {
    materials = createMaterialKit(THREE, tier);
    const mats = materials;
    const kit: Kit = {
      THREE, scene, renderer, camera, tier, materials: mats, rng: makeRng(12345),
      ramp: (x) => new THREE.Color().setRGB(...rampRgb(x), THREE.SRGBColorSpace),
      see(obj, order) {
        obj.traverse((c) => { c.layers.set(1); (c as T.Mesh).renderOrder = order; });
        scene.add(obj); added.push(obj); return obj;
      },
      pool(g, m, n) { const p = createPool(THREE, g, m, n); toDispose.push(p); return p; },
      schematicTwin(mesh, opts = {}) {
        const tg = opts.geometry ?? mesh.geometry;
        const fill = new THREE.Mesh(tg, mats.schematicFill(opts.fill ?? 0xdbe4ea, opts.alpha ?? 0.85));
        fill.layers.set(1); fill.renderOrder = opts.order ?? 15; mesh.add(fill);
        if (opts.edges === false) { schematicObjs.push({ obj: fill }); return; }
        const edges = new THREE.EdgesGeometry(tg, opts.edgeAngle ?? 35);
        twinGeos.push(edges);
        const lines = new THREE.LineSegments(edges, mats.schematicLine());
        lines.layers.set(1); lines.renderOrder = (opts.order ?? 15) + 10; mesh.add(lines);
        schematicObjs.push({ obj: fill }, { obj: lines });
      },
      schematicOnly(obj, fn) {
        obj.traverse((c) => c.layers.set(1));
        schematicObjs.push({ obj, fn });
      },
      pickable(obj, id) { pickables.set(obj, id); },
    };
    built = o.build(kit);
    mats.setWeights(weights);
    applyWeights();
  }
  function disposeScene(): void {
    built?.dispose(); built = null;
    toDispose.splice(0).forEach((d) => d.dispose());
    twinGeos.forEach((g) => g.dispose()); twinGeos = [];
    materials?.all.forEach((m) => m.dispose()); materials = null;
    added.splice(0).forEach((a) => scene.remove(a));
    schematicObjs.length = 0; pickables.clear();
  }
  function applyWeights(): void {
    materials?.setWeights(weights);
    backdropMat.opacity = weights.schematic;
    if (aoPass) aoPass.blendIntensity = 1 - weights.schematic;
    if (bloomPass) bloomPass.strength = 0.3 * (1 - weights.schematic);
    for (const s of schematicObjs) { s.obj.visible = weights.schematic > 0.005; s.fn?.(weights.schematic); }
  }

  // ---------------------------------------------------------------- pipeline
  let composer: InstanceType<typeof EffectComposer> | null = null;
  let aoPass: InstanceType<typeof GTAOPass> | null = null;
  let bloomPass: InstanceType<typeof UnrealBloomPass> | null = null;
  let width = 1, height = 1;
  function pixelRatio(): number { return Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, tier.maxPixelRatio); }
  function buildPipeline(): void {
    composer?.dispose(); composer = null; aoPass = null; bloomPass = null;
    renderer.shadowMap.enabled = tier.shadows;
    sun.castShadow = tier.shadows;
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%";
    if (!tier.composer) return;
    const pr = pixelRatio();
    const rt = new THREE.WebGLRenderTarget(width * pr, height * pr, { type: THREE.HalfFloatType, samples: tier.msaa ? 4 : 0 });
    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(pr); composer.setSize(width, height);
    composer.addPass(new RenderPass(scene, camera));
    if (tier.gtao) {
      const g = new GTAOPass(scene, aoCamera, width, height);
      g.updateGtaoMaterial({ radius: 0.09, distanceExponent: 1, thickness: 1, scale: 1.15, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
      g.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 16 });
      composer.addPass(g); aoPass = g;
    }
    if (tier.bloom) { bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.3, 0.5, 1.25); composer.addPass(bloomPass); }
    composer.addPass(new OutputPass());
    composer.addPass(new SMAAPass(width * pr, height * pr));
    if (aoPass) aoPass.blendIntensity = 1 - weights.schematic;
    if (bloomPass) bloomPass.strength = 0.3 * (1 - weights.schematic);
  }
  function resize(): void {
    width = Math.max(1, o.host.clientWidth); height = Math.max(1, o.host.clientHeight);
    camera.aspect = width / height;
    // a narrow view stands back so the apparatus and its stand still fit
    placeCamera();
    buildPipeline();
  }
  function placeCamera(): void {
    const f = Math.max(1, (cam.minAspect ?? 0.85) / camera.aspect);
    camera.position.copy(target).addScaledVector(basePos.clone().sub(target), f);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    controls.target.copy(target);
    controls.update();
  }
  let flight: { p0: T.Vector3; t0: T.Vector3; p1: T.Vector3; t1: T.Vector3; k: number } | null = null;
  function stepFlight(dt: number): void {
    if (!flight) return;
    flight.k = Math.min(1, flight.k + (reduced || o.frozenTime !== undefined ? 1 : dt / 0.9));
    const e = flight.k * flight.k * (3 - 2 * flight.k);
    basePos.lerpVectors(flight.p0, flight.p1, e); target.lerpVectors(flight.t0, flight.t1, e);
    placeCamera();
    if (flight.k >= 1) flight = null;
  }

  // ---------------------------------------------------------------- frame loop
  const monitor = createStepDownMonitor(tierName);
  let clock = 0, last = 0, pending = false;
  let grips: Grips | null = null;
  function frame(t: number, dt: number): void {
    modeElapsed += dt;
    const w = modeWeights(mode, modeProgress(modeElapsed, reduced), modeFrom);
    if (w.augmented !== weights.augmented || w.schematic !== weights.schematic) { weights = w; applyWeights(); }
    stepFlight(dt);
    grips?.place(camera, width, height);
    const s = tween.step(dt) as S;
    built?.update(s, dt, t);
    aoCamera.projectionMatrix.copy(camera.projectionMatrix); aoCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    aoCamera.position.copy(camera.position); aoCamera.quaternion.copy(camera.quaternion); aoCamera.updateMatrixWorld();
    if (composer) composer.render(); else renderer.render(scene, camera);
  }
  function renderOnce(t?: number): void {
    if (disposed) return;
    frame(t ?? o.frozenTime ?? clock, 0);
  }
  function requestOne(): void {
    if (pending || disposed || !(reduced || paused || o.frozenTime !== undefined)) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; renderOnce(); });
  }
  function tick(ms: number): void {
    if (hidden || paused || disposed) return;
    const dt = last ? Math.min(0.1, (ms - last) / 1000) : 0;
    last = ms; clock += dt;
    frame(clock, dt);
    if (dt > 0) o.onFrameMs?.(dt * 1000);
    const d = dt > 0 ? monitor.push(dt * 1000) : null;
    if (d) {
      if (d.changed) { tierName = d.tier; tier = TIERS[tierName]; disposeScene(); buildPipeline(); buildScene(); o.onTier?.(tierName); }
      if (d.offerFallback) o.onOfferFallback?.();
    }
  }
  function startLoop(): void {
    renderer.setAnimationLoop(null);
    last = 0;
    if (!reduced && !paused && !hidden && o.frozenTime === undefined) renderer.setAnimationLoop(tick);
    else requestOne();
  }
  const onVis = () => { hidden = document.hidden; startLoop(); };
  document.addEventListener("visibilitychange", onVis);
  controls.addEventListener("change", () => {
    if (flight) { requestOne(); return; }
    // keep the flight's start where the user left the camera (undo the narrow-view standing back)
    const f = Math.max(1, (cam.minAspect ?? 0.85) / camera.aspect);
    target.copy(controls.target); basePos.copy(target).addScaledVector(camera.position.clone().sub(target), 1 / f);
    requestOne();
  });
  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { resize(); requestOne(); }) : null;
  ro?.observe(o.host);

  const raycaster = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const onClick = (e: MouseEvent) => {
    if (!o.onPick || pickables.size === 0) return;
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects([...pickables.keys()], true)[0];
    if (!hit) return;
    for (let n: T.Object3D | null = hit.object; n; n = n.parent) { const id = pickables.get(n); if (id) { o.onPick(id, { x: hit.point.x, y: hit.point.y, z: hit.point.z }); return; } }
  };
  renderer.domElement.addEventListener("click", onClick);

  let gripSpecs: GripSet["specs"] | null = null;
  //  other parts asked for while one is in the hand are put in place when it is let go
  let gripsWaiting: GripSet | null = null;
  function putGrips(g: GripSet): void {
    const focus = grips?.focused() ?? null;
    grips?.dispose(); gripSpecs = g.specs; gripsWaiting = null;
    grips = g.specs.length ? mountGrips({ THREE, scene, host: o.host, ...g, redraw: requestOne, released: () => { if (gripsWaiting) putGrips(gripsWaiting); } }) : null;
    if (focus) grips?.focus(focus);
  }

  resize();
  buildScene();
  if (o.grips) putGrips(o.grips);
  startLoop();

  return {
    setState(next) { tween.retarget(next); requestOne(); },
    setGrips(g) { if (g.specs === gripSpecs) { gripsWaiting = null; grips?.setValues(g.values); } else if (grips?.held()) gripsWaiting = g; else { putGrips(g); requestOne(); } },
    setMode(m) {
      if (m === mode) return;
      modeFrom = mode; mode = m; modeElapsed = 0;
      if (reduced) { weights = modeWeights(mode, 1); applyWeights(); }
      requestOne();
    },
    flyTo(cam) {
      // the user may have orbited: start from where the camera is now, expressed at the unscaled distance
      flight = { p0: basePos.clone(), t0: target.clone(), p1: new THREE.Vector3(...cam.position), t1: new THREE.Vector3(...cam.target), k: 0 };
      if (paused || reduced || o.frozenTime !== undefined) { stepFlight(1); renderOnce(); } else requestOne();
    },
    setPaused(p) { paused = p; startLoop(); },
    setReducedMotion(r) { reduced = r; startLoop(); },
    snapshot() { renderOnce(); return renderer.domElement.toDataURL("image/png"); },
    tier: () => tierName,
    renderOnce,
    dispose() {
      disposed = true;
      renderer.setAnimationLoop(null);
      document.removeEventListener("visibilitychange", onVis);
      ro?.disconnect();
      renderer.domElement.removeEventListener("click", onClick);
      wheelHost.removeEventListener("wheel", zoomGate, { capture: true });
      controls.dispose();
      grips?.dispose();
      disposeScene();
      room.dispose();
      composer?.dispose();
      backdrop.geometry.dispose(); backdropMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
