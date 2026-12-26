// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The scene of the laboratory glass column (C672 G4), built from the glass lab
 *  kit.  Real-glass and augmented views draw a spherical reboiler in a heating
 *  mantle, a column of glass sieve plates with weirs and segmental downcomers,
 *  a reflux-splitting head, a coil condenser, the reflux and distillate lines,
 *  a stand with clamps.  The schematic view is its own flat drawing (smooth
 *  outlines, pale fills, arrows whose width follows L_j and V_j, a label per
 *  plate), not a wireframe of the 3D meshes.
 *
 *  ENGINE / PAGE numbers (sceneParams.ts): T, x, y, L_j, V_j, the duties, the
 *  products, floodApproach, the downcomer backup.  ILLUSTRATIVE (drawn, not
 *  computed): bubble and froth size and motion, the froth height (frothLaw of
 *  sceneParams.ts: the flood approach as the share of the free height, touching
 *  the plate above at 1, drops carried through it above 1), the look of the
 *  condensate film on the coil (condensateFilm: thickness, beads and speed
 *  linear in the engine's Q_C), the film over a weir, the ripples, the coil, the
 *  cooling water, the drawing scale, the stream thickness of the reflux, the
 *  liquid level in the flask.  The legend of GlassColumn3D.tsx says so on screen.
 */
import type * as T from "three";
import type { Kit, KitScene } from "../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../glassLab/room.js";
import type { ColumnScene3d } from "../../../case/glassColumn.js";
import { rampPosition } from "../../../case/glassColumn.js";
import {
  at, clamp01, columnLayout, condensateFilm, DRAW, FILM, flowLabels, FROTH_LAW, frothLaw, frothTop, K, plateLabel,
  type ColumnLayout, type ColumnState,
} from "./sceneParams.js";
import { arc, fan, rect, stroke, type Pt } from "./schematicShapes.js";
import { flowArrows, type FlowArrow } from "./arrows.js";
import { buildTag, declutterTags, makeParts } from "../experiments/glass3dParts.js";

const RO = DRAW.ri + DRAW.wall;
const RC_I = 0.046, RC_O = 0.05;          // condenser tube, inner and outer radius
const FLASK = { cy: 0.185, r: 0.115, wall: 0.004 };
const SCHEM_Z = 0.25;                       // the schematic's plane, in front of everything

const css = (T3: typeof import("three"), n: number) => new T3.Color(n).getStyle();

/** The room and stand for a column of n plates. */
export function columnRoom(layout: ColumnLayout): RoomOptions {
  const ys = layout.y;
  const pick = [0.25, 0.5, 0.8].map((f) => ys[Math.min(ys.length - 1, Math.floor(f * ys.length))]! - 0.14 * layout.fine);
  return { benchY: 0, height: 6.4, stand: { outerRadius: RO, clampYs: pick, rodTop: ys[0]! + layout.head.cone + 0.03 } };
}

export function columnCamera(layout: ColumnLayout, view: "whole" | "upper" | "plate" | "head" | "flask", plate = 4,
  //  a narrow picture, and the schematic whose labels stand wider than the glass: only the closely drawn column moves for them
  o: { narrow?: boolean; labels?: boolean } = {}) {
  const near = layout.fine < 0.5, narrow = near && o.narrow === true, minAspect = near ? { minAspect: 0.56 } : {};
  const top = layout.y[0]! + layout.head.top + 0.08;
  if (view === "plate") {
    //  closely drawn plates: nearer, but never so near that the shell is wider than a narrow picture
    const y = layout.y[Math.min(plate, layout.nPlates) - 1]!, k = Math.max(narrow ? 1.15 : 0.75, layout.fine);
    return { position: [0.35 * k, y + 0.12 * k, 0.85 * k] as [number, number, number], target: [0.0, y + 0.06 * layout.fine, 0] as [number, number, number], fov: 28, far: 30, ...minAspect };
  }
  if (view === "head") return { position: [0.5, top - 0.3, 1.6] as [number, number, number], target: [-0.05, top - 0.45, 0] as [number, number, number], fov: 30, far: 30 };
  if (view === "flask") return { position: [0.5, 0.45, 1.5] as [number, number, number], target: [0, 0.3, 0] as [number, number, number], fov: 30, far: 30 };
  if (view === "upper") {
    // head, condenser and about the top three plates, at a size a 4:3 frame can read
    const span = Math.min(top + 0.15, near ? 0.95 : 1.7), yc = top + 0.1 - span / 2;
    return { position: [0.7, yc + 0.2, span / (2 * Math.tan((28 / 2) * Math.PI / 180)) * 1.02] as [number, number, number], target: [0, yc, 0] as [number, number, number], fov: 28, far: 40, ...minAspect };
  }
  const h = top + 0.15, cy = h / 2 - 0.05;
  const back = narrow && o.labels ? 1.32 : 1, x = narrow ? (o.labels ? 0.09 : 0.06) : 0;
  return { position: [x + 0.7 * back, cy + 0.25 * back, h / (2 * Math.tan((28 / 2) * Math.PI / 180)) * 1.02 * back] as [number, number, number], target: [x, cy, 0] as [number, number, number], fov: 28, far: 40, ...minAspect };
}

export const COLUMN_LIGHT = (layout: ColumnLayout) => ({
  position: [-2.2, layout.y[0]! * 0.62 + 2.6, 2.4] as [number, number, number],
  target: [0, layout.y[0]! * 0.5, 0] as [number, number, number],
  extent: layout.y[0]! * 0.62 + 0.6,
});

/** `filmRef_kW`: the condenser duty drawn as a full condensate film (illustrative scale, sceneParams.condensateFilm). */
export function makeBuildColumn(scene0: ColumnScene3d, onFirst?: () => void, filmRef_kW = 1000) {
  const layout = columnLayout(scene0);
  return (kit: Kit): KitScene<ColumnState> => buildColumn(kit, scene0, layout, onFirst, filmRef_kW);
}

function buildColumn(kit: Kit, scene0: ColumnScene3d, layout: ColumnLayout, onFirst: (() => void) | undefined, filmRef_kW: number): KitScene<ColumnState> {
  const { THREE: T3, materials: M } = kit;
  const n = layout.nPlates, yP = layout.y, side = layout.side, c = layout.chord, weir = layout.weir;
  const rng = kit.rng;
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const sceneObjs: T.Object3D[] = [];
  const addOpaque = (o: T.Object3D) => { kit.scene.add(o); sceneObjs.push(o); return o; };
  const v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const tint0 = kit.ramp(0.5);
  const fine = layout.fine, joint = Math.sqrt(fine), small = joint, plateT = DRAW.plateT * Math.max(0.5, fine);
  const yBot = 0.33, yTop = yP[0]! + layout.head.shell, yCone = yP[0]! + layout.head.cone, yCond = yP[0]! + layout.head.top;

  // ------------------------------------------------------------ wall: column, cone, condenser jacket
  const inner = [v2(DRAW.ri, yBot), v2(DRAW.ri, yTop), v2(RC_I, yCone), v2(RC_I, yCond), v2(RC_O + 0.006, yCond),
    v2(RC_O + 0.006, yCond - 0.012), v2(RC_O, yCond - 0.022), v2(RC_O, yCone), v2(RO, yTop)];
  for (const y of yP) inner.push(...([[0, 0.03], [0.0055, 0.02], [0.007, 0.012], [0.007, -0.012], [0.0055, -0.02], [0, -0.03]] as const).map(([dr, dy]) => v2(RO + dr * joint, y + dy * fine)));
  inner.push(v2(RO, yBot + 0.03), v2(RO + 0.006, yBot + 0.012), v2(RO + 0.007, yBot + 0.004), v2(RO + 0.006, yBot), v2(DRAW.ri, yBot));
  const wall = kit.see(new T3.Mesh(keep(new T3.LatheGeometry(inner, 96)), M.glassSkin("wall")), 10);
  wall.castShadow = false;
  kit.pickable(wall, "wall");

  // ground-glass joint faces
  const ground = M.groundGlass();
  for (const [y, r0, r1] of [[yBot + 0.0002, DRAW.ri, RO + 0.006], [yCond + 0.0002, RC_I, RC_O + 0.006]] as const) {
    const e = new T3.Mesh(keep(new T3.RingGeometry(r0, r1, 96)), ground);
    e.rotation.x = -Math.PI / 2; e.position.y = y; kit.see(e, 11);
  }

  // ------------------------------------------------------------ plates, weirs, downcomers
  const holeSpots: Array<[number, number]> = [];
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const x = (i + (j & 1) * 0.5) * DRAW.holePitch, z = j * DRAW.holePitch * 0.866;
    if (Math.hypot(x, z) > DRAW.ri - 0.008 || x > c - 0.012) continue;
    holeSpots.push([x, z]);
  }
  const rIn = DRAW.ri - 0.0004, a0 = Math.acos(c / rIn);
  const plateShape = new T3.Shape(); plateShape.absarc(0, 0, rIn, a0, Math.PI * 2 - a0, false); plateShape.closePath();
  for (const [x, z] of holeSpots) { const h = new T3.Path(); h.absarc(x, z, DRAW.holeR, 0, Math.PI * 2, true); plateShape.holes.push(h); }
  const plateGeo = keep(new T3.ExtrudeGeometry(plateShape, { depth: plateT, bevelEnabled: false, curveSegments: 12 }));
  plateGeo.rotateX(Math.PI / 2);
  const deckShape = new T3.Shape(); deckShape.absarc(0, 0, DRAW.ri - 0.0006, a0, Math.PI * 2 - a0, false); deckShape.closePath();
  const deckGeo = keep(new T3.ExtrudeGeometry(deckShape, { depth: 1, bevelEnabled: false, curveSegments: 48 })); deckGeo.rotateX(-Math.PI / 2);
  const cIn = c + 0.0035, a1 = Math.acos(cIn / (DRAW.ri - 0.0006));
  const dcShape = new T3.Shape(); dcShape.absarc(0, 0, DRAW.ri - 0.0006, -a1, a1, false); dcShape.closePath();
  const dcGeo = keep(new T3.ExtrudeGeometry(dcShape, { depth: 1, bevelEnabled: false, curveSegments: 24 })); dcGeo.rotateX(-Math.PI / 2);
  const unitBox = keep(new T3.BoxGeometry(1, 1, 1));
  const apronLen = 2 * Math.sqrt(DRAW.ri * DRAW.ri - c * c) - 0.002;

  const plateSkin = M.glassSkin("plate"), tubeSkin = M.glassSkin("tube");
  const liqMats: T.MeshPhysicalMaterial[] = [];
  const surfMeshes: T.Mesh[] = [], menisci: T.Mesh[] = [], dcSurf: T.Mesh[] = [];
  const liqMeshes: T.Mesh[] = [], dcMeshes: T.Mesh[] = [], filmMeshes: T.Mesh[] = [], bands: T.Mesh[] = [];
  const menGeo = keep(new T3.TorusGeometry(DRAW.ri - 0.0016, 0.0022 * small, 8, 72, Math.PI * 2 - 2 * a0));
  menGeo.rotateZ(a0); menGeo.rotateX(-Math.PI / 2); menGeo.scale(1, 0.5, 1);
  const bandGeo = keep(new T3.TorusGeometry(RO + 0.007 * joint + 0.0008, fine < 0.5 ? 0.0022 : 0.0012, 10, 96));
  const bandMats: T.MeshBasicMaterial[] = [];
  //  A flooded plate is marked by SHAPE as well as colour (design 3.2: "shape and a hatched band, not colour alone"):
  //  a band of diagonal dark stripes round the glass over the whole flooded spacing, shown only where the engine's
  //  rating says floodApproach >= 1.  (A striped disc on the deck was edge-on, and unreadable, in the whole-column view.)
  const hatchCv = document.createElement("canvas"); hatchCv.width = 64; hatchCv.height = 64;
  { const g = hatchCv.getContext("2d"); if (g) { g.clearRect(0, 0, 64, 64); g.globalAlpha = 0.95; g.strokeStyle = css(T3, 0x960e12); g.lineWidth = 6;
      for (let q = -64; q <= 128; q += 16) { g.beginPath(); g.moveTo(q, 64); g.lineTo(q + 64, 0); g.stroke(); } } }
  const hatchTex = keep(new T3.CanvasTexture(hatchCv)); hatchTex.wrapS = hatchTex.wrapT = T3.RepeatWrapping; hatchTex.repeat.set(8, 2);
  //  front faces only: the two sides of the band would cross into a grid and hide the froth behind it (seen on a render)
  const hatchMat = keep(new T3.MeshBasicMaterial({ map: hatchTex, transparent: true, opacity: 0.9, depthWrite: false, side: T3.FrontSide, toneMapped: false }));
  const hatchGeo = keep(new T3.CylinderGeometry(RO + 0.0015, RO + 0.0015, 1, 64, 1, true));
  const hatches: T.Mesh[] = [];
  //  The froth as a BODY: a pale haze from the liquid to the froth's top, so the height reads from across the room
  //  (seen on a headless render: the glassy cells alone vanish in the whole-column view).  ILLUSTRATIVE, as the cells.
  const HAZE = 0.13, HAZE_LAYERS = [1, 0.62, 0.3];
  const hazeMat = keep(new T3.MeshBasicMaterial({ color: 0xeef3f5, transparent: true, opacity: HAZE, depthWrite: false, side: T3.DoubleSide }));
  const hazes: T.Mesh[] = [];
  for (let j = 1; j <= n; j++) {
    const s = side[j - 1]!;
    const plate = new T3.Mesh(plateGeo, plateSkin);
    plate.position.y = yP[j - 1]!; plate.scale.set(s, 1, -1);
    kit.see(plate, 1); kit.pickable(plate, `stage:${j}`);
    const lowY = j < n ? yP[j]! + DRAW.clearance * fine : yBot - 0.02;
    const topY = yP[j - 1]! + (weir ?? 0.025);
    const apron = new T3.Mesh(unitBox, tubeSkin);
    apron.scale.set(0.003, topY - lowY, apronLen); apron.position.set(s * (c + 0.0015), (topY + lowY) / 2, 0); kit.see(apron, 2);
    const lm = M.liquid({ tint: tint0.clone() }); liqMats.push(lm);
    const liq = new T3.Mesh(deckGeo, lm); liq.scale.set(s, 1e-4, 1); liq.position.y = yP[j - 1]!; kit.see(liq, 3); kit.pickable(liq, `stage:${j}`);
    liqMeshes.push(liq);
    const dc = new T3.Mesh(dcGeo, lm); dc.scale.set(s, 1e-4, 1); dc.position.y = lowY; kit.see(dc, 3); kit.pickable(dc, `stage:${j}`);
    dcMeshes.push(dc);
    // a thin disc on the clear liquid with a meniscus ring along the wall; the same on the downcomer liquid
    const surf = new T3.Mesh(deckGeo, lm); surf.scale.set(s, 1e-4, 1); kit.see(surf, 3); surfMeshes.push(surf);
    const men = new T3.Mesh(menGeo, lm); men.scale.set(s, 1, 1); kit.see(men, 3); menisci.push(men);
    const dsf = new T3.Mesh(dcGeo, lm); dsf.scale.set(s, 1e-4, 1); kit.see(dsf, 3); dcSurf.push(dsf);
    const film = new T3.Mesh(unitBox, lm); film.scale.set(1e-4, 1e-4, apronLen * 0.96); kit.see(film, 3);
    filmMeshes.push(film);
    const bm = M.legendBand(tint0.clone()); bm.transparent = true; bm.opacity = fine < 0.5 ? 0.85 : 0.5; bandMats.push(bm);
    const band = new T3.Mesh(bandGeo, bm); band.rotation.x = Math.PI / 2; band.position.y = yP[j - 1]! - 0.004; kit.scene.add(band); sceneObjs.push(band);
    band.layers.set(1); band.renderOrder = 20;
    bands.push(band);
    const hatchH = (j === 1 ? layout.head.shell : layout.spacing) - 0.07 * fine;
    const hatch = new T3.Mesh(hatchGeo, hatchMat); hatch.scale.y = hatchH; hatch.position.y = yP[j - 1]! + 0.035 * fine + hatchH / 2;
    hatch.visible = false; hatch.renderOrder = 21; kit.scene.add(hatch); sceneObjs.push(hatch); hatch.layers.set(1); hatches.push(hatch);
    //  three bodies of the froth's height, 0.62 and 0.3 of it: denser at the liquid, thinning to the top
    for (let q = 0; q < HAZE_LAYERS.length; q++) { const haze = new T3.Mesh(deckGeo, hazeMat); haze.scale.set(s, 1e-4, 1); haze.visible = false; kit.see(haze, 5); hazes.push(haze); }
  }

  // ------------------------------------------------------------ the reboiler: flask, liquid, mantle, jack
  const R0 = FLASK.r, Ri = R0 - FLASK.wall, cy = FLASK.cy;
  const flaskPts: T.Vector2[] = [];
  const aOut = Math.acos(RO / R0), aIn = Math.acos(DRAW.ri / Ri);
  for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + (aOut + Math.PI / 2) * i / 40; flaskPts.push(v2(R0 * Math.cos(a), cy + R0 * Math.sin(a))); }
  flaskPts.push(v2(RO, yBot), v2(RO + 0.006, yBot), v2(DRAW.ri, yBot));
  for (let i = 40; i >= 0; i--) { const a = -Math.PI / 2 + (aIn + Math.PI / 2) * i / 40; flaskPts.push(v2(Ri * Math.cos(a), cy + Ri * Math.sin(a))); }
  const flask = kit.see(new T3.Mesh(keep(new T3.LatheGeometry(flaskPts, 96)), M.glassSkin("wall")), 10);
  kit.pickable(flask, `stage:${n + 1}`);
  const lvl = cy + 0.025, Rl = Ri - 0.0008, aLvl = Math.asin((lvl - cy) / Rl);
  const lp: T.Vector2[] = [];
  for (let i = 0; i <= 40; i++) { const a = -Math.PI / 2 + (aLvl + Math.PI / 2) * i / 40; lp.push(v2(Rl * Math.cos(a), cy + Rl * Math.sin(a))); }
  lp.push(v2(0, lvl));
  const flaskLiqMat = M.liquid({ tint: tint0.clone() }); liqMats.push(flaskLiqMat);
  const flaskLiq = new T3.Mesh(keep(new T3.LatheGeometry(lp, 72)), flaskLiqMat); kit.see(flaskLiq, 3); kit.pickable(flaskLiq, `stage:${n + 1}`);
  const fabric = keep(new T3.MeshStandardMaterial({ color: 0x2c2b29, roughness: 0.95 }));
  const bowlPts: T.Vector2[] = [];
  for (let i = 0; i <= 24; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * i / 24; bowlPts.push(v2((R0 + 0.022) * Math.cos(a) + 0.0001, cy + (R0 + 0.022) * Math.sin(a))); }
  for (let i = 24; i >= 0; i--) { const a = -Math.PI / 2 + (Math.PI / 2) * i / 24; bowlPts.push(v2((R0 + 0.004) * Math.cos(a), cy + (R0 + 0.004) * Math.sin(a))); }
  const bowl = new T3.Mesh(keep(new T3.LatheGeometry(bowlPts, 72)), fabric); bowl.castShadow = true; bowl.material.side = T3.DoubleSide; addOpaque(bowl);
  const steel = M.steel(), ptfe = M.ptfe();
  const jack = new T3.Mesh(keep(new T3.BoxGeometry(0.22, 0.05, 0.22)), steel); jack.position.y = 0.025; jack.castShadow = true; addOpaque(jack);
  // heater controller with its display (the engine's reboiler duty)
  const disp = document.createElement("canvas"); disp.width = 256; disp.height = 96;
  const dispTex = keep(new T3.CanvasTexture(disp)); dispTex.colorSpace = T3.SRGBColorSpace;
  const box = new T3.Mesh(keep(new T3.BoxGeometry(0.22, 0.12, 0.16)), keep(new T3.MeshStandardMaterial({ color: 0xc7c9cc, roughness: 0.5, metalness: 0.2 })));
  box.position.set(-0.42, 0.06, 0.12); box.castShadow = true; addOpaque(box);
  const screen = new T3.Mesh(keep(new T3.PlaneGeometry(0.16, 0.06)), keep(new T3.MeshBasicMaterial({ map: dispTex, toneMapped: false })));
  screen.position.set(-0.42, 0.075, 0.2015); addOpaque(screen);
  let dispText = "";
  const drawDisp = (kW: number) => {
    const t = `${kW.toFixed(1)} kW`; if (t === dispText) return; dispText = t;
    const g = disp.getContext("2d")!; g.fillStyle = css(T3, 0x0c1f14); g.fillRect(0, 0, 256, 96);
    g.fillStyle = css(T3, 0x6dff9b); g.font = "bold 40px monospace"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 128, 50);
    dispTex.needsUpdate = true;
  };
  const cable = new T3.Mesh(keep(new T3.CylinderGeometry(0.004, 0.004, 0.3, 12)), fabric);
  cable.rotation.z = Math.PI / 2; cable.position.set(-0.27, 0.07, 0.12); addOpaque(cable);

  // ------------------------------------------------------------ head: collector, condenser coil, take-off lines
  class Helix extends T3.Curve<T.Vector3> {
    constructor(private r: number, private y0: number, private y1: number, private turns: number) { super(); }
    override getPoint(t: number, out = new T3.Vector3()) { const a = t * this.turns * 2 * Math.PI; return out.set(this.r * Math.cos(a), this.y0 + (this.y1 - this.y0) * t, this.r * Math.sin(a)); }
  }
  const COIL = { r: 0.029, y0: yCone + 0.06, y1: yCond - 0.05, turns: Math.round(7 * (yCond - yCone) / 0.5), tube: 0.0042 };
  const helix = new Helix(COIL.r, COIL.y0, COIL.y1, COIL.turns);
  const coil = kit.see(new T3.Mesh(keep(new T3.TubeGeometry(helix, 420, COIL.tube, 8)), M.glassSkin("tube")), 4);
  const stubs = [[yCond - 0.05, 1], [yCone + 0.06, -1]] as const;
  for (const [y, sgn] of stubs) {
    const st = new T3.Mesh(keep(new T3.CylinderGeometry(0.006, 0.006, 0.09, 16)), tubeSkin);
    st.rotation.z = Math.PI / 2; st.position.set(sgn * 0.075, y, 0); kit.see(st, 4);
  }
  const funnelPts = [v2(0.0, yCone + 0.0), v2(0.01, yCone + 0.0), v2(0.014, yCone + 0.02), v2(0.04, yCone + 0.045), v2(0.0405, yCone + 0.047), v2(0.0145, yCone + 0.022), v2(0.0105, yCone + 0.002), v2(0.0, yCone + 0.002)];
  const funnel = new T3.Mesh(keep(new T3.LatheGeometry(funnelPts, 48)), tubeSkin); funnel.position.y = yCone - 0.012; kit.see(funnel, 4);
  kit.pickable(coil, "condenser");

  const fillet = 0.035;
  const pathTube = (pts: Array<[number, number, number]>, radius: number, skin: T.Material, order: number) => {
    const mk = (r: number) => {
      const cp = new T3.CurvePath<T.Vector3>();
      for (let i = 0; i < pts.length - 1; i++) {
        const a = new T3.Vector3(...pts[i]!), b = new T3.Vector3(...pts[i + 1]!);
        const aa = i === 0 ? a : a.clone().add(b.clone().sub(a).normalize().multiplyScalar(fillet));
        const bb = i === pts.length - 2 ? b : b.clone().sub(b.clone().sub(a).normalize().multiplyScalar(fillet));
        cp.add(new T3.LineCurve3(aa, bb));
        if (i < pts.length - 2) { const nx = new T3.Vector3(...pts[i + 2]!); cp.add(new T3.QuadraticBezierCurve3(bb, b, b.clone().add(nx.sub(b).normalize().multiplyScalar(fillet)))); }
      }
      return new T3.TubeGeometry(cp, 120, r, 12);
    };
    const mesh = new T3.Mesh(mk(radius), skin); kit.see(mesh, order);
    return { mesh, rebuild(r: number) { mesh.geometry.dispose(); mesh.geometry = mk(Math.max(1e-4, r)); } };
  };
  const yRef = yP[0]! + layout.head.reflux, yDist = 0.38;
  const refluxPts: Array<[number, number, number]> = [[0, yCone + 0.04, 0], [-0.24, yCone + 0.04, 0], [-0.24, yRef, 0], [-RO + 0.004, yRef, 0]];
  //  at total reflux the take-off line ends at its shut valve, empty, and there is no receiver and no bottoms line
  const total = scene0.totalReflux;
  const distPts: Array<[number, number, number]> = total
    ? [[0, yCone + 0.04, 0], [0.26, yCone + 0.04, 0], [0.26, yCone - 0.16, 0]]
    : [[0, yCone + 0.04, 0], [0.26, yCone + 0.04, 0], [0.26, yDist, 0], [0.52, yDist, 0], [0.52, 0.2, 0]];
  const yValve = total ? yCone - 0.12 : yDist + 0.14;
  pathTube(refluxPts, 0.0085, tubeSkin, 4);
  pathTube(distPts, 0.0085, tubeSkin, 4);
  const refluxLiq = pathTube(refluxPts, 0.003, M.liquid({ tint: tint0.clone() }), 3);
  liqMats.push(refluxLiq.mesh.material as T.MeshPhysicalMaterial);
  const distLiq = pathTube(distPts, 0.003, refluxLiq.mesh.material as T.Material, 3);
  distLiq.mesh.visible = !total;
  //  The condensate on the coil (design 3.2): a liquid sleeve round the coil, beads running down it and drops
  //  falling from its lower end into the dividing funnel.  How much is drawn follows the engine's Q_C
  //  (sceneParams.condensateFilm); the look is ILLUSTRATIVE.  It carries the colour of the reflux line (y of stage 1).
  const condMat = refluxLiq.mesh.material as T.Material;
  const filmSleeve = new T3.Mesh(new T3.TubeGeometry(helix, 280, COIL.tube + FILM.min, 8), condMat); kit.see(filmSleeve, 3);
  filmSleeve.visible = false;
  disposables.push({ dispose: () => filmSleeve.geometry.dispose() });
  const beadGeo = keep(new T3.IcosahedronGeometry(1, 1));
  const beads = kit.pool(beadGeo, condMat, FILM.beads + FILM.drips); kit.see(beads.mesh, 3);
  const beadSeeds = Array.from({ length: FILM.beads + FILM.drips }, () => ({ ph: rng(), k: rng() }));
  const hp = new T3.Vector3();
  let lastFilm = -1;
  // PTFE valve on the distillate line, a receiver on the bench, a second one at the bottoms outlet
  const valve = new T3.Mesh(keep(new T3.CylinderGeometry(0.014, 0.014, 0.05, 20)), ptfe); valve.position.set(0.26, yValve, 0); valve.castShadow = true; addOpaque(valve);
  const lever = new T3.Mesh(keep(new T3.BoxGeometry(0.05, 0.008, 0.008)), ptfe); lever.position.set(0.285, yValve, 0); addOpaque(lever);
  const recPts = [v2(0.0, 0.0), v2(0.07, 0.0), v2(0.075, 0.01), v2(0.05, 0.11), v2(0.017, 0.15), v2(0.02, 0.2), v2(0.027, 0.205), v2(0.02, 0.2), v2(0.0165, 0.15), v2(0.046, 0.105), v2(0.067, 0.012), v2(0.0, 0.006)];
  const receiver = kit.see(new T3.Mesh(keep(new T3.LatheGeometry(recPts, 48)), M.glassSkin("wall")), 10); receiver.position.set(0.52, 0.0, 0); receiver.visible = !total;
  const receiverB = kit.see(new T3.Mesh(receiver.geometry, M.glassSkin("wall")), 10); receiverB.position.set(0.31, 0.0, 0); receiverB.visible = !total;
  if (!total) pathTube([[RO - 0.01, 0.29, 0.0], [0.2, 0.29, 0.0], [0.31, 0.29, 0.0], [0.31, 0.2, 0]], 0.0085, tubeSkin, 4);
  // the reflux stream where the line enters, onto plate 1 (a falling thread)
  const thread = new T3.Mesh(unitBox, refluxLiq.mesh.material as T.Material); thread.scale.set(1e-4, 1e-4, 1e-4); kit.see(thread, 3);

  // ------------------------------------------------------------ bubbles, froth, boil
  const sphere = keep(new T3.IcosahedronGeometry(1, kit.tier.bubbleDetail));
  const NB = Math.floor(kit.tier.instances * 0.3), NF = Math.floor(kit.tier.instances * 0.62);
  const capB = Math.max(4, Math.floor(NB * 0.86 / Math.max(1, n))), capF = Math.max(4, Math.floor(NF / Math.max(1, n)));
  const capBoil = Math.max(8, NB - capB * n);
  const bubbles = kit.pool(sphere, M.bubble(), capB * n + capBoil), froth = kit.pool(sphere, M.froth(), capF * n);
  kit.see(bubbles.mesh, 4); kit.see(froth.mesh, 5);
  const bub = Array.from({ length: capB * n }, (_, i) => { const h = holeSpots[i % holeSpots.length]!; return { x: h[0], z: h[1], ph: rng(), v: 0.1 + 0.07 * rng(), w: rng() * 6.28, s: 0.8 + 0.6 * rng(), k: rng() }; });
  const fro = Array.from({ length: capF * n }, () => {
    let x = 0, z = 0;
    for (let g = 0; g < 50; g++) { const a = rng() * 6.283, r = (DRAW.ri - 0.004) * Math.sqrt(rng()); x = r * Math.cos(a); z = r * Math.sin(a); if (x < c - 0.006) break; }
    const u = Math.pow(rng(), 1.4);
    return { x, z, u, r: 0.0022 + 0.0028 * rng() + 0.0016 * u, w: rng() * 6.28, f: 2 + 5 * rng(), k: rng() };
  });
  const boil = Array.from({ length: capBoil }, () => {
    const a = rng() * 6.283, r = 0.085 * Math.sqrt(rng());
    return { x: r * Math.cos(a), z: r * Math.sin(a), ph: rng(), v: 0.18 + 0.1 * rng(), r: 0.0025 + 0.003 * rng(), k: rng() };
  });

  // ------------------------------------------------------------ the number of each stage, beside the glass (fixed size on screen)
  const P = makeParts(kit);
  const numbers = Array.from({ length: n + 1 }, (_, i) => {
    const t = buildTag(kit, P, { x: i < n ? -(RO + 0.035) : -(FLASK.r + 0.05), y: i < n ? yP[i]! + (weir ?? 0) / 2 : cy + 0.06, fov: 28, px: 12, fg: 0x000000 });
    t.set(String(i + 1)); return t;
  });

  // ------------------------------------------------------------ the schematic: its own flat drawing
  const sch = buildSchematic(kit, scene0, layout, disposables);

  let first = true;
  const lastFlow = { reflux: -1, dist: -1 };
  return {
    update(s, _dt, t) {
      if (first) { first = false; onFirst?.(); }
      const w = M.weights();
      const bandOn = w.augmented > 0.01 && w.schematic < 0.01;
      const Vmax = Math.max(1e-9, s.Vmax);
      drawDisp(s.QR);
      hazeMat.opacity = HAZE * (1 - w.schematic);
      const lq = weir ?? 0;
      let nb = 0, nf = 0;
      for (let j = 1; j <= n; j++) {
        const i = j - 1, sd = side[i]!;
        const x = at(s, K.x(j)) ?? 0;
        const tint = liqMats[i]!.userData.tint as T.Color; tint.copy(kit.ramp(rampPosition(x, 0, 1)));
        // a coloured band of the liquid, not a light tube: dimmed and half transparent
        (bandMats[i]!.color as T.Color).copy(at(s, K.flood(j)) > 0.5 ? kit.ramp(1).setRGB(0.84, 0.15, 0.16, T3.SRGBColorSpace) : kit.ramp(rampPosition(x, 0, 1)).multiplyScalar(0.7));
        bands[i]!.visible = bandOn;
        hatches[i]!.visible = bandOn && at(s, K.flood(j)) > 0.5;
        liqMeshes[i]!.scale.set(sd, Math.max(1e-4, lq - 0.0015), 1);
        surfMeshes[i]!.position.y = yP[i]! + lq - 0.0015; surfMeshes[i]!.scale.set(sd, 0.0015, 1); surfMeshes[i]!.visible = lq > 0;
        menisci[i]!.position.y = yP[i]! + lq; menisci[i]!.scale.set(sd, 1, 1); menisci[i]!.visible = lq > 0;
        // downcomer: backup above the plate below (the engine's, as a fraction of the spacing)
        const lowY = j < n ? yP[j]! + DRAW.clearance * fine : yBot - 0.02;
        const topY = yP[i]! + lq;
        const level = Math.min(topY - 0.002, Math.max(lowY + 0.004, (j < n ? yP[j]! : lowY) + at(s, K.backup(j)) * layout.spacing));
        dcMeshes[i]!.position.y = lowY; dcMeshes[i]!.scale.set(sd, Math.max(1e-4, level - lowY - 0.0015), 1);
        dcSurf[i]!.position.y = level - 0.0015; dcSurf[i]!.scale.set(sd, 0.0015, 1);
        // film over the weir lip: thickness follows L_j (ILLUSTRATIVE scale)
        const th = 0.0015 + 0.004 * clamp01(at(s, K.L(j)) / Math.max(1e-9, s.Lmax));
        const f = filmMeshes[i]!; f.visible = at(s, K.L(j)) > 0;
        f.scale.set(th, Math.max(1e-4, topY - level), f.scale.z); f.position.set(sd * (c + 0.003 + th / 2), (topY + level) / 2, 0);
        // bubbles in the liquid: count and speed follow the plate's vapour
        const fi = clamp01(at(s, K.froth(j))), speed = (at(s, K.V(j)) / Vmax);
        const act = Math.round(capB * fi);
        for (let q = 0; q < capB; q++) {
          const p = bub[i * capB + q]!, idx = i * capB + q;
          if (q >= act || lq <= 0) { bubbles.set(idx, 0, 0, 0, 0, 0, 0); continue; }
          const fr = (p.ph + t * p.v * (0.5 + speed) / Math.max(lq, 0.01)) % 1, r = (0.0016 + 0.0016 * fr) * p.s * small;
          bubbles.set(idx, sd * p.x + 0.0012 * fr * Math.sin(p.w + 19 * t), yP[i]! + 0.001 + fr * (lq - 0.001), p.z + 0.0012 * fr * Math.cos(p.w + 17 * t), r, r * (1 - 0.25 * fr), r);
          nb++;
        }
        //  Froth above the liquid: its height is ILLUSTRATIVE, the declared law of sceneParams.frothLaw on the
        //  engine's flood approach: the share of the free height, touching the plate above at 1; above 1 a share
        //  of the cells rises as drops through the plate above (carry-over).  The top plate's ceiling is the head.
        const approach = at(s, K.approach(j));
        const ceiling = j === 1 ? yTop - yP[0]! - 0.012 : layout.spacing - plateT;
        const top = frothTop(approach, lq, ceiling), carry = FROTH_LAW.entrainShare * frothLaw(approach).entrain;
        const rise = j === 1 ? 0.35 * layout.head.shell : 0.55 * layout.spacing, squeeze = j === 1 ? 0.45 : 1;
        const fa = Math.round(capF * fi), grow = small * (1 + 0.8 * frothLaw(approach).fill);
        HAZE_LAYERS.forEach((share, q) => {
          const hz = hazes[i * HAZE_LAYERS.length + q]!; hz.visible = lq > 0 && fi > 0 && top - lq > 0.002 && w.schematic < 0.99;
          hz.position.y = yP[i]! + lq; hz.scale.set(sd * 0.985, Math.max(1e-4, (top - lq) * share), 0.985);
        });
        for (let q = 0; q < capF; q++) {
          const p = fro[i * capF + q]!, idx = i * capF + q;
          if (q >= fa || lq <= 0) { froth.set(idx, 0, 0, 0, 0, 0, 0); continue; }
          if (p.k < carry) {
            const fr = (p.u + t * (0.16 + 0.12 * p.k / Math.max(1e-9, carry))) % 1, r = p.r * (0.75 - 0.35 * fr);
            froth.set(idx, squeeze * (sd * p.x) + 0.002 * Math.sin(p.w + p.f * t), yP[i]! + ceiling + fr * rise, squeeze * p.z + 0.002 * Math.cos(p.w + p.f * t), r, r * 1.25, r);
            nf++; continue;
          }
          //  cells crowd at the liquid and thin towards the top (p.u is biased low); the highest ones stop under the ceiling
          const y = Math.min(yP[i]! + ceiling - p.r, yP[i]! + lq - 0.004 + p.u * (top - lq + 0.004) + 0.0014 * Math.sin(p.w + p.f * t));
          froth.set(idx, sd * p.x + 0.0008 * Math.sin(p.w * 3 + p.f * t), y, p.z + 0.0008 * Math.cos(p.w * 5 + p.f * t), p.r * grow, p.r * grow, p.r * grow);
          nf++;
        }
      }
      void nb; void nf;
      // the flask: boiling follows the reboiler's boil-up against the largest stage vapour
      const bl = clamp01(s.boilup / Vmax);
      (flaskLiqMat.userData.tint as T.Color).copy(kit.ramp(rampPosition(at(s, K.x(n + 1)) ?? 0, 0, 1)));
      const nbo = Math.round(capBoil * bl);
      for (let q = 0; q < capBoil; q++) {
        const b = boil[q]!, idx = capB * n + q;
        if (q >= nbo) { bubbles.set(idx, 0, 0, 0, 0, 0, 0); continue; }
        const fr = (b.ph + t * b.v) % 1, y = cy - 0.07 + fr * (lvl - cy + 0.07), rr = Math.hypot(b.x, b.z);
        const k = rr > 0.07 ? 0.07 / rr : 1;
        bubbles.set(idx, b.x * k, y, b.z * k, b.r * (0.6 + 0.8 * fr), b.r * (0.6 + 0.8 * fr), b.r * (0.6 + 0.8 * fr));
      }
      bubbles.flush(); froth.flush();
      M.setWeights(M.weights());  // the liquids read their tint from userData at each weight update
      // the reflux and distillate lines: stream thickness follows the flow (ILLUSTRATIVE scale), rebuilt when it moves
      const rr = 0.0013 + 0.0036 * Math.sqrt(clamp01(s.reflux / Math.max(1e-9, s.reflux + s.D)));
      const dr = 0.0013 + 0.0036 * Math.sqrt(clamp01(s.D / Math.max(1e-9, s.reflux + s.D)));
      if (Math.abs(rr - lastFlow.reflux) > 1e-5) { refluxLiq.rebuild(rr); lastFlow.reflux = rr; }
      if (Math.abs(dr - lastFlow.dist) > 1e-5) { distLiq.rebuild(dr); lastFlow.dist = dr; }
      (refluxLiq.mesh.material.userData.tint as T.Color).copy(kit.ramp(rampPosition(at(s, K.y(1)), 0, 1)));
      thread.scale.set(rr * 1.6, Math.max(1e-4, yRef - (yP[0]! + lq)), rr * 1.6);
      thread.position.set(-RO + 0.012, (yRef + yP[0]! + lq) / 2, 0);
      //  the condensate film on the coil: sleeve thickness, beads and drips follow the engine's Q_C (ILLUSTRATIVE scale)
      const cf = condensateFilm(s.QC, filmRef_kW);
      filmSleeve.visible = cf.u > 0;
      if (cf.u > 0 && Math.abs(cf.thickness - lastFilm) > 2e-5) {
        filmSleeve.geometry.dispose(); filmSleeve.geometry = new T3.TubeGeometry(helix, 280, COIL.tube + cf.thickness, 8); lastFilm = cf.thickness;
      }
      const hang = COIL.tube + cf.thickness * 0.6;
      for (let q = 0; q < FILM.beads; q++) {
        const b = beadSeeds[q]!;
        if (q >= cf.beads) { beads.set(q, 0, 0, 0, 0, 0, 0); continue; }
        helix.getPoint(1 - ((b.ph + t * cf.speed * (0.7 + 0.6 * b.k)) % 1), hp);
        const r = 0.0019 + 0.0014 * b.k + 0.6 * cf.thickness;
        beads.set(q, hp.x, hp.y - hang, hp.z, r, r * 1.3, r);
      }
      for (let q = 0; q < FILM.drips; q++) {
        const b = beadSeeds[FILM.beads + q]!, idx = FILM.beads + q;
        if (q >= cf.drips) { beads.set(idx, 0, 0, 0, 0, 0, 0); continue; }
        const fr = (b.ph + t * (0.9 + 1.6 * cf.u)) % 1, r = 0.0018 + 0.0012 * b.k;
        beads.set(idx, COIL.r - 0.012 * fr, COIL.y0 - COIL.tube - fr * fr * 0.045, 0.004 * (b.k - 0.5), r, r * 1.5, r);
      }
      beads.flush();
      sch.update(s);
      //  the schematic writes the number in its own label
      numbers.forEach((q, i) => q.set(String(i + 1)));
      if (w.schematic > 0.01) numbers.forEach((q) => { q.sprite.visible = false; });
      else declutterTags(kit, P);
    },
    dispose() {
      sch.dispose();
      sceneObjs.forEach((o) => kit.scene.remove(o));
      disposables.forEach((d) => d.dispose());
      P.disposables.forEach((d) => d.dispose());
    },
  };
}

// ======================================================================= schematic

function buildSchematic(kit: Kit, scene: ColumnScene3d, layout: ColumnLayout, disposables: Array<{ dispose(): void }>) {
  const { THREE: T3, materials: M } = kit;
  const n = layout.nPlates, yP = layout.y, c = layout.chord, side = layout.side, ri = DRAW.ri;
  const weir = layout.weir ?? 0.03, yBot = 0.33, yTop = yP[0]! + layout.head.shell, yCone = yP[0]! + layout.head.cone, yCond = yP[0]! + layout.head.top;
  const cy = FLASK.cy, R0 = FLASK.r;
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const flat = (tris: number[], mat: T.Material, order: number) => {
    const g = keep(new T3.BufferGeometry());
    g.setAttribute("position", new T3.Float32BufferAttribute(tris, 3));
    const m = new T3.Mesh(g, mat); m.position.z = SCHEM_Z; m.renderOrder = order; m.frustumCulled = false;
    kit.scene.add(m); kit.schematicOnly(m); objs.push(m); return m;
  };
  const objs: T.Object3D[] = [];
  const INK = 0.007 * Math.max(0.5, layout.fine), turns = Math.round(7 * (yCond - yCone) / 0.5);
  const paper = M.schematicFill(0xe8eef2, 1), liquidFill = M.schematicFill(0xb4d3ea, 1), ink = M.schematicFill(0x1b2430, 1);
  const feedArrow = M.schematicFill(0x2f8f5b, 1), liqArrow = M.schematicFill(0x1f6fb5, 1), vapArrow = M.schematicFill(0xd9822b, 1);

  // outline of the glassware as one smooth closed path (silhouette only): flask + neck + column + cone + condenser
  const aa = Math.asin(ri / R0);
  const body: Pt[] = [[-ri, cy + Math.sqrt(R0 * R0 - ri * ri)], [-ri, yTop], [-RC_O, yCone], [-RC_O, yCond], [RC_O, yCond], [RC_O, yCone], [ri, yTop], [ri, cy + Math.sqrt(R0 * R0 - ri * ri)]];
  const flaskOutline = arc(0, cy, R0, Math.PI / 2 + aa, Math.PI / 2 + aa + (2 * Math.PI - 2 * aa), 140);
  // closed silhouette: start at the right neck, go along the flask round to the left neck, up the column, over the condenser, down
  const sil: Pt[] = [...flaskOutline.slice().reverse(), ...body];
  const silTris = stroke(sil, INK * 1.4, true);
  const interior = [...fan(flaskOutline), ...rect(-ri, cy + 0.05, ri, yTop), ...fan([[-ri, yTop], [-RC_O, yCone], [RC_O, yCone], [ri, yTop]]), ...rect(-RC_O, yCone, RC_O, yCond)];
  flat(interior, paper, 20);
  // liquid fills: each plate's clear liquid, each downcomer's backup (the page's heights, recomputed in update), the flask
  const liqMesh = flat(new Array(n * 18 + n * 18).fill(0), liquidFill, 21);
  const flaskLiqTris = fan(arc(0, cy, R0 - 0.003, Math.PI + 0.0, Math.PI * 2, 60).map(([x, y]) => [x, Math.min(y, cy + 0.025)] as Pt));
  flat(flaskLiqTris, liquidFill, 21);
  // plates (ink lines with the downcomer gap), weirs, aprons
  const lines: number[] = [...silTris];
  for (let j = 1; j <= n; j++) {
    const s = side[j - 1]!, y = yP[j - 1]!, lowY = j < n ? yP[j]! + DRAW.clearance * layout.fine : yBot;
    const xa = -s * ri, xb = s * c;
    lines.push(...stroke([[xa, y], [xb, y]], INK));
    lines.push(...stroke([[xb, y + weir], [xb, lowY]], INK * 0.8));
  }
  // coil as a zigzag of smooth strokes, the dividing funnel, the take-off lines
  const coilPts: Pt[] = [];
  for (let i = 0; i <= 140; i++) { const u = i / 140; coilPts.push([0.03 * Math.sin(u * turns * 2 * Math.PI), yCone + 0.06 + u * (yCond - yCone - 0.11)]); }
  lines.push(...stroke(coilPts, INK * 0.9));
  const yRef = yP[0]! + layout.head.reflux;
  lines.push(...stroke([[0, yCone + 0.04], [-0.24, yCone + 0.04], [-0.24, yRef], [-ri, yRef]], INK * 0.9));
  if (!scene.totalReflux) {
    lines.push(...stroke([[0, yCone + 0.04], [0.3, yCone + 0.04]], INK * 0.9));
    lines.push(...stroke([[ri, cy - 0.03], [0.3, cy - 0.03]], INK * 0.9));
  }
  flat(lines, ink, 24);
  // mantle
  flat(stroke(arc(0, cy, R0 + 0.02, Math.PI * 1.05, Math.PI * 1.95, 48), INK * 1.8), ink, 24);

  //  A flooded plate in the schematic: diagonal strokes over its spacing and the word in its label (shape and
  //  text, not colour alone).  Rebuilt when the set of flooded plates changes.
  const floodInk = M.schematicFill(0xa3161c, 1);
  const floodMesh = flat(new Array(9).fill(0), floodInk, 25);
  let floodKey = "";
  const floodHatch = (s: ColumnState) => {
    const on: number[] = [];
    for (let j = 1; j <= n; j++) if (at(s, K.flood(j)) > 0.5) on.push(j);
    const key = on.join(","); if (key === floodKey) return; floodKey = key;
    const tris: number[] = [];
    for (const j of on) {
      const y0 = yP[j - 1]! + weir, y1 = j === 1 ? yTop - 0.01 : yP[j - 2]! - 0.008 * layout.fine;
      for (let k = -ri - (y1 - y0); k < ri; k += 0.045) {
        // the 45 degree line x = k + (y - y0), cut to the box [-ri, ri] x [y0, y1]
        const ya = Math.max(y0, y0 + (-ri - k)), yb = Math.min(y1, y0 + (ri - k));
        if (yb - ya > 0.004) tris.push(...stroke([[k + (ya - y0), ya], [k + (yb - y0), yb]], INK * 1.1));
      }
    }
    const g = floodMesh.geometry; g.setAttribute("position", new T3.Float32BufferAttribute(tris.length ? tris : new Array(9).fill(0), 3)); g.computeBoundingSphere();
  };

  // arrows: vapour up the centre line, liquid down each plate's own downcomer, the feed from the right (arrows.ts)
  const mk = (m: T.Material) => flat(new Array(27).fill(0), m, 26);
  const arrowMeshes: T.Mesh[] = [];
  for (let i = 0; i < 2 * n + 2; i++) arrowMeshes.push(mk(i < n ? liqArrow : vapArrow));
  const arrowMat = (k: FlowArrow["kind"]) => (k === "liquid" ? liqArrow : k === "feed" ? feedArrow : vapArrow);
  const setTris = (m: T.Mesh, tris: number[]) => {
    const arr = new Float32Array(27); arr.set(tris.slice(0, 27));
    const g = m.geometry; g.setAttribute("position", new T3.Float32BufferAttribute(arr, 3)); g.computeBoundingSphere();
  };

  // labels
  const labels: Array<{ set(text: string): void; sprite: T.Sprite }> = [];
  const label = (text: string, x: number, y: number, h: number, align: "left" | "right" | "center" = "right") => {
    const cv = document.createElement("canvas"), g = cv.getContext("2d")!;
    const tex = keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
    //  Read on a headless render at 900 px: mip-mapped 56 px glyphs came out pale grey.  One filter level, a
    //  stroked glyph and no tone mapping keep the ink dark at the size the whole-column view draws it.
    tex.generateMipmaps = false; tex.minFilter = T3.LinearFilter;
    const mat = keep(new T3.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
    const sp = new T3.Sprite(mat); sp.position.set(x, y, SCHEM_Z + 0.01); sp.renderOrder = 30;
    let cur = "";
    const set = (t: string) => {
      if (t === cur) return; cur = t;
      const px = 56; g.font = `600 ${px}px system-ui, sans-serif`;
      const wd = Math.ceil(g.measureText(t).width) + 16; cv.width = wd; cv.height = px + 16;
      g.font = `600 ${px}px system-ui, sans-serif`; g.fillStyle = css(T3, 0x10161e); g.strokeStyle = css(T3, 0x10161e); g.lineWidth = 3; g.lineJoin = "round";
      g.textBaseline = "middle"; g.textAlign = "left"; g.strokeText(t, 8, (px + 16) / 2); g.fillText(t, 8, (px + 16) / 2);
      tex.needsUpdate = true;
      const wm = h * wd / (px + 16); sp.scale.set(wm, h, 1);
      sp.center.set(align === "right" ? 1 : align === "left" ? 0 : 0.5, 0.5);
    };
    set(text);
    kit.scene.add(sp); kit.schematicOnly(sp, (w) => { mat.opacity = w; }); objs.push(sp);
    labels.push({ set, sprite: sp }); return set;
  };
  //  Legible at 900 px on a tall column (review G7 row 27): the letter height grows with the height the whole-column
  //  view must frame (about 28 mm of letter per metre of frame, 0.11 m on a short one), and the text stands to the left of the glass.
  //  Closely drawn plates: a letter that fits between two of them, the same for every label of the drawing.
  const close = 0.88 * layout.spacing, stageLabelH = Math.min(close, Math.max(0.11, 0.028 * (n * layout.spacing + 1.4))), flowH = Math.min(close, 0.11);
  const near = layout.fine < 0.5, xD = near ? 0.12 : 0.33, xR = near ? 0.17 : 0.34, xB = near ? 0.17 : 0.33;
  const stageLabels = scene.plates.map((p) => {
    const y = p.isReboiler ? cy : yP[p.stage - 1]!;
    return label(plateLabel(p), -0.14, y, stageLabelH, "right");
  });
  const lC = label("", 0.12, yCond - 0.06, flowH, "left"), lR = label("", xR, cy + 0.07, flowH, "left");
  const lRef = label("", -0.27, (yRef + yCone + 0.04) / 2, flowH, "right"), lD = label("", xD, yCone + 0.08, flowH, "left"), lB = label("", xB, cy - 0.1, flowH, "left");
  const lFeed = label("", 0.3, yP[Math.max(0, scene.plates.findIndex((p) => p.isFeed))]! + 0.4 * layout.spacing, flowH, "left");

  return {
    update(s: ColumnState) {
      // plate liquid and downcomer backup fills
      const tris: number[] = [];
      for (let j = 1; j <= n; j++) {
        const sd = side[j - 1]!, y = yP[j - 1]!, lowY = j < n ? yP[j]! + DRAW.clearance * layout.fine : yBot;
        tris.push(...rect(Math.min(-sd * ri, sd * c), y, Math.max(-sd * ri, sd * c), y + weir));
        const level = Math.min(y + weir, (j < n ? yP[j]! : lowY) + at(s, K.backup(j)) * layout.spacing);
        tris.push(...rect(Math.min(sd * c, sd * ri), lowY, Math.max(sd * c, sd * ri), Math.max(lowY + 0.004, level)));
      }
      const g = liqMesh.geometry; const arr = new Float32Array(n * 36); arr.set(tris.slice(0, n * 36));
      g.setAttribute("position", new T3.Float32BufferAttribute(arr, 3));
      // arrows: width proportional to the flow, one scale
      const fi = Math.max(0, scene.plates.findIndex((p) => p.isFeed));
      flowArrows(layout, s, fi + 1, s.F, yCone).forEach((a, i) => { const m = arrowMeshes[i]!; m.material = arrowMat(a.kind); setTris(m, a.tris); });
      stageLabels.forEach((set, i) => {
        const p = scene.plates[i]!;
        set(`${at(s, K.flood(p.stage)) > 0.5 ? "flooded   " : ""}${p.stage}   ${(at(s, K.T(p.stage)) ?? p.T).toFixed(1)} K   x ${(at(s, K.x(p.stage)) ?? p.xLight).toFixed(3)}`);
      });
      floodHatch(s);
      lC(`Q_C  ${s.QC.toFixed(1)} kW   T_top ${s.TTop.toFixed(1)} K`);
      lR(`Q_R  ${s.QR.toFixed(1)} kW   T_bot ${s.TBot.toFixed(1)} K`);
      const fl = flowLabels(scene, s);
      lRef(fl.R); lD(fl.D); lB(fl.B); lFeed(fl.F);
    },
    dispose() { objs.forEach((o) => kit.scene.remove(o)); },
  };
}
