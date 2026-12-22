// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Grips: the parts of a glass scene the reader OPERATES (C1022).  A grip is a
 *  handle that slides on a track, or a handwheel that turns, at the place of the
 *  device it acts on.  The mesh is drawn in the scene; over it sits a DOM element
 *  with the role of a slider, which takes the mouse, the finger and the arrow
 *  keys, and carries the value.  A grip never computes a result: while it moves
 *  it shows the value asked for, and on release the page runs the engine.
 */
import type * as T from "three";

type P3 = readonly [number, number, number];
export interface GripSpec {
  id: string;
  label: string;
  unit: string;
  min: number; max: number; step: number;
  /** a handle on a track from `from` (min) to `to` (max), or a wheel facing the reader that turns `turns` times from min to max */
  part: { kind: "slide"; from: P3; to: P3 } | { kind: "wheel"; at: P3; r: number; turns: number };
  /** where the written value stands, px from the grip */
  labelAt: "above" | "below" | "left" | "right";
  /** the label shows only while the part is pointed at or held: for a picture that already carries its own text */
  quiet?: boolean;
  /** how the value is written (default: the number and its unit); for a grip that steps through named or listed states */
  show?(v: number): string;
  /** the states are already computed: every step of the drag is given to the page, not only the release */
  live?: boolean;
}
export type GripValues = Record<string, number>;

export const clampTo = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
/** The nearest step of the range counted from `min`; the two ends are always reachable. */
export function snap(v: number, s: Pick<GripSpec, "min" | "max" | "step">): number {
  if (v <= s.min) return s.min;
  if (v >= s.max) return s.max;
  return clampTo(Number((s.min + Math.round((v - s.min) / s.step) * s.step).toFixed(6)), s.min, s.max);
}
/** Fraction along the segment a-b (screen px) of the point nearest to p. */
export function alongTrack(p: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy;
  return q > 0 ? clampTo(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q, 0, 1) : 0;
}
/** The turn, in rad clockwise on screen, from pointer p0 to p1 about the centre c: always the short way round. */
export function turnAbout(c: readonly [number, number], p0: readonly [number, number], p1: readonly [number, number]): number {
  let d = Math.atan2(p1[1] - c[1], p1[0] - c[0]) - Math.atan2(p0[1] - c[1], p0[0] - c[0]);
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}
/** The value a key asks for (null: not a key of a slider). */
export function keyValue(key: string, v: number, s: Pick<GripSpec, "min" | "max" | "step">): number | null {
  const big = Math.max(s.step, (s.max - s.min) / 10);
  const d = ({ ArrowRight: s.step, ArrowUp: s.step, ArrowLeft: -s.step, ArrowDown: -s.step, PageUp: big, PageDown: -big } as Record<string, number>)[key];
  if (d !== undefined) return snap(v + d, s);
  return key === "Home" ? s.min : key === "End" ? s.max : null;
}
export const showValue = (v: number, unit: string): string => `${Number(v.toFixed(2))}${unit ? ` ${unit}` : ""}`;

const read = (s: GripSpec, v: number): string => s.show?.(v) ?? showValue(v, s.unit);
/** A grip that steps through a list of states the engine has already computed: value = the index in the list. */
export const listGrip = (id: string, label: string, states: readonly string[], part: GripSpec["part"], labelAt: GripSpec["labelAt"]): GripSpec =>
  ({ id, label, unit: "", min: 0, max: Math.max(1, states.length - 1), step: 1, part, labelAt, live: true, show: (v) => states[v] ?? "" });

/** What a scene is given: the parts, their values, and what a release asks of the page. */
export interface GripSet { specs: readonly GripSpec[]; values: GripValues; onCommit(id: string, value: number): void }
export interface GripOptions {
  THREE: typeof import("three");
  scene: T.Scene;
  host: HTMLElement;
  specs: readonly GripSpec[];
  values: GripValues;
  /** on release, or on a key: the page runs the engine */
  onCommit(id: string, value: number): void;
  /** ask for a frame when the loop is stopped */
  redraw(): void;
  /** a grip was let go, after its value was given */
  released?(): void;
}
export interface Grips {
  /** the id of the grip in the hand, and of the one with the keyboard */
  held(): string | null;
  focused(): string | null;
  focus(id: string): void;
  setValues(v: GripValues): void;
  place(camera: T.PerspectiveCamera, width: number, height: number): void;
  dispose(): void;
}

const ORDER = 24, HIT = 40;
const LABEL_SHIFT: Record<GripSpec["labelAt"], string> = {
  above: "left:50%;bottom:100%;transform:translateX(-50%)", below: "left:50%;top:100%;transform:translateX(-50%)",
  left: "right:100%;top:50%;transform:translateY(-50%)", right: "left:100%;top:50%;transform:translateY(-50%)",
};

export function mountGrips(o: GripOptions): Grips {
  const { THREE: T3, host } = o;
  const trash: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X): X => (trash.push(x), x);
  //  transparent with a late order, so that the grips stay drawn over the paper of the schematic view
  const paint = (color: number) => keep(new T3.MeshBasicMaterial({ color, transparent: true, toneMapped: false }));
  const dark = paint(0x1b2430), hot = paint(0xe8590c), hotter = paint(0xffa94d);
  const add = (m: T.Object3D): void => { m.traverse((c) => { c.renderOrder = ORDER; c.layers.set(1); }); o.scene.add(m); };
  const layer = document.createElement("div");
  layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  host.appendChild(layer);

  const grips = o.specs.map((s) => {
    const group = new T3.Group();
    let meshes: T.Mesh[] = [];
    if (s.part.kind === "slide") {
      const a = new T3.Vector3(...s.part.from), b = new T3.Vector3(...s.part.to), len = a.distanceTo(b);
      const rail = new T3.Mesh(keep(new T3.CylinderGeometry(0.004, 0.004, len, 12)), dark);
      rail.position.copy(a).add(b).multiplyScalar(0.5); rail.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), b.clone().sub(a).normalize()); add(rail);
      for (const e of [a, b]) { const stop = new T3.Mesh(keep(new T3.SphereGeometry(0.008, 16, 12)), dark); stop.position.copy(e); add(stop); }
      meshes = [new T3.Mesh(keep(new T3.SphereGeometry(0.019, 28, 20)), hot)];
    } else {
      const r = s.part.r, box = keep(new T3.BoxGeometry(2 * r, 0.007, 0.006));
      const spokes = [0, 1, 2].map((k) => { const m = new T3.Mesh(box, hot); m.rotation.z = (k * Math.PI) / 3; return m; });
      const knob = new T3.Mesh(keep(new T3.SphereGeometry(0.011, 20, 14)), dark); knob.position.set(0, r, 0.008);
      meshes = [new T3.Mesh(keep(new T3.TorusGeometry(r, 0.008, 14, 48)), hot), ...spokes, knob];
    }
    group.add(...meshes); add(group);

    const el = document.createElement("div"), text = document.createElement("div");
    el.dataset.grip = s.id;
    el.tabIndex = 0;
    el.setAttribute("role", "slider"); el.setAttribute("aria-label", s.label);
    el.setAttribute("aria-valuemin", String(s.min)); el.setAttribute("aria-valuemax", String(s.max));
    el.style.cssText = `position:absolute;left:0;top:0;width:${HIT}px;height:${HIT}px;border-radius:50%;pointer-events:auto;touch-action:none;cursor:grab`;
    text.style.cssText = `position:absolute;${LABEL_SHIFT[s.labelAt]};white-space:pre;text-align:center;font:600 12px/1.25 system-ui,sans-serif;padding:1px 5px;border-radius:4px;pointer-events:none;`
      + "color:var(--mantine-color-orange-light-color);background:var(--mantine-color-body);border:1px solid var(--mantine-color-orange-outline)";
    el.appendChild(text); layer.appendChild(el);

    let given = snap(o.values[s.id] ?? s.min, s), v = given, active = false, near = false, narrow = false;
    let centre: [number, number] = [0, 0], ends: [[number, number], [number, number]] = [[0, 0], [1, 0]];
    let raw = v, told = v, prev: [number, number] = [0, 0], offset = 0;

    const draw = (): void => {
      const f = (v - s.min) / (s.max - s.min);
      if (s.part.kind === "slide") group.position.set(...s.part.from).lerp(new T3.Vector3(...s.part.to), f);
      else { group.position.set(...s.part.at); group.rotation.z = -f * s.part.turns * 2 * Math.PI; }
      const lit = active || near;
      for (const m of meshes) if (m.material !== dark) m.material = lit ? hotter : hot;
      el.setAttribute("aria-valuenow", String(v)); el.setAttribute("aria-valuetext", read(s, v));
      text.textContent = `${s.label}\n${read(s, v)}${lit && !s.show ? `  (${showValue(s.min, "")} to ${showValue(s.max, "")})` : ""}`;
      //  a narrow picture has no room for every label: the one in the hand is shown, the others stand in the panel
      text.style.display = (narrow || s.quiet) && !lit ? "none" : ""; el.style.zIndex = lit ? "2" : "1";
      o.redraw();
    };
    const at = (e: PointerEvent): [number, number] => { const r = layer.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const down = (e: PointerEvent): void => {
      if (e.button !== 0) return;
      e.preventDefault(); e.stopPropagation(); el.focus({ preventScroll: true });
      el.setPointerCapture?.(e.pointerId);
      active = true; raw = told = v; prev = at(e); el.style.cursor = "grabbing";
      offset = s.part.kind === "slide" ? (v - s.min) / (s.max - s.min) - alongTrack(prev, ...ends) : 0;
      draw();
    };
    const move = (e: PointerEvent): void => {
      if (!active) return;
      const p = at(e);
      if (s.part.kind === "slide") v = snap(s.min + (alongTrack(p, ...ends) + offset) * (s.max - s.min), s);
      else {
        raw = clampTo(raw + (turnAbout(centre, prev, p) / (s.part.turns * 2 * Math.PI)) * (s.max - s.min), s.min, s.max);
        prev = p; v = snap(raw, s);
      }
      draw();
      if (s.live && v !== told) { told = v; o.onCommit(s.id, v); }
    };
    const release = (keepIt: boolean): void => {
      if (!active) return;
      active = false; el.style.cursor = "grab";
      if (!keepIt) v = given;
      const moved = v !== (s.live ? told : given); given = v; draw();
      if (moved) o.onCommit(s.id, v);
      o.released?.();
    };
    const up = (): void => release(true), cancel = (): void => release(false);
    const key = (e: KeyboardEvent): void => {
      if (e.key === "Escape") { cancel(); return; }
      const n = keyValue(e.key, v, s);
      if (n === null) return;
      e.preventDefault();
      if (n !== v) { v = n; given = n; draw(); o.onCommit(s.id, n); }
    };
    const enter = (): void => { near = true; draw(); }, leave = (): void => { near = document.activeElement === el; draw(); };
    const blur = (): void => { near = false; draw(); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel);
    el.addEventListener("keydown", key); el.addEventListener("pointerenter", enter); el.addEventListener("pointerleave", leave); el.addEventListener("focus", enter); el.addEventListener("blur", blur);
    draw();

    const proj = new T3.Vector3();
    const toScreen = (p: P3 | T.Vector3, cam: T.PerspectiveCamera, w: number, h: number): [number, number] => {
      if (p instanceof T3.Vector3) proj.copy(p); else proj.set(...(p as P3));
      proj.project(cam); return [((proj.x + 1) / 2) * w, ((1 - proj.y) / 2) * h];
    };
    return {
      el, held: () => active,
      set(n: number | undefined) { if (n === undefined || active || n === given) return; v = given = n; draw(); },
      place(cam: T.PerspectiveCamera, w: number, h: number) {
        centre = toScreen(group.position, cam, w, h);
        if (s.part.kind === "slide") ends = [toScreen(s.part.from, cam, w, h), toScreen(s.part.to, cam, w, h)];
        el.style.transform = `translate(${(centre[0] - HIT / 2).toFixed(1)}px,${(centre[1] - HIT / 2).toFixed(1)}px)`;
        const n = w < 700;
        if (n !== narrow) { narrow = n; draw(); }
      },
    };
  });
  const idOf = (f: (g: (typeof grips)[number]) => boolean): string | null => { const i = grips.findIndex(f); return i < 0 ? null : o.specs[i]!.id; };
  return {
    held: () => idOf((x) => x.held()),
    focused: () => idOf((x) => document.activeElement === x.el),
    focus(id) { grips[o.specs.findIndex((s) => s.id === id)]?.el.focus({ preventScroll: true }); },
    setValues(v) { o.specs.forEach((s, i) => grips[i]!.set(v[s.id])); },
    place(cam, w, h) { cam.updateMatrixWorld(); for (const g of grips) g.place(cam, w, h); },
    dispose() {
      layer.remove();
      for (const c of [...o.scene.children]) if (c.renderOrder === ORDER) o.scene.remove(c);
      trash.forEach((d) => d.dispose());
    },
  };
}
