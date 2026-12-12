// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Demo scene of the glass lab kit: ONE sieve plate in a borosilicate column
 *  section (Oldershaw style: a perforated glass plate, a glass downcomer tube
 *  whose lip is the weir).  Built only from kit pieces; it knows nothing of a
 *  column model.  Not wired into any tool or route.  Everything here is
 *  ILLUSTRATIVE: the froth, the bubbles and the ripples are drawn, not
 *  computed; the state numbers are the only inputs.
 *
 *  state: x     light-key mole fraction of the liquid on the plate, 0 to 1
 *         froth froth layer height above the plate, m
 *         boil  bubble activity, 0 to 1 (the share of the bubble pool drawn)
 */
import type * as T from "three";
import type { Kit, KitScene } from "./mountGlassLab.js";
import type { RoomOptions } from "./room.js";

export interface PlateState extends Record<string, number> { x: number; froth: number; boil: number }

export const PLATE_DEMO = {
  benchY: -0.275, ro: 0.055, ri: 0.05, yBot: -0.2, yTop: 0.15, plateY: -0.03, dcX: 0.031,
  plateT: 0.004, weir: 0.022, rDc: 0.0075,
} as const;

export const PLATE_ROOM: RoomOptions = {
  benchY: PLATE_DEMO.benchY,
  stand: { outerRadius: PLATE_DEMO.ro, clampYs: [0.108, -0.172] },
};

export const PLATE_CAMERA = { position: [0.36, 0.09, 1.1] as [number, number, number], target: [0.02, -0.035, 0] as [number, number, number], fov: 21 };

export const PLATE_STATE: PlateState = { x: 0.6, froth: 0.05, boil: 1 };

export function buildDemoPlate(kit: Kit): KitScene<PlateState> {
  const { THREE, materials: M } = kit;
  const D = PLATE_DEMO;
  const rng = kit.rng;
  const v2 = (r: number, y: number) => new THREE.Vector2(r, y);
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);

  // wall: one lathe with a real 5 mm thickness, buttress ends
  const wallPts = [v2(D.ri, D.yBot), v2(D.ri, D.yTop),
    v2(D.ro + 0.006, D.yTop), v2(D.ro + 0.007, D.yTop - 0.004), v2(D.ro + 0.006, D.yTop - 0.012), v2(D.ro + 0.001, D.yTop - 0.022), v2(D.ro, D.yTop - 0.03),
    v2(D.ro, D.yBot + 0.03), v2(D.ro + 0.001, D.yBot + 0.022), v2(D.ro + 0.006, D.yBot + 0.012), v2(D.ro + 0.007, D.yBot + 0.004), v2(D.ro + 0.006, D.yBot), v2(D.ri, D.yBot)];
  const wall = kit.see(new THREE.Mesh(keep(new THREE.LatheGeometry(wallPts, 96)), M.glassSkin("wall")), 10);
  const wallTwin = keep(new THREE.LatheGeometry(wallPts, 8));
  kit.schematicTwin(wall, { fill: 0xe6edf2, alpha: 0.2, order: 12, edgeAngle: 10, geometry: wallTwin });
  const ground = M.groundGlass();
  for (const y of [D.yTop + 0.0002, D.yBot - 0.0002]) {
    const e = new THREE.Mesh(keep(new THREE.RingGeometry(D.ri, D.ro + 0.006, 96)), ground);
    e.rotation.x = -Math.PI / 2; e.position.y = y; kit.see(e, 11);
  }

  // plate with real holes
  const holes: Array<[number, number, number]> = [];
  const pitch = 0.0082;
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const x = (i + (j & 1) * 0.5) * pitch, z = j * pitch * 0.866;
    if (Math.hypot(x, z) > D.ri - 0.006) continue;
    if (Math.hypot(x - D.dcX, z) < D.rDc + 0.006) continue;
    if (Math.hypot(x + D.dcX, z) < D.rDc + 0.007) continue;
    holes.push([x, z, 0.0013]);
  }
  const shape = new THREE.Shape(); shape.absarc(0, 0, D.ri - 0.0004, 0, Math.PI * 2);
  for (const [x, z, r] of [...holes, [D.dcX, 0, D.rDc] as [number, number, number]]) {
    const h = new THREE.Path(); h.absarc(x, z, r, 0, Math.PI * 2, true); shape.holes.push(h);
  }
  const pg = keep(new THREE.ExtrudeGeometry(shape, { depth: D.plateT, bevelEnabled: false, curveSegments: kit.tier.name === "low" ? 8 : 14 }));
  pg.rotateX(Math.PI / 2);
  const plate = new THREE.Mesh(pg, M.glassSkin("plate"));
  plate.position.y = D.plateY; plate.scale.z = -1; plate.castShadow = true;
  kit.see(plate, 1);
  kit.schematicTwin(plate, { fill: 0x9fb4c4, alpha: 0.9, order: 16, edgeAngle: 60 });
  kit.pickable(plate, "plate");

  // downcomer tubes: the lip of the outgoing one is the weir; one arrives from above
  const tubeMat = M.glassSkin("tube");
  const tube = (x: number, yA: number, yB: number) => {
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(D.rDc, D.rDc, yA - yB, 32, 1, true)), tubeMat);
    m.position.set(x, (yA + yB) / 2, 0); kit.see(m, 2);
    kit.schematicTwin(m, { fill: 0xb7c5d0, alpha: 0.9, order: 17, edgeAngle: 20, geometry: keep(new THREE.CylinderGeometry(D.rDc, D.rDc, yA - yB, 12, 1, true)) });
  };
  tube(D.dcX, D.plateY + D.weir, D.yBot + 0.004);
  tube(-D.dcX, D.yTop - 0.004, D.plateY + 0.01);

  // liquid: the ONE transmissive layer; a meniscus climbs the wall
  const R = D.ri - 0.0006, lp: T.Vector2[] = [v2(0, 0.0003), v2(R, 0.0003)];
  for (let i = 0; i <= 8; i++) { const s = i / 8; lp.push(v2(R - 0.006 * s, D.weir + 0.0035 * Math.pow(1 - s, 2.6))); }
  for (let i = 1; i <= 10; i++) lp.push(v2((R - 0.006) * (1 - i / 10), D.weir));
  const lg = keep(new THREE.LatheGeometry(lp, 72));
  const liqMat = M.liquid({ tint: kit.ramp(PLATE_STATE.x) });
  const liq = new THREE.Mesh(lg, liqMat);
  liq.position.y = D.plateY; kit.see(liq, 3);
  kit.schematicTwin(liq, { fill: 0x8fc3e8, alpha: 0.45, order: 14, edgeAngle: 40 });
  const base = lg.attributes.position!.array.slice() as Float32Array;
  const men = new THREE.Mesh(keep(new THREE.TorusGeometry(R - 0.0008, 0.0008, 8, 96)), M.glassSkin("meniscus"));
  men.rotation.x = Math.PI / 2; men.position.y = D.plateY + D.weir + 0.0012; kit.see(men, 6);

  // a PTFE collar under the section: the column stands on something
  const ptfe = M.ptfe();
  const collar = new THREE.Mesh(keep(new THREE.CylinderGeometry(D.ro + 0.012, D.ro + 0.012, 0.012, 48)), ptfe);
  collar.position.y = D.yBot - 0.006; collar.castShadow = true; kit.scene.add(collar);
  const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.03, 0.036, D.yBot - 0.012 - D.benchY - 0.014, 32)), ptfe);
  post.position.y = (D.yBot - 0.012 + D.benchY + 0.014) / 2; post.castShadow = true; kit.scene.add(post);

  // bubbles in the liquid and froth above it: one pool each, see-through
  const NB = Math.floor(kit.tier.instances * 0.168), NF = Math.floor(kit.tier.instances * 0.68);
  const sphere = keep(new THREE.IcosahedronGeometry(1, kit.tier.bubbleDetail));
  const bubbles = kit.pool(sphere, M.bubble(), NB), froth = kit.pool(sphere, M.froth(), NF);
  kit.see(bubbles.mesh, 4); kit.see(froth.mesh, 5);
  froth.mesh.castShadow = kit.tier.shadows;
  const bub = Array.from({ length: NB }, (_, i) => {
    const h = holes[i % holes.length]!;
    return { x: h[0], z: h[1], ph: rng(), v: 0.1 + 0.07 * rng(), w: rng() * 6.28, s: 0.75 + 0.5 * rng() };
  });
  const fro: Array<{ x: number; z: number; u: number; r: number; w: number; f: number }> = [];
  while (fro.length < NF) {
    const a = rng() * 6.283, r = (D.ri - 0.003) * Math.sqrt(rng()), x = r * Math.cos(a), z = r * Math.sin(a);
    if (Math.hypot(x - D.dcX, z) < D.rDc + 0.002) continue;
    const u = Math.pow(rng(), 1.5);
    fro.push({ x, z, u, r: 0.0013 + 0.0016 * rng() + 0.0014 * u, w: rng() * 6.28, f: 2 + 5 * rng() });
  }
  const y0 = D.plateY;

  return {
    update(s, _dt, t) {
      const tint = liqMat.userData.tint as T.Color;
      tint.copy(kit.ramp(s.x));
      materialsRefresh();
      bubbles.setCount(Math.round(NB * Math.min(1, Math.max(0, s.boil))));
      for (let i = 0; i < NB; i++) {
        const p = bub[i]!, fr = (p.ph + t * p.v / D.weir) % 1, r = (0.0011 + 0.0016 * fr) * p.s;
        bubbles.set(i, p.x + 0.0012 * fr * Math.sin(p.w + 19 * t), y0 + 0.001 + fr * (D.weir - 0.001), p.z + 0.0012 * fr * Math.cos(p.w + 17 * t), r, r * (1 - 0.25 * fr), r);
      }
      bubbles.flush();
      const top = Math.max(D.weir + 0.001, D.weir + s.froth);
      for (let i = 0; i < NF; i++) {
        const p = fro[i]!;
        const y = y0 + D.weir - 0.004 + p.u * (top - D.weir + 0.004) + 0.0012 * Math.sin(p.w + p.f * t);
        froth.set(i, p.x + 0.0007 * Math.sin(p.w * 3 + p.f * t), y, p.z + 0.0007 * Math.cos(p.w * 5 + p.f * t), p.r, p.r, p.r);
      }
      froth.flush();
      const pos = lg.attributes.position!;
      for (let i = 0; i < pos.count; i++) {
        const x = base[3 * i]!, y = base[3 * i + 1]!, z = base[3 * i + 2]!;
        if (y < D.weir - 1e-5 || Math.hypot(x, z) > D.ri - 0.004) continue;
        pos.array[3 * i + 1] = y + 0.0009 * Math.sin(90 * x + 7 * t) + 0.0007 * Math.sin(120 * z - 9 * t);
      }
      pos.needsUpdate = true; lg.computeVertexNormals();
    },
    dispose() {
      kit.scene.remove(collar, post);
      disposables.forEach((d) => d.dispose());
    },
  };
  function materialsRefresh(): void { M.setWeights(M.weights()); }
}
