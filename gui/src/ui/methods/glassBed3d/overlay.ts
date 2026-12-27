// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The augmented mode of the glass bed (C705 A4): what no eye sees in a real
 *  column, drawn on the glass from the engine's profile at the instant shown.
 *
 *    two white rings and a bracket   the edges of the mass-transfer zone, where
 *                                    c/c_in is 0.95 and 0.05
 *    a magenta ring                  the stoichiometric front, L t / t_st
 *    a strip beside the glass        the gas, c/c_in, in the ramp of the particles
 *    a green ring                    the height the reader picked
 *
 *  Every position and every word comes from sceneParams.ts (overlayAt,
 *  zoneTexts), which asks case/glassBed.ts.  An edge without a position has no
 *  ring.  The particles themselves are painted by buildBed.ts.
 */
import type * as T from "three";
import type { Kit } from "../../glassLab/mountGlassLab.js";
import { rampRgb } from "../../glassLab/colourRamp.js";
import { DIAGRAM_INK } from "../../../theme/tokens.generated.js";
import { alongBed, fmtMillimetres } from "../../../case/glassBed.js";
import { BED, yOfZ, zoneTexts, type BedOverlay } from "./sceneParams.js";

const RO = BED.boreD / 2 + BED.wall;
const STRIP = { x: RO + 0.012, w: 0.01, rows: 60 } as const;
const BRACKET_X = -(RO + 0.013);
const TAG_H = 0.028;
/** The two rings with a label; the text of the label is a tint of its ring. */
const FRONT = 0xff1f9a, PICK = 0x12d66a;

export interface Overlay {
  /** `w` is the weight of the augmented mode, `zPick` the picked height (m from the inlet) or null. */
  update(o: BedOverlay | null, w: number, zPick: number | null): void;
  dispose(): void;
}

export function buildOverlay(kit: Kit): Overlay {
  const { THREE: T3 } = kit;
  const trash: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X): X => (trash.push(x), x);
  const mats: T.MeshBasicMaterial[] = [];
  const flat = (p: T.MeshBasicMaterialParameters): T.MeshBasicMaterial => {
    const m = keep(new T3.MeshBasicMaterial({ transparent: true, opacity: 0, ...p }));
    mats.push(m); return m;
  };
  const group = new T3.Group();
  const put = <M extends T.Object3D>(o: M): M => { group.add(o); return o; };

  const ring = (colour: number, tube: number): T.Mesh => {
    const m = put(new T3.Mesh(keep(new T3.TorusGeometry(RO + tube + 0.0006, tube, 10, 72)), flat({ color: colour })));
    m.rotation.x = Math.PI / 2; return m;
  };
  const trailing = ring(0xffffff, 0.0014), leading = ring(0xffffff, 0.0014), front = ring(FRONT, 0.0011), pick = ring(PICK, 0.0016);

  // the bracket: a post and two feet, scaled to the zone
  const barMat = flat({ color: 0xffffff });
  const bar = (w: number, h: number): T.Mesh => put(new T3.Mesh(keep(new T3.BoxGeometry(w, h, 0.0012)), barMat));
  const post = bar(0.0016, 1), foot0 = bar(0.009, 0.0016), foot1 = bar(0.009, 0.0016);

  // the gas beside the glass
  const stripGeo = keep(new T3.PlaneGeometry(STRIP.w, BED.L, 1, STRIP.rows));
  const stripCol = new T3.Float32BufferAttribute(new Float32Array(3 * stripGeo.attributes.position!.count), 3);
  stripGeo.setAttribute("color", stripCol);
  const strip = put(new T3.Mesh(stripGeo, flat({ vertexColors: true })));
  strip.position.set(STRIP.x + STRIP.w / 2, BED.y0 + BED.L / 2, 0.012);

  // small labels: a dark plate with one or two lines of text, drawn again only when the text changes
  const tag = (w: number, colour: string, rows = 1) => {
    const h = TAG_H * (rows === 1 ? 1 : 1.7);
    const cv = document.createElement("canvas"); cv.width = Math.round(w * 5000); cv.height = Math.round(h * 5000);
    const tex = keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
    const mesh = put(new T3.Mesh(keep(new T3.PlaneGeometry(w, h)), flat({ map: tex })));
    let shown = "";
    return {
      mesh,
      set(text: string, x: number, y: number) {
        mesh.visible = text !== "";
        mesh.position.set(x, y, 0.034);
        if (text === shown || text === "") return;
        shown = text;
        const g = cv.getContext("2d");
        if (!g) return;
        g.clearRect(0, 0, cv.width, cv.height);
        g.globalAlpha = 0.88; g.fillStyle = DIAGRAM_INK.dark.paper; g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1;
        g.fillStyle = colour; g.textAlign = "center"; g.textBaseline = "middle";
        const lines = text.split("\n"), dy = cv.height / lines.length;
        let px = dy * 0.86;
        g.font = `600 ${px}px system-ui, sans-serif`;
        const need = Math.max(...lines.map((l) => g.measureText(l).width));
        if (need > cv.width * 0.95) { px *= cv.width * 0.95 / need; g.font = `600 ${px}px system-ui, sans-serif`; }
        lines.forEach((l, i) => g.fillText(l, cv.width / 2, dy * (i + 0.53)));
      },
    };
  };
  const tint = (ring: number): string => new T3.Color(ring).lerp(new T3.Color(0xffffff), 0.3).getStyle();
  const zoneTag = tag(0.082, "white", 2), frontTag = tag(0.125, tint(FRONT), 2), pickTag = tag(0.105, tint(PICK)), gasTag = tag(0.105, "white");
  gasTag.set("gas c/c_in", STRIP.x + 0.054, BED.y0 + BED.L + 0.02);

  kit.see(group, 20);

  const c = new T3.Color();
  let last: BedOverlay | null = null;
  return {
    update(o, w, zPick) {
      group.visible = o !== null && w > 0.005;
      if (!o || !group.visible) return;
      for (const m of mats) m.opacity = w;
      const at = (m: T.Object3D, z: number | null): void => { m.visible = z !== null; if (z !== null) m.position.y = yOfZ(z); };
      const a = o.zone.trailing.z_m, b = o.zone.leading.z_m, words = zoneTexts(o);
      at(trailing, a); at(leading, b); at(front, o.front_m); at(pick, zPick);
      // the bracket spans what is inside the bed: from the inlet while the zone forms, to the outlet while it leaves
      const top = a ?? 0, foot = b ?? BED.L, drawn = words.label !== "";
      for (const m of [post, foot0, foot1]) m.visible = drawn;
      post.scale.y = Math.max(1e-4, foot - top); post.position.set(BRACKET_X, yOfZ((top + foot) / 2), 0.012);
      foot0.position.set(BRACKET_X + 0.004, yOfZ(top), 0.012); foot1.position.set(BRACKET_X + 0.004, yOfZ(foot), 0.012);
      zoneTag.set(words.label.replace(" ", "\n"), BRACKET_X - 0.046, yOfZ((top + foot) / 2));
      const x0 = STRIP.x + STRIP.w + 0.006;                       // the labels on the right start beside the strip
      frontTag.set(o.front_m === null ? "" : "stoichiometric\nfront", x0 + 0.0625, yOfZ(o.front_m ?? 0));
      if (zPick === null) pickTag.set("", 0, 0);
      else {
        const room = TAG_H * 1.4, off = o.front_m === null ? Infinity : zPick - o.front_m;
        pickTag.set(`z ${fmtMillimetres(zPick)}`, x0 + 0.0525, yOfZ(Math.abs(off) < room ? o.front_m! + (off < 0 ? -room : room) : zPick));
      }
      if (o === last) return;
      last = o;
      const pos = stripGeo.attributes.position!;
      for (let i = 0; i < pos.count; i++) {
        c.setRGB(...rampRgb(alongBed(o.profile.z_m, o.profile.cOverCin, BED.L / 2 - pos.getY(i))), T3.SRGBColorSpace);
        stripCol.setXYZ(i, c.r, c.g, c.b);
      }
      stripCol.needsUpdate = true;
    },
    dispose() { trash.forEach((x) => x.dispose()); },
  };
}
