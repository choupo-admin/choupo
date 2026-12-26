// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The scene of the laboratory glass adsorption column (C705 A2), real mode, on
 *  the glass lab kit: a 50 mm bore glass tube at true scale around 0.50 m of
 *  packed bed, a sintered support, a distributor head, a rotameter on the feed,
 *  a differential-pressure display, inlet and outlet pressure displays, a CO2
 *  analyser on the outlet and a chart recorder with the breakthrough curve.
 *
 *  Only the layer of particles against the glass is drawn (design 3): the
 *  camera-facing half of it, instanced, true size; above the tier's cap, and
 *  always for a powder, an opaque PACKING SKIN of jittered discs at the true
 *  pitch.  Every number on an instrument comes from `instrumentTexts`
 *  (sceneParams.ts), which reads glassBed.ts.  In the augmented mode (A4) each
 *  particle takes the color of its loading at its height (paint, below) and
 *  overlay.ts draws the zone; both read the engine's profile at the scene's
 *  clock, so a picture between two clocks is again an engine instant or the
 *  straight line between two.  The schematic is a flat drawing (BedSchematic.tsx)
 *  shown in place of this scene.  NOT drawn: bubbles, a U-tube
 *  manometer, Bourdon gauges, a thermometer (design 3 says why).
 */
import type * as T from "three";
import type { Kit, KitScene } from "../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../glassLab/room.js";
import { makeRng, paintSkin, scatterWallLayer, skinDiscs } from "../../glassLab/instances.js";
import type { GlassBedProfile, GlassBedRun } from "../../../case/glassBed.js";
import {
  BED, EXTRUDATE_DRAWN_MM, bedDrawing, floatPosition, instrumentTexts, packingColour,
  PAIR_GAP_M, overlayAt, particleColour, recorderCurve, recorderMarks, unpair, type BedOverlay, type BedState,
} from "./sceneParams.js";
import { buildOverlay } from "./overlay.js";

const RI = BED.boreD / 2, RO = RI + BED.wall;
const Y_TOP = BED.y0 + BED.L;                 // top of the bed
const Y_GLASS0 = BED.y0 - BED.headBelow, Y_GLASS1 = Y_TOP + BED.headAbove;
const SKIN_CELLS = 16;

export function bedRoom(): RoomOptions {
  return { benchY: 0, height: 2.6, stand: { outerRadius: RO, clampYs: [BED.y0 + 0.12, Y_TOP - 0.12], rodTop: Y_GLASS1 + 0.08 } };
}

export function bedCamera(view: "whole" | "bed" = "whole") {
  if (view === "bed") return { position: [0.18, BED.y0 + 0.27, 1.05] as [number, number, number], target: [0.02, BED.y0 + 0.25, 0] as [number, number, number], fov: 24, far: 30 };
  return { position: [0.2, 0.5, 2.3] as [number, number, number], target: [0.17, 0.49, 0] as [number, number, number], fov: 24, far: 30 };
}

export const BED_LIGHT = {
  position: [-1.2, 1.7, 1.6] as [number, number, number], target: [0.1, 0.5, 0] as [number, number, number], extent: 0.8,
};

export function makeBuildBed(run: GlassBedRun) {
  return (kit: Kit): KitScene<BedState> => buildBed(kit, run);
}

/** Two columns in ONE scene under one clock (C705 A3): the second is built into a group at `PAIR_GAP_M`
 *  and the state of the pair carries both, keys prefixed a_ and b_ (sceneParams.pairState). */
export function makeBuildPair(a: GlassBedRun, b: GlassBedRun) {
  return (kit: Kit): KitScene<Record<string, number>> => {
    const T3 = kit.THREE;
    const sub = (run: GlassBedRun, ox: number, label: string): { scene: KitScene<BedState>; group: T.Group } => {
      const group = new T3.Group();
      group.position.x = ox;
      kit.scene.add(group);
      const proxy: Kit = {
        ...kit,
        scene: group as unknown as T.Scene,
        see(obj, order) {
          obj.traverse((c) => { c.layers.set(1); (c as T.Mesh).renderOrder = order; });
          group.add(obj); return obj;
        },
        pickable(obj, id) { kit.pickable(obj, `${label}:${id}`); },
      };
      return { scene: buildBed(proxy, run, label, ox !== 0), group };
    };
    const A = sub(a, 0, "A"), B = sub(b, PAIR_GAP_M, "B");
    return {
      update(s, dt, t) { A.scene.update(unpair(s, "a"), dt, t); B.scene.update(unpair(s, "b"), dt, t); },
      dispose() {
        A.scene.dispose(); B.scene.dispose();
        kit.scene.remove(A.group); kit.scene.remove(B.group);
      },
    };
  };
}

/** What `buildBed` decided, readable by the page and the tests. */
export interface BedBuilt { kind: "instances" | "skin"; count: number }

function buildBed(kit: Kit, run: GlassBedRun, label?: string, ownRod = false): KitScene<BedState> {
  const { THREE: T3, materials: M } = kit;
  const p = run.packing;
  const drawing = bedDrawing(p, kit.tier.packingInstances);
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const objs: T.Object3D[] = [];
  const add = (o: T.Object3D) => { kit.scene.add(o); objs.push(o); return o; };
  const colour = packingColour(p);
  const d = p.dParticle_mm / 1000;

  // ---- glass tube (lathe: bore RI, wall RO, closed collars at the ends)
  const v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const prof = [v2(RI, Y_GLASS0), v2(RI, Y_GLASS1), v2(RO, Y_GLASS1), v2(RO + 0.004, Y_GLASS1 - 0.006), v2(RO, Y_GLASS1 - 0.02),
    v2(RO, Y_GLASS0 + 0.02), v2(RO + 0.004, Y_GLASS0 + 0.006), v2(RO, Y_GLASS0), v2(RI, Y_GLASS0)];
  const wall = kit.see(new T3.Mesh(keep(new T3.LatheGeometry(prof, 96)), M.glassSkin("wall")), 10);
  kit.pickable(wall, "glass");

  // ---- sintered support and distributor
  const sinter = add(new T3.Mesh(keep(new T3.CylinderGeometry(RI * 0.998, RI * 0.998, 0.004, 48)), M.ptfe())) as T.Mesh;
  sinter.position.y = BED.y0 - 0.002;
  const dist = add(new T3.Mesh(keep(new T3.CylinderGeometry(RI * 0.8, RI * 0.8, 0.003, 48)), M.steel())) as T.Mesh;
  dist.position.y = Y_TOP + 0.03;
  kit.pickable(sinter, "support");

  // ---- the bed
  //  The material is white and the color sits on the particles (on the vertices of the skin): the illustrative
  //  color of the adsorbent in the real glass, the loading at that height in the augmented mode.
  const base = new T3.Color(colour), tint = new T3.Color(), load = new T3.Color();
  let ys: number[] = [], colours: T.BufferAttribute | null = null;   // the height of each colored item, and its color
  const paint = (profile: GlassBedProfile | null, w: number): void => {
    if (!colours) return;
    const a = colours.array as Float32Array;
    ys.forEach((y, i) => {
      tint.copy(base);
      if (profile && w > 0) tint.lerp(load.setRGB(...particleColour(profile, y), T3.SRGBColorSpace), w);
      a[3 * i] = tint.r; a[3 * i + 1] = tint.g; a[3 * i + 2] = tint.b;
    });
    colours.needsUpdate = true;
  };
  const partMat = keep(new T3.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0 }));
  const coreMat = keep(new T3.MeshStandardMaterial({ color: new T3.Color(colour).multiplyScalar(0.18), roughness: 1, metalness: 0 }));
  let instanced: T.InstancedMesh | null = null;
  if (drawing.kind === "instances") {
    const core = add(new T3.Mesh(keep(new T3.CylinderGeometry(RI - d, RI - d, BED.L, 48)), coreMat)) as T.Mesh;
    core.position.y = BED.y0 + BED.L / 2;
    kit.pickable(core, "bed");
    const cyl = p.id === "extrudates13X";
    const geo = keep(cyl
      ? new T3.CylinderGeometry(EXTRUDATE_DRAWN_MM.d / 2000, EXTRUDATE_DRAWN_MM.d / 2000, EXTRUDATE_DRAWN_MM.l / 1000, 14)
      : new T3.IcosahedronGeometry(0.5, 2));
    const pool = kit.pool(geo, partMat, drawing.count);
    instanced = pool.mesh;
    const pts = scatterWallLayer(makeRng(7), drawing.count, BED.L, d);
    const m4 = new T3.Matrix4(), q = new T3.Quaternion(), e = new T3.Euler(), pos = new T3.Vector3(), sc = new T3.Vector3();
    pts.forEach((w, i) => {
      const r = RI - d / 2 - w.jr * 0.3;
      pos.set(r * Math.sin(w.theta), BED.y0 + w.y, r * Math.cos(w.theta));
      q.setFromEuler(e.set(w.rx, w.ry, w.rz));
      sc.setScalar(cyl ? 1 : d);
      pool.mesh.setMatrixAt(i, m4.compose(pos, q, sc));
    });
    pool.mesh.setColorAt(0, base);
    colours = pool.mesh.instanceColor; ys = pts.map((w) => BED.y0 + w.y);
    pool.setCount(drawing.count); pool.flush();
    pool.mesh.castShadow = false;
    add(pool.mesh);
    kit.pickable(pool.mesh, "bed");
  } else {
    // the skin: one opaque cylinder, discs at the true pitch (d across; 0.866 d between rows)
    const cv = document.createElement("canvas"); cv.width = cv.height = 512;
    paintSkin(cv, skinDiscs(makeRng(11), SKIN_CELLS));
    const tex = keep(new T3.CanvasTexture(cv));
    tex.colorSpace = T3.SRGBColorSpace; tex.wrapS = tex.wrapT = T3.RepeatWrapping; tex.anisotropy = 8;
    tex.repeat.set(Math.PI * BED.boreD / d / SKIN_CELLS, BED.L / (0.866 * d) / SKIN_CELLS);
    const skin = M.packingSkin(tex, 0xffffff);
    skin.vertexColors = true;
    const geo = keep(new T3.CylinderGeometry(RI * 0.999, RI * 0.999, BED.L, 96, 120, true)), at = geo.attributes.position!;
    ys = Array.from({ length: at.count }, (_, i) => BED.y0 + BED.L / 2 + at.getY(i));
    colours = new T3.Float32BufferAttribute(new Float32Array(3 * at.count), 3);
    geo.setAttribute("color", colours);
    const body = add(new T3.Mesh(geo, skin)) as T.Mesh;
    body.position.y = BED.y0 + BED.L / 2;
    const core = add(new T3.Mesh(keep(new T3.CylinderGeometry(RI - 0.002, RI - 0.002, BED.L, 48)), coreMat)) as T.Mesh;
    core.position.y = BED.y0 + BED.L / 2;
    kit.pickable(body, "bed");
  }

  paint(null, 0);
  const overlay = buildOverlay(kit);
  let seenT = NaN, seenW = 0, shown: BedOverlay | null = null;

  // ---- tubing and the rotameter on the feed (ILLUSTRATIVE geometry)
  const tubeMat = M.glassSkin("tube");
  const pipe = (a: [number, number], b: [number, number], r = 0.006) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const m = new T3.Mesh(keep(new T3.CylinderGeometry(r, r, len, 20)), tubeMat);
    m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
    m.rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2;
    kit.see(m, 12);
  };
  const XR = 0.42, yRotLo = 0.5, yRotHi = 0.82;
  pipe([0, Y_GLASS1], [0, Y_GLASS1 + 0.07]); pipe([0, Y_GLASS1 + 0.07], [XR, Y_GLASS1 + 0.07]); pipe([XR, Y_GLASS1 + 0.07], [XR, yRotHi]);
  pipe([XR, yRotLo], [XR, 0.38]);
  pipe([0, Y_GLASS0], [0, 0.18]); pipe([0, 0.18], [0.25, 0.18], 0.006);
  const rot = new T3.Mesh(keep(new T3.CylinderGeometry(0.014, 0.008, yRotHi - yRotLo, 32, 1, true)), tubeMat);
  rot.position.set(XR, (yRotLo + yRotHi) / 2, 0); kit.see(rot, 12); kit.pickable(rot, "rotameter");
  const float = add(new T3.Mesh(keep(new T3.SphereGeometry(0.0058, 20, 14)), M.steel())) as T.Mesh;

  // ---- displays (canvas textures; every string from instrumentTexts)
  const display = (w: number, h: number, x: number, y: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) => {
    const cv = document.createElement("canvas"); cv.width = Math.round(w * 4000); cv.height = Math.round(h * 4000);
    const tex = keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
    const mat = keep(new T3.MeshBasicMaterial({ map: tex, toneMapped: false }));
    const mesh = add(new T3.Mesh(keep(new T3.PlaneGeometry(w, h)), mat)) as T.Mesh;
    mesh.position.set(x, y, 0.02);
    const bezel = add(new T3.Mesh(keep(new T3.BoxGeometry(w + 0.012, h + 0.012, 0.014)), M.steel())) as T.Mesh;
    bezel.position.set(x, y, 0.01);
    return { redraw() { const g = cv.getContext("2d")!; g.clearRect(0, 0, cv.width, cv.height); draw(g, cv.width, cv.height); tex.needsUpdate = true; } };
  };
  let cur: BedState | null = null;
  const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;
  const ink = hex(0x9dffb4), dim = hex(0x5da578), bg = hex(0x08140c);
  /** text drawn at `px` and shrunk until it fits `maxW` */
  const fit = (g: CanvasRenderingContext2D, text: string, px: number, maxW: number, weight: string, family: string) => {
    g.font = `${weight} ${px}px ${family}`;
    const w = g.measureText(text).width;
    if (w > maxW) g.font = `${weight} ${px * maxW / w}px ${family}`;
  };
  const lcd = (title: string, value: () => string, note?: () => string) => (g: CanvasRenderingContext2D, W: number, H: number) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.textAlign = "left";
    g.fillStyle = dim; fit(g, title, H * 0.17, W * 0.92, "600", "system-ui, sans-serif"); g.textBaseline = "top"; g.fillText(title, W * 0.04, H * 0.06);
    g.fillStyle = ink; fit(g, value(), H * 0.38, W * 0.92, "700", "ui-monospace, monospace"); g.textBaseline = "middle"; g.fillText(value(), W * 0.04, H * (note ? 0.5 : 0.62));
    if (note) { g.fillStyle = dim; fit(g, note(), H * 0.11, W * 0.92, "500", "system-ui, sans-serif"); g.textBaseline = "bottom"; g.fillText(note(), W * 0.04, H * 0.97); }
  };
  const tx = () => instrumentTexts(cur!);
  const dDP = display(0.15, 0.07, 0.25, 0.84, lcd("DIFFERENTIAL PRESSURE", () => tx().dP));
  const dIn = display(0.07, 0.035, 0.19, 0.76, lcd("P IN", () => tx().pIn));
  const dOut = display(0.07, 0.035, 0.28, 0.76, lcd("P OUT", () => tx().pOut));
  const dAn = display(0.15, 0.06, 0.25, 0.22, lcd("CO2 ANALYZER, OUTLET", () => tx().analyser));
  const dRot = display(0.14, 0.04, XR, 0.46, lcd("FEED", () => tx().rotameter));
  const marks = recorderMarks(run);
  const tEnd = run.instants[run.instants.length - 1]!.t_s;
  const dRec = display(0.2, 0.12, 0.25, 0.1, (g, W, H) => {
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const curve = recorderCurve(run, cur?.t_s);
    const x0 = W * 0.08, x1 = W * 0.96, y0 = H * 0.86, y1 = H * 0.14;
    g.strokeStyle = dim; g.lineWidth = 2; g.strokeRect(x0, y1, x1 - x0, y0 - y1);
    g.font = `500 ${H * 0.07}px system-ui, sans-serif`; g.fillStyle = dim; g.textBaseline = "bottom";
    for (const m of marks) {
      const x = x0 + (x1 - x0) * m.t_s / tEnd;
      g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]);
      g.save(); g.translate(x - 3, y1 + H * 0.02); g.rotate(-Math.PI / 2); g.textAlign = "right"; g.fillText(m.label, 0, 0); g.restore();
    }
    g.strokeStyle = ink; g.lineWidth = 4; g.beginPath();
    curve.forEach(([t, c], i) => { const x = x0 + (x1 - x0) * t / tEnd, y = y0 + (y1 - y0) * Math.min(1, Math.max(0, c)); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
    g.fillStyle = dim; g.textAlign = "left"; g.textBaseline = "top"; g.fillText("c / c_in (0 to 1) against t", x0 + 4, 2);
  });

  const dLoad = display(0.15, 0.05, 0.25, 0.3, lcd("BED LOADED", () => tx().loaded));
  // the second column of a pair gets the stand of the room's column A: an iron base on the bench, a rod,
  // two clamps with their arms and rings (ILLUSTRATIVE geometry, the same as room.ts)
  if (ownRod) {
    const rx = 0.105, rz = -0.085, rodTop = Y_GLASS1 + 0.08;
    const baseMat = keep(new T3.MeshStandardMaterial({ color: 0x1d2a3a, roughness: 0.45, metalness: 0.2 }));
    const base = add(new T3.Mesh(keep(new T3.BoxGeometry(0.30, 0.014, 0.20)), baseMat)) as T.Mesh;
    base.position.set(0.03, 0.007, -0.03);
    const rod = add(new T3.Mesh(keep(new T3.CylinderGeometry(0.006, 0.006, rodTop, 24)), M.steel())) as T.Mesh;
    rod.position.set(rx, rodTop / 2, rz);
    const len = Math.hypot(rx, rz) - RO - 0.004;
    for (const y of [BED.y0 + 0.12, Y_TOP - 0.12]) {
      const cl = add(new T3.Mesh(keep(new T3.BoxGeometry(0.026, 0.026, 0.026)), M.steel())) as T.Mesh;
      cl.position.set(rx, y, rz);
      const arm = add(new T3.Mesh(keep(new T3.CylinderGeometry(0.004, 0.004, len, 16)), M.steel())) as T.Mesh;
      const k = 0.5 * len / Math.hypot(rx, rz);
      arm.position.set(rx - rx * k, y, rz - rz * k);
      arm.rotation.z = Math.PI / 2; arm.rotation.y = Math.atan2(rz, -rx) + Math.PI;
      const ring = add(new T3.Mesh(keep(new T3.TorusGeometry(RO + 0.0065, 0.0035, 12, 64)), M.steel())) as T.Mesh;
      ring.position.set(0, y, 0); ring.rotation.x = Math.PI / 2;
    }
  }
  const dLabel = label ? display(0.3, 0.05, 0.2, Y_GLASS1 + 0.2, lcd(`BED ${label}`, () => run.packing.label)) : null;
  dLabel?.redraw();
  const all = [dDP, dIn, dOut, dAn, dRot, dLoad];
  return {
    update(s: BedState) {
      cur = s;
      float.position.set(XR, yRotLo + 0.012 + (yRotHi - yRotLo - 0.024) * floatPosition(s.u), 0);
      all.forEach((d2) => d2.redraw());
      dRec.redraw();
      // the profile at the scene's own clock; painted again only when the clock or the mode moved
      const w = run.profiles.length ? M.weights().augmented : 0;
      if (w !== seenW || (w > 0 && s.t_s !== seenT)) {
        if (s.t_s !== seenT || !shown) shown = overlayAt(run, s.t_s);
        seenT = s.t_s; seenW = w;
        paint(shown?.profile ?? null, w);
      }
      overlay.update(shown, w, s.zPick >= 0 ? s.zPick : null);
    },
    dispose() { overlay.dispose(); objs.forEach((o) => kit.scene.remove(o)); disposables.forEach((x) => x.dispose()); instanced?.dispose(); },
  };
}
