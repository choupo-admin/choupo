// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C672 G4: the pure parts of the 3D column.  Defects each would have caught: an arrow whose width is not
// its flow (the diagram misreads the traffic), a pick card that shows a number the model does not carry,
// a downcomer whose area is not the declared fraction, a pinch drawn as a flow, a drawing scale that moves
// the engine's fractions of the spacing.
//   HAND: stage 1 vapour = D + reflux = 50 + 100 = 150 kmol/h; the segment test evaluates A(d) = r^2 acos(d/r) - d sqrt(r^2 - d^2)
//   at the returned chord and compares it with 0.12 pi r^2; a ribbon of width w and length 1 (each end extended by w/2) has area w (1 + w).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { RunResult } from "../src/adapters/SolverAdapter.js";
import { columnScene3d, deriveTraffic, readGlassColumn } from "../src/case/glassColumn.js";
import {
  arrowWidth, chordForAreaFraction, columnLayout, condensateFilm, DRAW, FILM, flowLabels, floodedStages, FROTH_LAW, frothLaw, frothTop, K, layoutKey,
  pickCard, plateLabel, stateFromScene,
} from "../src/ui/methods/glassColumn3d/sceneParams.js";
import { columnCamera } from "../src/ui/methods/glassColumn3d/buildColumn.js";
import { ENGINE_LINE, floodNote, ILLUSTRATIVE_LINE, scaleLine } from "../src/ui/methods/glassColumn3d/GlassColumn3D.js";
import { flowArrows } from "../src/ui/methods/glassColumn3d/arrows.js";
import { arc, rect, stroke, verticalArrow } from "../src/ui/methods/glassColumn3d/schematicShapes.js";

const fx = JSON.parse(readFileSync(new URL("./fixtures/c672_column35_glass_column.json", import.meta.url), "utf-8"));
const U = "column35";
const run = {
  status: "done", log: "", convergence: [], kpis: { [U]: fx.kpis },
  profiles: [{ unit: U, xAxis: fx.profile.xAxis, columns: fx.profile.columns, markers: fx.profile.markers }],
  columnParts: { [U]: fx.columnParts },
  streams: Object.entries(fx.streams).map(([name, s]) => ({ name, role: name === "feed" ? "feed" : "product", ...(s as object) })),
} as unknown as RunResult;
const col = readGlassColumn(run)!;
const hyd = { traySpacing_m: 0.5, weirHeight_m: 0.05, diameter_m: 1.35, downcomerAreaFraction: 0.12 };
const scene = columnScene3d(col, hyd);

const area = (tris: number[]): number => {
  let a = 0;
  for (let i = 0; i < tris.length; i += 9) {
    a += Math.abs((tris[i + 3]! - tris[i]!) * (tris[i + 7]! - tris[i + 1]!) - (tris[i + 6]! - tris[i]!) * (tris[i + 4]! - tris[i + 1]!)) / 2;
  }
  return a;
};

describe("downcomer geometry", () => {
  it("the chord cuts a segment of the declared area fraction", () => {
    const r = DRAW.ri, d = chordForAreaFraction(r, 0.12);
    const seg = r * r * Math.acos(d / r) - d * Math.sqrt(r * r - d * d);
    expect(seg / (Math.PI * r * r)).toBeCloseTo(0.12, 8);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(r);
  });
});

describe("layout from the model", () => {
  const l = columnLayout(scene);
  it("14 trays of a 15-stage column, one spacing, bottom deck at y0, downcomers alternate from the right", () => {
    expect(l.nPlates).toBe(14);
    expect(l.y[13]).toBeCloseTo(DRAW.y0, 12);
    expect(l.y[0]! - l.y[1]!).toBeCloseTo(l.spacing, 12);
    expect(l.side.slice(0, 4)).toEqual([1, -1, 1, -1]);
  });
  //  C672 (2): the industrial shell was drawn 0.18 m wide at the pilot's spacing, 1 to 7.5 across and 1 to 1.67 along: a
  //  thread 20 px wide in the whole view.  HAND: 0.18 / 1.35 = 0.1333; 0.50 m -> 66.7 mm; weir 50 mm -> 6.67 mm.
  it("one scale for the bore, the spacing and the weir: the industrial column at 1 to 7.5 in its own proportions", () => {
    expect(l.scale).toBeCloseTo(0.18 / 1.35, 12);
    expect(l.spacing).toBeCloseTo(0.5 / 7.5, 12);
    expect(l.weir).toBeCloseTo(0.05 / 7.5, 12);
    expect(l.spacing / (2 * DRAW.ri)).toBeCloseTo(0.5 / 1.35, 12);
  });
  it("the pilot stands at 1 to 1, and a case that declares no bore keeps the pilot's spacing", () => {
    const p = columnLayout(columnScene3d(col, { traySpacing_m: 0.3, weirHeight_m: 0.025, diameter_m: 0.18, downcomerAreaFraction: 0.12 }));
    expect([p.scale, p.fine]).toEqual([1, 1]);
    expect(p.spacing).toBeCloseTo(DRAW.spacing, 12);
    expect(p.weir).toBeCloseTo(0.025, 12);
    expect(columnLayout({ ...scene, geometry: { ...scene.geometry, diameter_m: null } }).spacing).toBeCloseTo(DRAW.spacing, 12);
  });
  //  the whole view: every plate, the head and the flask inside the frame, and two neighbouring plates far enough apart on a
  //  picture 640 px high for a stage number 18 px high to stand beside each
  it("the whole view of the industrial column holds everything and keeps its plates apart; the close view comes nearer", () => {
    const px = (v: "whole" | "plate", narrow = false) => {
      const c = columnCamera(l, v, 8, { narrow }), d = Math.hypot(...c.position.map((q, i) => q - c.target[i]!));
      return { perM: 640 / (2 * d * Math.tan((c.fov / 2) * Math.PI / 180)), half: d * Math.tan((c.fov / 2) * Math.PI / 180), y: c.target[1] };
    };
    const w = px("whole");
    expect(w.y + w.half).toBeGreaterThan(l.y[0]! + l.head.top);
    expect(w.y - w.half).toBeLessThan(0);
    expect(w.perM * l.spacing).toBeGreaterThan(18);
    expect(w.perM * 2 * DRAW.ri).toBeGreaterThan(50);
    expect(px("plate").perM).toBeGreaterThan(3 * w.perM);
  });
  it("no declared hydraulics: no weir, so no liquid is drawn", () => {
    const bare = columnLayout(columnScene3d(col));
    expect(bare.weir).toBeNull();
  });
  it("the key changes with the structure, not with a number", () => {
    expect(layoutKey(scene)).toBe(layoutKey(columnScene3d(col, hyd)));
    expect(layoutKey(scene)).not.toBe(layoutKey(columnScene3d(col)));
  });
});

describe("arrows: width proportional to the flow", () => {
  const t = deriveTraffic(col);
  if (t.refused !== undefined) throw new Error("fixture has a derivable traffic");
  const Lmax = Math.max(...t.L.filter((v): v is number => v !== null));
  it("width(2 f) = 2 width(f), the largest flow gets the maximum, null (a pinch) gets none", () => {
    expect(arrowWidth(40, 100, 0.09)).toBeCloseTo(0.036, 12);
    expect(arrowWidth(80, 100, 0.09)).toBeCloseTo(2 * arrowWidth(40, 100, 0.09), 12);
    expect(arrowWidth(100, 100, 0.09)).toBeCloseTo(0.09, 12);
    expect(arrowWidth(null, 100, 0.09)).toBe(0);
    expect(arrowWidth(5, 0, 0.09)).toBe(0);
  });
  it("on the fixture, the widths of two stages are in the ratio of their L_j", () => {
    const a = t.L[0]!, b = t.L[9]!;
    expect(arrowWidth(b, Lmax, 0.09) / arrowWidth(a, Lmax, 0.09)).toBeCloseTo(b / a, 12);
  });
  it("the drawn shaft is that wide, the head wider, and a zero width draws nothing", () => {
    const w = 0.03, a = verticalArrow(0, 0, 0.3, w);
    expect(a.shaftWidth).toBe(w);
    const xs = a.tris.filter((_, i) => i % 3 === 0);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(w);
    expect(verticalArrow(0, 0, 0.3, 0).tris).toHaveLength(0);
  });
  it("a stroke covers length x width", () => {
    expect(area(stroke([[0, 0], [1, 0]], 0.01))).toBeCloseTo(0.01 * (1 + 0.01), 9);  // extended by half a width at each end
    expect(area(rect(0, 0, 2, 3))).toBeCloseTo(6, 12);
    expect(arc(0, 0, 1, 0, Math.PI, 10)).toHaveLength(11);
  });
});

describe("the flat state is the model's", () => {
  const s = stateFromScene(scene);
  it("stage values equal the model's, key by key", () => {
    for (const p of scene.plates) {
      expect(s[K.x(p.stage)]).toBe(p.xLight);
      expect(s[K.T(p.stage)]).toBe(p.T);
      expect(s[K.L(p.stage)]).toBe(p.downcomerFlow_kmolh ?? 0);
      expect(s[K.V(p.stage)]).toBe(p.vapourFlow_kmolh ?? 0);
    }
    expect(s.QR).toBeCloseTo(1328.325, 2);
    expect(s.QC).toBeCloseTo(-1307.886, 2);
    expect(s.D).toBeCloseTo(50, 9);
  });
  it("the top vapour is D + reflux = 150 kmol/h (hand) and Lmax/Vmax are the largest stage flows", () => {
    expect(s[K.V(1)]).toBeCloseTo(150, 6);
    expect(s.Vmax).toBe(Math.max(...Object.keys(s).filter((k) => /^V\d+$/.test(k)).map((k) => s[k]!)));
  });
});

describe("pick card", () => {
  it("shows T, x, y, L and V of the clicked stage exactly as the fixture and the model give them", () => {
    const card = pickCard(scene, 5)!;
    const profile = fx.profile.columns;
    const get = (l: string) => card.rows.find((r) => r.label.startsWith(l))!.value;
    expect(get("T")).toBe(`${profile["T"][4].toFixed(2)} K`);
    expect(get("x ")).toBe(profile["x_benzene"][4].toFixed(4));
    expect(get("y ")).toBe(profile["y_benzene"][4].toFixed(4));
    const t = deriveTraffic(col);
    if (t.refused !== undefined) throw new Error("derivable");
    expect(get("L leaving")).toBe(`${t.L[4]!.toFixed(2)} kmol/h`);
    expect(get("V leaving")).toBe(`${t.V[4]!.toFixed(2)} kmol/h`);
    expect(card.note).toMatch(/page/);
  });
  it("a stage that does not exist has no card; the reboiler's card says so", () => {
    expect(pickCard(scene, 99)).toBeNull();
    expect(pickCard(scene, 15)!.title).toMatch(/reboiler/);
  });
  it("a plate label carries stage, T and x", () => {
    expect(plateLabel(scene.plates[0]!)).toBe(`1   354.4 K   x 0.944`);
  });
});

describe("schematic arrows, as a classroom diagram (C672 G4b)", () => {
  const layout = columnLayout(scene), s = stateFromScene(scene);
  const arrows = flowArrows(layout, s, 8, s.D + s.B, 5);
  const xs = (a: { tris: number[] }) => a.tris.filter((_, i) => i % 3 === 0);
  it("every vapour arrow is on the centre line, every liquid arrow inside its own downcomer, the same on every plate", () => {
    for (const a of arrows.filter((q) => q.kind === "vapour")) expect(a.x).toBe(0);
    for (const a of arrows.filter((q) => q.kind === "liquid")) {
      const sd = layout.side[a.stage - 1]!, ri = DRAW.ri;
      expect(Math.sign(a.x)).toBe(sd);
      for (const x of xs(a)) { expect(Math.abs(x)).toBeGreaterThan(layout.chord - 1e-9); expect(Math.abs(x)).toBeLessThan(ri + 1e-9); }
    }
  });
  it("one scale: width / flow is the same for every vapour, liquid and feed arrow", () => {
    const k = arrows.filter((a) => a.flow > 0).map((a) => a.width / a.flow);
    for (const v of k) expect(v).toBeCloseTo(k[0]!, 12);
  });
  it("the reboiler's boil-up arrow is drawn at its own flow (V_boilup 138 against stage vapours of about 142), not tiny", () => {
    const bottom = arrows.find((a) => a.kind === "vapour" && a.stage === layout.nPlates + 1)!;
    expect(bottom.flow).toBeCloseTo(scene.boilup_kmolh, 9);
    const upper = arrows.find((a) => a.kind === "vapour" && a.stage === layout.nPlates)!;
    expect(bottom.width / upper.width).toBeGreaterThan(0.9);
    expect(bottom.width / upper.width).toBeLessThan(1.1);
    // the defect seen on the first render: the arrow was drawn about half as long as its neighbours (mostly head)
    const ys = (a: { tris: number[] }) => a.tris.filter((_, i) => i % 3 === 1);
    const len = (a: { tris: number[] }) => Math.max(...ys(a)) - Math.min(...ys(a));
    expect(len(bottom)).toBeGreaterThan(0.6 * len(upper));
  });
  it("the feed arrow stands at the feed plate and carries F", () => {
    const f = arrows.find((a) => a.kind === "feed")!;
    expect(f.stage).toBe(8);
    expect(f.flow).toBeCloseTo(s.D + s.B, 9);
    expect(f.width).toBeGreaterThan(0);
  });
});

//  Review G7 (2026-12-20, docs/reviews/2026-12-20-c672-g7-illustrative-review.md): what the scene says is the
//  engine's is read from the run, and what is drawn for the eye is said on screen.
describe("engine or illustrative (review G7)", () => {
  const s = stateFromScene(scene);
  it("the schematic's R is the engine's KPI and its F the engine's feed stream, not a quotient or a sum of the page", () => {
    expect(scene.refluxRatio).toBe(fx.kpis.R);
    expect(scene.feedOrigin).toBe("engine");
    expect(scene.feed_kmolh).toBeCloseTo(fx.streams.feed.F * 3600, 9);
    const l = flowLabels(scene, s);
    expect(l.R).toBe(`R  ${fx.kpis.R.toFixed(2)}`);
    expect(l.F).not.toMatch(/page/);
    expect(l.F).toMatch(/stage 8/);
  });
  it("a run without a feed stream labels its F as the page's D + B", () => {
    const noFeed = columnScene3d(readGlassColumn({ ...run, streams: [] } as unknown as RunResult)!, hyd);
    expect(noFeed.feedOrigin).toBe("page");
    expect(flowLabels(noFeed, stateFromScene(noFeed)).F).toMatch(/= D \+ B \(page\)/);
  });
  it("the card of a rated plate carries the engine's flood approach, pressure drop and backup, and says the froth height is illustrative", () => {
    const card = pickCard(scene, 5)!, c = fx.profile.columns;
    const get = (l: string) => card.rows.find((r) => r.label === l)!;
    expect(get("flood approach").value).toBe(c["floodApproach"][4].toFixed(3));
    expect(get("pressure drop").value).toBe(`${c["dP_Pa"][4].toFixed(0)} Pa`);
    expect(get("downcomer backup").value).toBe(`${c["h_backup_mm"][4].toFixed(1)} mm`);
    expect(get("flood approach").origin).toBe("engine");
    expect(card.note).toMatch(/Froth height: illustrative/);
    expect(card.note).toMatch(/declared weir, 50 mm/);
    expect(pickCard(scene, 15)!.rows.some((r) => r.label === "flood approach")).toBe(false);
  });
  it("the drawing scale is said when the declared bore is not the drawn one, and only then", () => {
    expect(scaleLine(scene)).toMatch(/1 to 7\.5: the bore of 1\.35 m, the plate spacing of 0\.50 m/);
    expect(scaleLine(columnScene3d(col, { ...hyd, diameter_m: 2 * DRAW.ri }))).toBeNull();
  });
  it("the legend names every illustrative item of the design's table and the flood note keeps the stage model honest", () => {
    for (const w of ["froth", "height", "bubble", "film", "ripples", "reflux", "flask", "coil"]) expect(ILLUSTRATIVE_LINE).toContain(w);
    expect(ENGINE_LINE).toMatch(/flood approach/);
    expect(floodedStages(scene)).toEqual([]);
    expect(floodNote([3, 4])).toMatch(/plates 3, 4.*illustrative.*ideal stage/);
  });
});

//  C672, review G7 rows 9 and 21.  Defects each would have caught: a plate at flood approach 1 drawn with froth to
//  HALF the free height (the code before this slice; a flooded plate did not look flooded), carry-over drawn below
//  flooding, a condensate film that stays the same when the engine's condenser duty doubles, a film drawn on a
//  condenser with no duty, the sign of Q_C (the engine prints it negative) read as "no film".
//    HAND: weir 25 mm, ceiling 296 mm: free height 271 mm; approach 0.5 -> top 25 + 135.5 = 160.5 mm; approach 1.109 (the
//    knob fixture's last tray) -> entrain (1.109 - 1) / 0.25 = 0.436; film at |Q_C| = 16.5 kW against 33 kW: u = 0.5,
//    thickness 0.6 + 0.5 * 1.8 = 1.5 mm, 22 of 44 beads.
describe("illustrative froth law on the engine's flood approach", () => {
  it("rises linearly with the approach and touches the plate above at 1", () => {
    expect(frothLaw(0).fill).toBe(0);
    expect(frothLaw(0.5).fill).toBeCloseTo(0.5, 12);
    expect(frothLaw(1).fill).toBe(1);
    expect(frothTop(0.5, 0.025, 0.296)).toBeCloseTo(0.1605, 12);
    expect(frothTop(1, 0.025, 0.296)).toBeCloseTo(0.296, 12);
    expect(frothTop(1.109, 0.025, 0.296)).toBeCloseTo(0.296, 12);
    expect(frothTop(0, 0.025, 0.296)).toBeCloseTo(0.025, 12);
  });
  it("carries drops through the plate above only past 1, growing to its full share over the declared span", () => {
    expect(frothLaw(0.99).entrain).toBe(0);
    expect(frothLaw(1).entrain).toBe(0);
    expect(frothLaw(1.109).entrain).toBeCloseTo(0.436, 12);
    expect(frothLaw(1 + FROTH_LAW.entrainSpan).entrain).toBe(1);
    expect(frothLaw(3).entrain).toBe(1);
    expect(frothLaw(Number.NaN)).toEqual({ fill: 0, entrain: 0 });
  });
  it("the scene state carries the engine's approach unclamped, the model's own number", () => {
    const st = stateFromScene(scene);
    for (const p of scene.plates) expect(st[K.approach(p.stage)]).toBe(p.floodApproach ?? 0);
    expect(st[K.approach(1)]).toBeCloseTo(fx.profile.columns.floodApproach[0], 12);
  });
});

describe("illustrative condensate film on the engine's condenser duty", () => {
  it("thickness, beads and speed are linear in |Q_C| over the reference and clamp at a full film", () => {
    const half = condensateFilm(-16.5, 33), full = condensateFilm(-33, 33), over = condensateFilm(-80, 33);
    expect(half.u).toBeCloseTo(0.5, 12);
    expect(half.thickness).toBeCloseTo(0.0015, 12);
    expect(half.beads).toBe(22);
    expect(full.thickness).toBeCloseTo(FILM.max, 12);
    expect(full.beads).toBe(FILM.beads);
    expect(over).toEqual(full);
    expect(half.speed).toBeLessThan(full.speed);
  });
  it("the sign of the duty does not matter; no duty or no reference draws nothing", () => {
    expect(condensateFilm(16.5, 33)).toEqual(condensateFilm(-16.5, 33));
    expect(condensateFilm(0, 33).thickness).toBe(0);
    expect(condensateFilm(-16.5, 0).beads).toBe(0);
    expect(condensateFilm(Number.NaN, 33).u).toBe(0);
  });
  it("the fixture's own duty draws a thicker film than half of it", () => {
    const q = stateFromScene(scene).QC;
    expect(q).toBe(fx.kpis.Q_condenser_kW);
    expect(condensateFilm(q, 2650).thickness).toBeGreaterThan(condensateFilm(q / 2, 2650).thickness);
  });
  it("the list under the picture names both laws as illustrative and their triggers as the engine's", () => {
    expect(ILLUSTRATIVE_LINE).toMatch(/touches the plate above at 1/);
    expect(ILLUSTRATIVE_LINE).toMatch(/condensate film/);
    expect(ENGINE_LINE).toMatch(/condenser duty/);
  });
});
