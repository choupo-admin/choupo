// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  VaporVolume3D (C1010): the suction line of a refrigerator on water beside that of one on ammonia, for the same cold, at ONE
 *  drawing scale: each pipe at its diameter for the same vapour speed, and a glass box that holds the vapour of one second.
 *  The heat pump scene draws its pipes for the eye; this one draws only what the comparison is about.  Diameters and edges
 *  come from coldWaterGlassFacts.ts (recorded engine rows and the page's arithmetic); the lengths of the pipes and the beads
 *  are drawn.  The beads of both pipes move at one speed, because the speed is the same.  The schematic view and a browser
 *  without WebGL2 show the flat drawing given by the page.
 */
import type { ReactNode } from "react";
import type * as T from "three";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import { VAPOR_BANNER, VV_DRAW as D, lengthText, volumeText, type VaporState } from "../../coldWaterGlassFacts.js";
import { buildTag, buildTintBody, declutterTags, makeParts } from "../glass3dParts.js";
import { SceneLayout } from "../SceneLayout.js";

const SILENT = (): Record<string, never> => ({});
const CAMERA = { position: [-0.23, 0.5, 1.5] as [number, number, number], target: [0.05, 0.2, 0] as [number, number, number], fov: 28, far: 30, minAspect: 1.75 };

export function buildVaporVolume(kit: Kit): KitScene<VaporState> {
  const { THREE: T3, materials: M } = kit;
  const P = makeParts(kit), S = 1 / D.scale;
  const water = new T3.Color(0x2b7bd6), ammonia = new T3.Color(0x2f9e6e);
  const tints = [buildTintBody(kit, P, 0.45), buildTintBody(kit, P, 0.75)] as const;
  const unitPipe = P.keep(new T3.CylinderGeometry(1, 1, 1, 48, 1, true)), unitCore = P.keep(new T3.CylinderGeometry(1, 1, 1, 48));
  const unitBox = P.keep(new T3.BoxGeometry(1, 1, 1)), rim = P.keep(new T3.TorusGeometry(1, 0.03, 10, 64));
  const edges = P.keep(new T3.EdgesGeometry(unitBox)), line = P.keep(new T3.LineBasicMaterial({ color: 0x1b2430 }));
  const seen: T.Object3D[] = [];
  const see = <O extends T.Object3D>(o: O, order: number): O => { kit.see(o, order); seen.push(o); return o; };
  //  one line: the pipe, its open mouth, the box of one second
  const suction = (which: 0 | 1, p: { x0: number; len: number }) => {
    const shell = see(new T3.Mesh(unitPipe, M.glassSkin("wall")), 10), core = see(new T3.Mesh(unitCore, tints[which].material), 3);
    const box = see(new T3.Mesh(unitBox, M.glassSkin("wall")), 10), gas = see(new T3.Mesh(unitBox, tints[which].material), 3);
    const frame = new T3.LineSegments(edges, line); P.addOpaque(frame);
    const mouth = P.addOpaque(P.mesh(new T3.BufferGeometry(), M.steel())); mouth.geometry = rim; mouth.rotation.y = Math.PI / 2;
    shell.rotation.z = core.rotation.z = Math.PI / 2;
    return (d: number, edge: number) => {
      const r = (d * S) / 2, e = edge * S, x1 = p.x0 + p.len, y = e / 2;
      for (const o of [shell, core]) { o.position.set(p.x0 + p.len / 2, y, 0); o.scale.set(o === core ? r * 0.97 : r, p.len, o === core ? r * 0.97 : r); }
      mouth.position.set(p.x0, y, 0); mouth.scale.set(r, r, Math.min(r, 0.03));
      for (const o of [box, gas, frame]) { o.position.set(x1 + e / 2, y, 0); o.scale.setScalar(o === gas ? e * 0.98 : e); }
    };
  };
  const setW = suction(0, D.waterPipe), setA = suction(1, D.ammoniaPipe);
  //  the ruler: one meter, ten bands
  const h = (D.ruler * S) / 10, dark = P.keep(new T3.MeshBasicMaterial({ color: 0x1b2430 })), light = P.keep(new T3.MeshBasicMaterial({ color: 0xffffff }));
  for (let i = 0; i < 10; i++) P.addOpaque(P.mesh(new T3.BoxGeometry(0.012, h, 0.012), i % 2 ? light : dark, 0.215, h * (i + 0.5), 0.05));
  const bead = P.keep(new T3.IcosahedronGeometry(1, kit.tier.bubbleDetail)), beads = kit.pool(bead, M.bubble(), 24); see(beads.mesh, 4);
  const seeds = Array.from({ length: 24 }, () => ({ u: kit.rng(), a: kit.rng() * 2 * Math.PI, q: Math.sqrt(kit.rng()) * 0.8 }));
  //  a narrow picture keeps the volumes first, then the pipes, then the ruler's word
  const tag = (rank: number) => buildTag(kit, P, { x: 0, y: 0, z: 0.05, fov: CAMERA.fov, px: 13, rank });
  const boxW = tag(5), boxA = tag(4), pipeW = tag(3), pipeA = tag(3), meter = tag(2);
  return {
    update(s, _dt, t) {
      tints[0].set(water); tints[1].set(ammonia); M.setWeights(M.weights());
      setW(s.dW, s.eW); setA(s.dA, s.eA);
      let k = 0;
      seeds.forEach((q, i) => {
        const [p, d, e] = i < 18 ? [D.waterPipe, s.dW, s.eW] as const : [D.ammoniaPipe, s.dA, s.eA] as const;
        const r = (d * S) / 2, x = ((q.u * p.len + t * 0.12) % p.len) + p.x0, b = Math.min(0.006, r * 0.35);
        beads.set(k++, x, (e * S) / 2 + r * q.q * Math.sin(q.a), r * q.q * Math.cos(q.a), b, b, b);
      });
      beads.setCount(k); beads.flush();
      const xW = D.waterPipe.x0 + D.waterPipe.len + (s.eW * S) / 2, xA = D.ammoniaPipe.x0 + D.ammoniaPipe.len + (s.eA * S) / 2;
      //  a label has a fixed height on screen, so it is lifted by its own half: in a small picture it covered the ammonia box
      const above = (q: ReturnType<typeof buildTag>, x: number, top: number): void => {
        q.sprite.position.set(x, top, 0.05);
        q.sprite.position.y += 0.02 + 0.5 * q.sprite.scale.y * kit.camera.position.distanceTo(q.sprite.position);
      };
      boxW.set(`water\n${volumeText(s.VW)}\nin one second`); above(boxW, xW, s.eW * S);
      boxA.set(`ammonia\n${volumeText(s.VA)}\nin one second`); above(boxA, xA - 0.02, s.eA * S);
      pipeW.sprite.position.set(D.waterPipe.x0 + D.waterPipe.len / 2, (s.eW * S) / 2 - (s.dW * S) / 2 - 0.05, 0.05); pipeW.set(`pipe\n${lengthText(s.dW)}`);
      pipeA.sprite.position.set(D.ammoniaPipe.x0 + D.ammoniaPipe.len / 2, -0.045, 0.1); pipeA.set(`pipe ${lengthText(s.dA)}`);
      meter.set("1 m"); above(meter, 0.215, D.ruler * S - 0.01);
      declutterTags(kit, P);
    },
    dispose() {
      seen.forEach((o) => kit.scene.remove(o)); P.objs.forEach((o) => kit.scene.remove(o));
      beads.dispose(); P.disposables.forEach((d) => d.dispose());
    },
  };
}

export default function VaporVolume3D(p: { state: VaporState; title: string; rows: { label: string; value: string }[]; cardExtra?: ReactNode; drawing: ReactNode; mode?: ViewMode; tier?: TierName; frozenTime?: number }): JSX.Element {
  return (
    <SceneLayout id="vapor-volume" build={buildVaporVolume} state={p.state} room={{ benchY: 0, height: 2.2, bench: "light" }} camera={CAMERA}
      light={{ position: [-1.0, 1.6, 1.8], target: [0, 0.2, 0], extent: 1.0 }} soundMap={SILENT} title={p.title} rows={p.rows} below cardExtra={p.cardExtra}
      banner={VAPOR_BANNER} fallback={p.drawing} drawing={p.drawing} height={460} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} />
  );
}
