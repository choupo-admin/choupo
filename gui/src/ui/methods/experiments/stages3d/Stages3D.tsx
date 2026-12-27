// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Stages3D (C1004 S3): a turbine or a compressor in a glass cut-away, stage by
 *  stage.  A horizontal casing with its upper half cut away, a rotor drum on a
 *  shaft, one fixed row (stator) and one moving row (rotor) per stage, the gas
 *  segment of each stage tinted by the engine's outlet temperature, a dial and
 *  a thermometer over the stations, and (intercooled compressor) a cooler
 *  between two stages.  Every reading is a row of a recorded run
 *  (stagesScene.ts); the blades, the taper and the speed are DRAWN.  Reusable
 *  by a chapter with another chain of machines: the layer is rebuilt from the
 *  stage count, the direction and the cooler flag.  Without WebGL2 the
 *  consumer's fallback (the SVG strip) is shown instead.
 */
import { useMemo, type ReactNode } from "react";
import type * as T from "three";
import { SceneLayout } from "../SceneLayout.js";
import type { GripSet } from "../../../glassLab/grips.js";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import { buildDial, buildTag, buildThermometer, buildTintBody, declutterTags, makeParts, paintSolid } from "../glass3dParts.js";
import { temperatureScale } from "../sceneKit.js";
import {
  BANNER, DROPS, MAX_STAGES, P_LOG_BAR, P_LOG_TICKS, P_MAX_BAR, STAGES_DRAW as D, T_SCALE, bannerOf, casingRadius, casingSections, dropCount, dropStretch, exchangerPlacement, firstWetStage, gaugeAngle, gaugeAngleLog, layout, rampRgb,
  slotKey, stationOf, stationTag, stationsShown, thermoFraction, tintPosition, type CardRow, type StagesSceneState,
} from "./stagesScene.js";

export { BANNER };
const SILENT = (): Record<string, never> => ({});
export const STAGES_ROOM: RoomOptions = { benchY: 0, height: 2.0, bench: "light" };
export const STAGES_CAMERA = { position: [0.0, 0.8, 1.13] as [number, number, number], target: [0, 0.35, 0] as [number, number, number], fov: 40, far: 30, minAspect: 1.85 };
export const STAGES_LIGHT = { position: [-1.0, 1.4, 1.7] as [number, number, number], target: [0, 0.15, 0] as [number, number, number], extent: 1.1 };

interface Layer { set(s: StagesSceneState, t: number): void; dispose(): void }

/** The drawing for one stage count, direction, cooler flag, fluid and set of stations; rebuilt when one of them changes. */
function makeLayer(kit: Kit, n: number, down: boolean, cooled: boolean, steam: boolean, stations: number[]): Layer {
  const { THREE: T3, materials: M } = kit;
  const tracked: T.Object3D[] = [];
  const wrapped: Kit = { ...kit, see: (o, order) => { tracked.push(o); return kit.see(o, order); } };
  const P = makeParts(wrapped, { overlay: true });
  const steel = M.steel();
  const AX = D.axisY, v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const { stages, coolers } = layout(n, cooled);
  const x0 = -D.len / 2;
  const R = (x: number) => casingRadius(x, down);
  const pickId = (k: number) => `stage-${k}`;

  //  glass casing, upper half cut away, one section per stretch between coolers: an intercooler is OUTSIDE the machine
  for (const [sa, sb] of casingSections(n, cooled)) {
    const xs = [sa, ...stages.flatMap(([a, b]) => [a, b]).filter((x) => x > sa && x < sb), sb];
    const outer = xs.map((x) => v2(R(x) + D.wall, x)), inner = xs.map((x) => v2(R(x), x)).reverse();
    const wall = kit.see(new T3.Mesh(P.keep(new T3.LatheGeometry([...outer, ...inner, outer[0]!], 64, 0, Math.PI)), M.glassSkin("wall")), 10);
    wall.rotation.z = -Math.PI / 2; wall.position.y = AX; wall.castShadow = false; tracked.push(wall); kit.pickable(wall, "casing");
    //  the edges of the cut casing and its end flanges, drawn solid so that the glass can be seen on a light bench
    const rim = P.keep(new T3.MeshStandardMaterial({ color: 0x3d4650, roughness: 0.5, metalness: 0.2 }));
    const rod = (a: T.Vector3, b: T.Vector3) => {
      const o = P.mesh(new T3.CylinderGeometry(0.004, 0.004, a.distanceTo(b), 10), rim);
      o.position.copy(a).add(b).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), b.clone().sub(a).normalize()); P.addOpaque(o);
    };
    for (const z of [-1, 1]) for (let i = 0; i + 1 < xs.length; i++) rod(new T3.Vector3(xs[i]!, AX, z * (R(xs[i]!) + D.wall)), new T3.Vector3(xs[i + 1]!, AX, z * (R(xs[i + 1]!) + D.wall)));
    for (const x of [sa, sb]) {
      const flange = P.mesh(new T3.TorusGeometry(R(x) + D.wall, 0.005, 10, 48, Math.PI), rim, x, AX, 0);
      flange.rotation.order = "YXZ"; flange.rotation.y = Math.PI / 2; flange.rotation.x = 0; flange.rotation.z = Math.PI; P.addOpaque(flange);
    }
  }

  //  rotor drum, shaft stubs, bearing pedestals
  const alongX = (g: T.BufferGeometry, m: T.Material, x: number) => { const o = P.mesh(g, m, x, AX, 0); o.rotation.z = Math.PI / 2; return P.addOpaque(o); };
  alongX(new T3.CylinderGeometry(D.hubR, D.hubR, D.len, 32), steel, 0);
  for (const sx of [-1, 1]) {
    alongX(new T3.CylinderGeometry(0.008, 0.008, 0.12, 20), steel, sx * (D.len / 2 + 0.06));
    P.addOpaque(P.mesh(new T3.BoxGeometry(0.035, AX - 0.012, 0.05), steel, sx * (D.len / 2 + 0.03), (AX - 0.012) / 2, 0));
  }

  //  gas segments (lower half), each tinted by its own state; the inlet duct and, when cooled, the cooler gaps
  const mats: ReturnType<typeof buildTintBody>[] = [];
  const gasBody = (a: number, b: number, id: string | null) => {
    const body = buildTintBody(kit, P, 0.95); mats.push(body);
    const ra = R(a) - 0.0006, rb = R(b) - 0.0006;
    const prof = [v2(ra, a), v2(rb, b), v2(D.hubR, b), v2(D.hubR, a), v2(ra, a)];
    const mesh = new T3.Mesh(P.keep(new T3.LatheGeometry(prof, 48, 0, Math.PI)), body.material);
    body.material.side = T3.DoubleSide;
    mesh.rotation.z = -Math.PI / 2; mesh.position.y = AX; kit.see(mesh, 3); tracked.push(mesh);
    if (id) kit.pickable(mesh, id);
    return mats.length - 1;
  };
  const stageMat = stages.map(([a, b], i) => gasBody(a, b, pickId(i + 1)));
  //  the exchanger of each cooler stands beside the machine; two pipes leave section k and re-enter section k+1
  const pipeMat = () => P.keep(new T3.MeshStandardMaterial({ color: 0x888888, roughness: 0.35, metalness: 0.3 }));
  const pipes: { m: T.MeshStandardMaterial; at: "out" | "in"; k: number }[] = [];
  const exMat: { m: ReturnType<typeof buildTintBody>; k: number }[] = [];
  coolers.forEach(([a, b], k) => {
    const ex = exchangerPlacement(a, b), yp = AX - 0.05;
    const shell = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(ex.r, ex.r, ex.len, 32)), M.glassSkin("wall")), 10);
    shell.rotation.z = Math.PI / 2; shell.position.set(ex.x, ex.y, ex.z); shell.castShadow = false; tracked.push(shell);
    const gm = buildTintBody(kit, P, 0.9); exMat.push({ m: gm, k });
    const body = new T3.Mesh(P.keep(new T3.CylinderGeometry(ex.r - 0.003, ex.r - 0.003, ex.len - 0.01, 32)), gm.material);
    body.rotation.z = Math.PI / 2; body.position.set(ex.x, ex.y, ex.z); kit.see(body, 3); tracked.push(body);
    for (const sx of [-1, 1]) {
      const cap = P.mesh(new T3.CylinderGeometry(ex.r + 0.004, ex.r + 0.004, 0.008, 32), steel, ex.x + sx * ex.len / 2, ex.y, ex.z); cap.rotation.z = Math.PI / 2; P.addOpaque(cap);
    }
    for (const [at, x] of [["out", a - 0.008], ["in", b + 0.008]] as const) {
      const m = pipeMat(); pipes.push({ m, at, k: k + 1 });
      const len = ex.z - 0.0, pipe = P.mesh(new T3.CylinderGeometry(0.006, 0.006, len, 16), m, x, yp, len / 2); pipe.rotation.x = Math.PI / 2; P.addOpaque(pipe);
      const riser = P.mesh(new T3.CylinderGeometry(0.006, 0.006, Math.abs(yp - ex.y) + 0.006, 16), m, x, (yp + ex.y) / 2, ex.z); P.addOpaque(riser);
    }
  });

  //  blade rows: a stator (fixed, darker) and a rotor (turning) in every stage
  const bladeGeo = P.keep(new T3.BoxGeometry(D.rowThick, 1, 0.014));
  const statorMat = P.keep(new T3.MeshStandardMaterial({ color: 0x59636e, roughness: 0.45, metalness: 0.8 }));
  const rotor = new T3.Group(); rotor.position.y = AX;
  const dummy = new T3.Object3D(), q = new T3.Quaternion(), ax = new T3.Vector3(1, 0, 0);
  const row = (x: number, isRotor: boolean) => {
    const h = Math.max(0.004, R(x) - 0.002 - D.hubR), im = new T3.InstancedMesh(bladeGeo, isRotor ? steel : statorMat, D.blades);
    for (let i = 0; i < D.blades; i++) {
      const a = (i / D.blades) * 2 * Math.PI, rm = D.hubR + h / 2;
      q.setFromAxisAngle(ax, a); dummy.position.set(x, rm * Math.cos(a), rm * Math.sin(a)); dummy.quaternion.copy(q); dummy.scale.set(1, h, 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    im.castShadow = true; im.receiveShadow = true;
    if (isRotor) rotor.add(im); else { im.position.y = AX; P.addOpaque(im); }
  };
  for (const [a, b] of stages) { row(a + 0.3 * (b - a), false); row(a + 0.7 * (b - a), true); }
  P.addOpaque(rotor);  //  added with its rows, so that the blades stay drawn in the schematic view

  //  instruments over the stations: a thermometer dips into the gas, a dial sits above it
  const thermo = { lo: T_SCALE.lo, hi: T_SCALE.hi, step: 50, major: 250, len: D.thermoLen };
  const xOf = (i: number) => (i === 0 ? x0 : stages[i - 1]![1]);
  //  the dial and the label of a station stand a little downstream of it; the feed's stand clear of the next dial
  const dialX = (i: number): number => {
    const at = (k: number) => xOf(k) + (k === 0 ? 0.03 : -0.03) + 0.04;
    return i === 0 ? Math.min(x0 + 0.01, at(stations[1]!) - 0.13) : at(i);
  };
  const setters = stations.map((i) => {
    const x = xOf(i) + (i === 0 ? 0.03 : -0.03), top = AX + R(xOf(i)) + D.wall;
    const t = buildThermometer(wrapped, P, { x, bulbY: AX, foot: false, id: `thermometer-${i}`, ...thermo });
    const p = buildDial(wrapped, P, { x: dialX(i), y: AX + D.dialLift, r: D.dialR, unit: "bar", caption: i === 0 ? "feed" : `stage ${i} out`,
      ...(steam ? { max: P_LOG_BAR.hi, minor: 1, major: 1, ticks: P_LOG_TICKS, angleOf: gaugeAngleLog } : { max: P_MAX_BAR, minor: 1, major: 5, angleOf: gaugeAngle }), id: `gauge-${i}`, stemFromY: top });
    const tag = buildTag(wrapped, P, { x: dialX(i), y: AX + D.dialLift + D.dialR + 0.05, fov: STAGES_CAMERA.fov });
    return { i, t, p, tag };
  });

  //  steam: drops in the wet stages (ILLUSTRATIVE in number, size and motion) and a label under the stage where they begin
  const drops = steam ? kit.pool(P.keep(new T3.SphereGeometry(DROPS.r, 10, 8)), P.keep(new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, toneMapped: false })), DROPS.max) : null;
  if (drops) { kit.see(drops.mesh, 5); tracked.push(drops.mesh); }
  const seeds = steam ? Array.from({ length: DROPS.max }, () => ({ u: kit.rng(), r: kit.rng(), a: kit.rng() })) : [];
  const onset = steam ? buildTag(wrapped, P, { x: 0, y: 0, z: 0.05, rank: 2, fov: STAGES_CAMERA.fov }) : null;
  const drawDrops = (s: StagesSceneState, t: number) => {
    if (!drops) return;
    let i = 0;
    stages.forEach(([a, b], k) => {
      const [u0, u1] = dropStretch(s, k + 1), m = dropCount(s, k + 1);
      for (let j = 0; j < m && i < DROPS.max; j++, i++) {
        const q0 = seeds[i]!, x = a + (b - a) * (u0 + (u1 - u0) * ((q0.u + 0.06 * t) % 1)), hub = D.hubR + DROPS.r, r = hub + (R(x) - DROPS.r - hub) * Math.sqrt(q0.r), phi = Math.PI * q0.a;
        drops.set(i, x, AX - r * Math.sin(phi), r * Math.cos(phi), 1, 1, 1);
      }
    });
    drops.setCount(i); drops.flush();
    const k = firstWetStage(s);
    //  a machine that stays dry sends the label out of the picture, where `declutterTags` leaves it out
    const xo = k > 0 ? (stages[k - 1]![0] + stages[k - 1]![1]) / 2 : 99;
    onset!.sprite.position.set(xo, AX - R(xo) - 0.045, 0.05);
    if (k > 0) onset!.set(`first drops: stage ${k}`);
  };

  const ramp = (x: number) => { const [r, g, b] = rampRgb(x); return new T3.Color().setRGB(r / 255, g / 255, b / 255, T3.SRGBColorSpace); };
  const tint = (m: ReturnType<typeof buildTintBody>, Tk: number, s: StagesSceneState) => m.set(ramp(tintPosition(Tk, s.tLo!, s.tHi!)));
  return {
    set(s, t) {
      stages.forEach((_, k) => tint(mats[stageMat[k]!]!, s[slotKey("To", k + 1)]!, s));
      exMat.forEach(({ m, k }) => tint(m, s[slotKey("Ti", k + 2)]!, s));
      //  pipe out: the outlet of stage k; pipe in: the cooler's outlet, the inlet of stage k + 1
      for (const { m, at, k } of pipes) paintSolid(m, ramp(tintPosition(s[slotKey(at === "out" ? "To" : "Ti", at === "out" ? k : k + 1)]!, s.tLo!, s.tHi!)));
      M.setWeights(M.weights());
      for (const { i, t: th, p, tag } of setters) { const st = stationOf(s, i); th(thermoFraction(st.T)); p(st.P / 1e5); tag.set(stationTag(s, i)); }
      drawDrops(s, t);
      declutterTags(kit, P);
      rotor.rotation.x = t * 1.2;  //  ILLUSTRATIVE speed
    },
    dispose() {
      tracked.forEach((o) => kit.scene.remove(o));
      drops?.dispose();
      P.objs.forEach((o) => kit.scene.remove(o));
      P.disposables.forEach((d) => d.dispose());
    },
  };
}

export function buildStages(kit: Kit): KitScene<StagesSceneState> {
  let layer: Layer | null = null, key = "";
  return {
    update(s, _dt, t) {
      const n = Math.max(1, Math.min(MAX_STAGES, Math.round(s.n!))), down = s.down! > 0.5, cooled = s.cooled! > 0.5, steam = s.steam! > 0.5, sel = Math.round(s.sel!);
      const stations = stationsShown(n, sel), k = `${n}|${down}|${cooled}|${steam}|${stations.join(",")}`;
      if (k !== key) { layer?.dispose(); layer = makeLayer(kit, n, down, cooled, steam, stations); key = k; }
      layer!.set(s, t);
    },
    dispose() { layer?.dispose(); layer = null; },
  };
}

export interface Stages3DProps {
  /** the parts the reader operates (C1022) */
  grips?: GripSet;
  state: StagesSceneState;
  /** the card of the picked stage (rows of the run) */
  card: CardRow[];
  title: string;
  onPick?(stage: number): void;
  fallback: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

export default function Stages3D(p: Stages3DProps) {
  const build = useMemo(() => buildStages, []);
  const onPick = (id: string) => { const m = /^stage-(\d+)$/.exec(id); if (m && p.onPick) p.onPick(Number(m[1])); };
  return (
    <SceneLayout id="stages" build={build} state={p.state} room={STAGES_ROOM} camera={STAGES_CAMERA} light={STAGES_LIGHT} soundMap={SILENT}
      title={p.title} rows={p.card} hint="click a gas segment to pick its stage" banner={bannerOf(p.state)} below
      scales={[temperatureScale(p.state.tLo!, p.state.tHi!, 5)]}
      onPick={onPick} grips={p.grips} fallback={p.fallback} height={p.height} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} />
  );
}
