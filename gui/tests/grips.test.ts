// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  Grips (C1022): the parts of a glass scene the reader operates.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { alongTrack, keyValue, listGrip, mountGrips, snap, turnAbout, type GripSpec } from "../src/ui/glassLab/grips.js";
import { HP_GRIPS } from "../src/ui/methods/experiments/heatPump3d/heatPumpScene.js";
import { KNOBS } from "../src/ui/methods/heatPumpCycleFacts.js";

const slide: GripSpec = { id: "a", label: "level", unit: "m", min: 0, max: 10, step: 0.5, part: { kind: "slide", from: [-1, 0, 0], to: [1, 0, 0] }, labelAt: "above" };
const wheel: GripSpec = { ...slide, id: "w", part: { kind: "wheel", at: [0, 0, 0], r: 0.1, turns: 1 } };
const ev = (type: string, x: number, y: number): Event => Object.assign(new Event(type, { cancelable: true }), { clientX: x, clientY: y, button: 0, pointerId: 1 });

/** The few members of an element that a grip uses (the tests of this project run without a DOM). */
class El extends EventTarget {
  style: Record<string, string> = {}; dataset: Record<string, string> = {}; attrs: Record<string, string> = {};
  children: El[] = []; parent: El | null = null; textContent = ""; tabIndex = -1;
  setAttribute(k: string, v: string): void { this.attrs[k] = v; }
  getAttribute(k: string): string | null { return this.attrs[k] ?? null; }
  appendChild(c: El): El { c.parent = this; this.children.push(c); return c; }
  remove(): void { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  getBoundingClientRect(): { left: number; top: number } { return { left: 0, top: 0 }; }
  focus(): void { this.dispatchEvent(new Event("focus")); }
}

function rig(specs: GripSpec[], values: Record<string, number>) {
  const host = new El();
  const scene = new THREE.Scene(), onCommit = vi.fn(), released = vi.fn();
  const g = mountGrips({ THREE, scene, host: host as unknown as HTMLElement, specs, values, onCommit, released, redraw: () => {} });
  const cam = new THREE.PerspectiveCamera(90, 1, 0.1, 10); cam.position.set(0, 0, 1); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
  g.place(cam, 1000, 1000);
  return { host, scene, onCommit, released, g, el: (id: string) => host.children[0]!.children.find((c) => c.dataset.grip === id)! };
}
beforeAll(() => { vi.stubGlobal("document", { createElement: () => new El(), activeElement: null }); vi.stubGlobal("getComputedStyle", () => ({ position: "relative" })); });
afterAll(() => { vi.unstubAllGlobals(); });

describe("grips", () => {
  it("snaps to the steps counted from the minimum and reaches both ends", () => {
    expect(snap(263.16, { min: 240, max: 283.15, step: 0.05 })).toBe(263.15);
    expect(snap(999, { min: 0, max: 1.25, step: 0.5 })).toBe(1.25);
    expect(snap(-3, slide)).toBe(0);
  });
  it("reads a pointer along a track and about a wheel", () => {
    expect(alongTrack([5, 99], [0, 0], [10, 0])).toBe(0.5);
    expect(alongTrack([5, 5], [3, 3], [3, 3])).toBe(0);
    expect(turnAbout([0, 0], [-1, 0.01], [-1, -0.01])).toBeCloseTo(0.02, 3);  //  across the cut of atan2, the short way
  });
  it("keys step, jump and leave other keys alone", () => {
    expect(keyValue("ArrowUp", 1, slide)).toBe(1.5);
    expect(keyValue("PageDown", 5, slide)).toBe(4);
    expect(keyValue("End", 5, slide)).toBe(10);
    expect(keyValue("a", 5, slide)).toBeNull();
  });
  it("a drag shows the value while it moves and asks the page once, on release", () => {
    const { el, onCommit } = rig([slide], { a: 5 }), a = el("a");
    a.dispatchEvent(ev("pointerdown", 500, 500)); a.dispatchEvent(ev("pointermove", 600, 500)); a.dispatchEvent(ev("pointermove", 750, 480));
    expect(a.getAttribute("aria-valuenow")).toBe("7.5"); expect(onCommit).not.toHaveBeenCalled();
    a.dispatchEvent(ev("pointerup", 750, 480));
    expect(onCommit.mock.calls).toEqual([["a", 7.5]]);
  });
  it("a wheel turned a quarter clockwise asks for a quarter of its range; past the end it stops", () => {
    const { el, onCommit } = rig([wheel], { w: 0 }), w = el("w");
    w.dispatchEvent(ev("pointerdown", 500, 480)); w.dispatchEvent(ev("pointermove", 520, 500)); w.dispatchEvent(ev("pointerup", 520, 500));
    expect(onCommit).toHaveBeenLastCalledWith("w", 2.5);
    w.dispatchEvent(ev("pointerdown", 500, 480));
    for (const [x, y] of [[480, 500], [500, 520], [520, 500]] as const) w.dispatchEvent(ev("pointermove", x, y));
    expect(w.getAttribute("aria-valuenow")).toBe("0");
  });
  it("a list grip gives every state it passes, once each, and writes its name", () => {
    const { el, onCommit } = rig([listGrip("s", "state", ["cold", "warm", "hot"], slide.part, "above")], { s: 0 }), s = el("s");
    s.dispatchEvent(ev("pointerdown", 0, 500));
    for (const x of [100, 450, 500, 600, 990]) s.dispatchEvent(ev("pointermove", x, 500));
    s.dispatchEvent(ev("pointerup", 990, 500));
    expect(onCommit.mock.calls).toEqual([["s", 1], ["s", 2]]); expect(s.getAttribute("aria-valuetext")).toBe("hot");
  });
  it("a cancelled drag and Escape put the value back; the page's value does not move a part in the hand", () => {
    const { el, g, onCommit } = rig([slide], { a: 5 }), a = el("a");
    a.dispatchEvent(ev("pointerdown", 500, 500)); a.dispatchEvent(ev("pointermove", 700, 500)); g.setValues({ a: 1 });
    expect(a.getAttribute("aria-valuenow")).toBe("7");
    a.dispatchEvent(ev("pointercancel", 700, 500));
    expect(a.getAttribute("aria-valuenow")).toBe("5"); expect(onCommit).not.toHaveBeenCalled();
    g.setValues({ a: 1 }); expect(a.getAttribute("aria-valuenow")).toBe("1");
  });
  it("tells which grip is in the hand, and the release comes after the value", () => {
    const { el, g, onCommit, released } = rig([slide], { a: 5 }), a = el("a");
    expect(g.held()).toBeNull();
    a.dispatchEvent(ev("pointerdown", 500, 500)); a.dispatchEvent(ev("pointermove", 600, 500)); expect(g.held()).toBe("a");
    a.dispatchEvent(ev("pointerup", 600, 500)); expect(g.held()).toBeNull();
    expect(released.mock.invocationCallOrder[0]!).toBeGreaterThan(onCommit.mock.invocationCallOrder[0]!);
  });
  it("a quiet part shows its label only while it is pointed at", () => {
    const { el } = rig([{ ...slide, quiet: true }, wheel], { a: 5, w: 1 });
    const label = (id: string) => [...el(id).children].find((c) => (c.textContent ?? "") !== "")!;
    expect([label("a").style.display, label("w").style.display]).toEqual(["none", ""]);
    el("a").dispatchEvent(ev("pointerenter", 500, 500)); expect(label("a").style.display).toBe("");
    el("a").dispatchEvent(ev("pointerleave", 500, 500)); expect(label("a").style.display).toBe("none");
  });
  it("dispose leaves neither meshes nor elements", () => {
    const { g, scene, host } = rig([slide, wheel], { a: 1, w: 1 });
    expect(scene.children.length).toBeGreaterThan(0); g.dispose();
    expect(scene.children.length).toBe(0); expect(host.children.length).toBe(0);
  });
  it("the heat pump gives every knob of the chapter a part, with the knob's own range", () => {
    expect(HP_GRIPS.map((s) => [s.id, s.min, s.max, s.step, s.unit])).toEqual(KNOBS.map((k) => [k.id, k.min, k.max, k.step, k.unit]));
    expect(HP_GRIPS.every((s) => s.part && s.label)).toBe(true);
  });
});
