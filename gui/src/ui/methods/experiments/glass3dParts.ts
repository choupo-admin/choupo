// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Instruments shared by the glass scenes of the thermo experiments (C679 L4,
 *  L5): a dial gauge and a liquid-in-glass thermometer on the glass lab kit.
 *  Geometry and textures only; the value each shows is set by the scene's
 *  update from numbers its pure mapping (throttleScene.ts, boilScene.ts)
 *  derived from engine rows.
 */
import type * as T from "three";
import type { Kit } from "../../glassLab/mountGlassLab.js";

const css = (T3: typeof import("three"), n: number) => new T3.Color(n).getStyle();

export interface Parts {
  /** objects the owner removes at dispose */
  objs: T.Object3D[];
  /** geometries, textures and materials the owner disposes */
  disposables: Array<{ dispose(): void }>;
  addOpaque<O extends T.Object3D>(o: O): O;
  keep<X extends { dispose(): void }>(x: X): X;
  /** the labels of fixed screen size, for `declutterTags` */
  tags: Tag[];
  mesh(g: T.BufferGeometry, m: T.Material, x?: number, y?: number, z?: number, shadow?: boolean): T.Mesh;
}

/** The render order of an object that must stay drawn in the schematic view: above the backdrop (-1) and the glass (3-15). */
export const OVERLAY_ORDER = 20;

/**
 *  `overlay: true` keeps what `addOpaque` adds VISIBLE in the schematic view.  The schematic backdrop is a transparent quad
 *  drawn with no depth test after every opaque object, so an opaque mesh (a thermometer, a dial, an arrow, a pipe) is painted
 *  over and "fades away" (heat pump, 2026-12-21).  With `overlay` every mesh added is marked transparent at opacity 1 and
 *  given a render order after the backdrop: the same pixels in the other views, drawn on top of the paper in the schematic.
 */
export function makeParts(kit: Kit, opts: { overlay?: boolean } = {}): Parts {
  const { THREE: T3 } = kit;
  const objs: T.Object3D[] = [], disposables: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const addOpaque = <O extends T.Object3D>(o: O): O => {
    kit.scene.add(o); objs.push(o);
    if (opts.overlay) o.traverse((c) => {
      const m = c as T.Mesh;
      if (!m.isMesh) return;
      m.renderOrder = Math.max(m.renderOrder, OVERLAY_ORDER);
      for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { mat.transparent = true; mat.needsUpdate = true; }
    });
    return o;
  };
  const mesh = (g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, shadow = true) => {
    const o = new T3.Mesh(keep(g), m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
  };
  return { objs, disposables, addOpaque, keep, mesh, tags: [] };
}

export interface DialSpec {
  x: number; y: number; r: number; max: number; unit: string; caption: string;
  /** tick every `minor`, numbered every `major` (same unit as `max`) */
  minor: number; major: number;
  /** the ticks one by one, for a scale that is not even (a logarithmic one); `minor` and `major` are then not read */
  ticks?: readonly { v: number; major: boolean }[];
  /** needle angle, rad clockwise from 12 o'clock, of a value */
  angleOf(v: number): number;
  /** the pickable id */
  id: string;
  /** a steel pipe from this height up to the dial (a stem) */
  stemFromY?: number;
  /** length of the needle, m (default 0.046, made for a dial of 0.055) */
  needle?: number;
}

/** A dial gauge facing +z; returns the setter of the needle. */
export function buildDial(kit: Kit, P: Parts, d: DialSpec): (value: number) => void {
  const { THREE: T3, materials: M } = kit;
  const steel = M.steel();
  if (d.stemFromY !== undefined) P.addOpaque(P.mesh(new T3.CylinderGeometry(0.005, 0.005, d.y - d.stemFromY, 16), steel, d.x, (d.y + d.stemFromY) / 2, 0));
  const housing = P.mesh(new T3.CylinderGeometry(d.r + 0.004, d.r + 0.004, 0.03, 64), steel, d.x, d.y, 0);
  housing.rotation.x = Math.PI / 2; P.addOpaque(housing); kit.pickable(housing, d.id);
  const cv = document.createElement("canvas"); cv.width = cv.height = 512;
  {
    const g = cv.getContext("2d")!, c = 256;
    g.fillStyle = css(T3, 0xf4f2ec); g.fillRect(0, 0, 512, 512);
    g.strokeStyle = css(T3, 0x1b2430); g.fillStyle = css(T3, 0x1b2430); g.textAlign = "center"; g.textBaseline = "middle";
    const even = () => Array.from({ length: Math.round(d.max / d.minor) + 1 }, (_, k) => {
      const v = k * d.minor;
      return { v, major: Math.abs(v / d.major - Math.round(v / d.major)) < 1e-9 };
    });
    for (const { v, major } of d.ticks ?? even()) {
      const a = d.angleOf(v), sx = Math.sin(a), sy = -Math.cos(a);
      g.lineWidth = major ? 6 : 3; g.beginPath(); g.moveTo(c + sx * 218, c + sy * 218); g.lineTo(c + sx * (major ? 178 : 198), c + sy * (major ? 178 : 198)); g.stroke();
      if (major) { g.font = "700 40px system-ui, sans-serif"; g.fillText(String(Number(v.toPrecision(3))), c + sx * 136, c + sy * 136); }
    }
    g.font = "700 40px system-ui, sans-serif"; g.fillText(d.unit, c, c + 105);
    g.font = "500 28px system-ui, sans-serif"; g.fillText(d.caption, c, c + 150);
  }
  const tex = P.keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace; tex.anisotropy = 8;
  P.addOpaque(P.mesh(new T3.CircleGeometry(d.r, 64), P.keep(new T3.MeshBasicMaterial({ map: tex, toneMapped: false })), d.x, d.y, 0.0155, false));
  const nl = d.needle ?? 0.046, needleGeo = P.keep(new T3.BoxGeometry(0.003, nl, 0.0015)); needleGeo.translate(0, nl * 0.348, 0);
  const needle = P.mesh(needleGeo, P.keep(new T3.MeshBasicMaterial({ color: 0xc0392b, toneMapped: false })), d.x, d.y, 0.0175, false); P.addOpaque(needle);
  const cover = kit.see(new T3.Mesh(P.keep(new T3.CircleGeometry(d.r + 0.002, 64)), M.glassSkin("tube")), 12);
  cover.position.set(d.x, d.y, 0.021);
  return (value) => { needle.rotation.z = -d.angleOf(value); };
}

export interface ThermoSpec {
  x: number; bulbY: number; len: number; lo: number; hi: number; step: number; major: number;
  /** the stem is held on a steel foot from the bench (false: it dips into an apparatus) */
  foot: boolean; id: string; unit?: string;
}

/** A liquid-in-glass thermometer with its scale board; returns the setter of the column. */
export function buildThermometer(kit: Kit, P: Parts, s: ThermoSpec): (frac: number) => void {
  const { THREE: T3, materials: M } = kit;
  const steel = M.steel();
  const bh = s.len + 0.06, cy = s.bulbY + s.len / 2;
  const board = new T3.Mesh(P.keep(new T3.BoxGeometry(0.07, bh, 0.006)), P.keep(new T3.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.6 })));
  board.position.set(s.x, cy, -0.04); board.castShadow = true; P.addOpaque(board);
  const W = 140, H = Math.round(bh * 2000), sc = document.createElement("canvas"); sc.width = W; sc.height = H;
  {
    const g = sc.getContext("2d")!; g.fillStyle = css(T3, 0xf0eee8); g.fillRect(0, 0, W, H);
    g.strokeStyle = css(T3, 0x1b2430); g.fillStyle = css(T3, 0x1b2430); g.textBaseline = "middle";
    for (let t = s.lo; t <= s.hi + 1e-9; t += s.step) {
      const frac = (t - s.lo) / (s.hi - s.lo), yw = s.bulbY + 0.01 + frac * s.len;
      const y = H * (1 - (yw - (cy - bh / 2)) / bh);
      const major = Math.abs((t - s.lo) / s.major - Math.round((t - s.lo) / s.major)) < 1e-9; g.lineWidth = major ? 3 : 2;
      g.beginPath(); g.moveTo(44, y); g.lineTo(major ? 66 : 58, y); g.stroke();
      if (major) { g.font = "700 24px system-ui, sans-serif"; g.textAlign = "left"; g.fillText(String(t), 72, y); }
    }
    g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center"; g.fillText(s.unit ?? "K", 70, 22);
  }
  const tex = P.keep(new T3.CanvasTexture(sc)); tex.colorSpace = T3.SRGBColorSpace; tex.anisotropy = 8;
  P.addOpaque(P.mesh(new T3.PlaneGeometry(0.07, bh), P.keep(new T3.MeshBasicMaterial({ map: tex, toneMapped: false })), s.x, cy, -0.0369, false));
  if (s.foot) {
    P.addOpaque(P.mesh(new T3.CylinderGeometry(0.006, 0.006, s.bulbY, 20), steel, s.x, s.bulbY / 2, -0.016));
    P.addOpaque(P.mesh(new T3.CylinderGeometry(0.04, 0.04, 0.012, 40), steel, s.x, 0.006, -0.016));
  }
  const tube = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(0.0065, 0.0065, s.len + 0.03, 20)), M.glassSkin("tube")), 12);
  tube.position.set(s.x, s.bulbY + 0.015 + s.len / 2, 0); kit.pickable(tube, s.id);
  const bulb = kit.see(new T3.Mesh(P.keep(new T3.SphereGeometry(0.0125, 24, 16)), M.glassSkin("tube")), 12); bulb.position.set(s.x, s.bulbY, 0);
  const fluid = P.keep(new T3.MeshStandardMaterial({ color: 0xb3202a, roughness: 0.25, emissive: 0x3a0608 }));
  P.addOpaque(P.mesh(new T3.SphereGeometry(0.0095, 24, 16), fluid, s.x, s.bulbY, 0, false));
  const column = P.mesh(new T3.CylinderGeometry(0.0033, 0.0033, 1, 16), fluid, s.x, s.bulbY, 0, false); P.addOpaque(column);
  return (frac) => {
    const hf = 0.012 + Math.min(1, Math.max(0, frac)) * s.len;
    column.scale.set(1, hf, 1); column.position.y = s.bulbY + hf / 2;
  };
}

/** The tint of a fluid volume: an unlit, see-through material that shows the ramp colour in every tier and view (the colour bar
 *  beside the scene reads it); in the real-glass view it is nearly colourless.  `set` is called every frame. */
export function buildTintBody(kit: Kit, P: Parts, opacity = 0.85): { material: T.MeshBasicMaterial; set(c: T.Color): void } {
  const { THREE: T3 } = kit;
  const material = P.keep(new T3.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, toneMapped: false }));
  const clear = new T3.Color(0xe4eef2);
  return { material, set(c) {
    const w = kit.materials.weights(), k = Math.min(1, w.augmented + w.schematic);
    material.color.copy(clear).lerp(c, k); material.opacity = 0.18 + (opacity - 0.18) * k;
  } };
}

/** A tinted solid (a tube, a pipe): the colour mostly emitted, so that it matches the colour bar and still shows its shape. */
export function paintSolid(m: T.MeshStandardMaterial, c: T.Color): void {
  m.color.copy(c).multiplyScalar(0.3); m.emissive.copy(c).multiplyScalar(0.6);
}

/** A placed label: its sprite, its size on screen (px) and its rank (a reading outranks the name of a part). */
export interface Tag { sprite: T.Sprite; size(): [number, number]; rank: number }

export interface ScreenBox { x: number; y: number; w: number; h: number; rank: number }
/** Which labels to show: taken by rank then order, a label that would cover one already shown, or leave the picture, is left out. */
export function visibleBoxes(boxes: readonly ScreenBox[], width: number, height: number): boolean[] {
  const shown: ScreenBox[] = [], out = boxes.map(() => false);
  for (const i of boxes.map((_, k) => k).sort((a, b) => boxes[b]!.rank - boxes[a]!.rank || a - b)) {
    const b = boxes[i]!;
    if (b.x - b.w / 2 < 0 || b.x + b.w / 2 > width || b.y - b.h / 2 < 0 || b.y + b.h / 2 > height) continue;
    if (shown.some((s) => Math.abs(s.x - b.x) * 2 < s.w + b.w && Math.abs(s.y - b.y) * 2 < s.h + b.h)) continue;
    shown.push(b); out[i] = true;
  }
  return out;
}
/** Hide the labels that would overlap or be cut (a narrow picture keeps the readings it can show whole; the card and the tables carry all). */
export function declutterTags(kit: Kit, P: Parts): void {
  const { clientWidth: W, clientHeight: H } = kit.renderer.domElement;
  if (!W || !H) return;
  kit.camera.updateMatrixWorld();
  const boxes = P.tags.map((t) => {
    const v = t.sprite.position.clone().project(kit.camera), [w, h] = t.size();
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, w, h, rank: t.rank };
  });
  visibleBoxes(boxes, W, H).forEach((on, i) => { P.tags[i]!.sprite.visible = on; });
}

export interface TagSpec { x: number; y: number; z?: number; rank?: number; /** vertical field of view of the scene camera, degrees */ fov: number; /** text height on screen, px */ px?: number; bg?: number; fg?: number }

/** A label of FIXED SCREEN SIZE (one or two lines, split at "\n"): the text is `px` high whatever the size the scene is drawn at.
 *  The setter is called every frame; it redraws only when the text changes. */
export function buildTag(kit: Kit, P: Parts, d: TagSpec): { sprite: T.Sprite; set(text: string): void } {
  const { THREE: T3 } = kit;
  const px = d.px ?? 12, R = 4, font = `600 ${px * R}px system-ui, sans-serif`;
  const cv = document.createElement("canvas");
  const material = P.keep(new T3.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, toneMapped: false }));
  const sprite = new T3.Sprite(material); sprite.position.set(d.x, d.y, d.z ?? 0); kit.see(sprite, 30);
  let last = "", w = 1, h = 1;
  P.tags.push({ sprite, size: () => [w, h], rank: d.rank ?? 1 });
  return { sprite, set(text: string) {
    if (text !== last) {
      last = text;
      const lines = text.split("\n"), g = cv.getContext("2d")!;
      g.font = font;
      cv.width = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 8 * R; cv.height = Math.ceil(px * R * (1.2 * lines.length + 0.3));
      g.fillStyle = css(T3, d.bg ?? 0xffffff); g.globalAlpha = 0.9; g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1;
      g.fillStyle = css(T3, d.fg ?? 0x1b2430); g.font = font; g.textAlign = "center"; g.textBaseline = "middle";
      lines.forEach((l, i) => g.fillText(l, cv.width / 2, px * R * (0.75 + 1.2 * i)));
      w = cv.width / R; h = cv.height / R;
      material.map?.dispose();
      const tex = P.keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace; material.map = tex; material.needsUpdate = true;
    }
    const s = (2 * Math.tan((d.fov * Math.PI) / 360)) / Math.max(1, kit.renderer.domElement.clientHeight);
    sprite.scale.set(w * s, h * s, 1);
  } };
}

/** A label plane facing +z that redraws its canvas only when its text changes (the setter returns the plane). */
export function buildLabel(kit: Kit, P: Parts, x: number, y: number, w: number, z = 0.03): { plane: T.Mesh; set(text: string): void } {
  const { THREE: T3 } = kit;
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = Math.round(512 * 0.17);
  const tex = P.keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
  const m = P.keep(new T3.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }));
  const plane = P.mesh(new T3.PlaneGeometry(w, w * 0.17), m, x, y, z, false); P.addOpaque(plane);
  let last = "";
  return { plane, set(text: string) {
    if (text === last) return; last = text;
    const g = cv.getContext("2d")!; g.clearRect(0, 0, cv.width, cv.height);
    g.fillStyle = css(T3, 0xf4f2ec); g.globalAlpha = 0.85; g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1;
    g.fillStyle = css(T3, 0x1b2430); g.font = "700 40px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, cv.width / 2, cv.height / 2);
    tex.needsUpdate = true;
  } };
}

/** A pipe through given points with rounded elbows (radius `bend`), or a hose when `slack` is set (a smooth curve through them). */
export function buildTube(kit: Kit, P: Parts, d: { points: readonly (readonly [number, number, number])[]; r: number; material: T.Material; bend?: number; slack?: boolean; seeOrder?: number }): T.Mesh {
  const { THREE: T3 } = kit;
  const v = d.points.map((p) => new T3.Vector3(...p));
  let path: T.Curve<T.Vector3>;
  if (d.slack) path = new T3.CatmullRomCurve3(v, false, "centripetal");
  else {
    const cp = new T3.CurvePath<T.Vector3>(), bend = d.bend ?? 2.5 * d.r;
    let from = v[0]!;
    for (let i = 1; i < v.length - 1; i++) {
      const at = v[i]!, a = at.clone().add(from.clone().sub(at).setLength(Math.min(bend, from.distanceTo(at) * 0.49)));
      const b = at.clone().add(v[i + 1]!.clone().sub(at).setLength(Math.min(bend, v[i + 1]!.distanceTo(at) * 0.49)));
      cp.add(new T3.LineCurve3(from, a)); cp.add(new T3.QuadraticBezierCurve3(a, at, b)); from = b;
    }
    cp.add(new T3.LineCurve3(from, v[v.length - 1]!)); path = cp;
  }
  const o = P.mesh(new T3.TubeGeometry(path, 24 * v.length, d.r, 14, false), d.material);
  return d.seeOrder === undefined ? P.addOpaque(o) : kit.see(o, d.seeOrder);
}

/** A laboratory balance on the bench: a flat body, a steel pan and a dark display (switched off).  Returns the height of the pan. */
export function buildBalance(kit: Kit, P: Parts, d: { x: number; z: number; w: number }): number {
  const { THREE: T3, materials: M } = kit, h = 0.04;
  const body = P.keep(new T3.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.5 })), dark = P.keep(new T3.MeshStandardMaterial({ color: 0x1b2420, roughness: 0.25 }));
  P.addOpaque(P.mesh(new T3.BoxGeometry(d.w, h, d.w * 1.15), body, d.x, h / 2, d.z));
  P.addOpaque(P.mesh(new T3.PlaneGeometry(d.w * 0.5, h * 0.5), dark, d.x, h * 0.52, d.z + d.w * 0.576, false));
  P.addOpaque(P.mesh(new T3.CylinderGeometry(d.w * 0.4, d.w * 0.4, 0.006, 48), M.steel(), d.x, h + 0.006, d.z));
  return h + 0.009;
}
