// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The glass machine on water inside `cold-from-heat` (C1010): the scene of experiments/heatPump3d on recorded runs of
 *  heatPump02, with its own two knobs that step only through recorded states, and, behind a prediction, the vapour the
 *  compressor takes in beside that of the same machine on ammonia (experiments/vaporVolume3d).  A scene loads when it comes
 *  on screen.  All numbers: coldWaterGlassFacts.ts.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Box, SegmentedControl, Stack, Text } from "@mantine/core";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { DECLARED, COLD_GRIPS, COLD_KW, COLD_WATER_CASES, CONDENSING, EVAPORATING, SPEED, VAPOR_BANNER, compare, handLines, lengthText, nearest, recordedRun, vaporState, volumeText, type ColdKnobs, type Compared, type Fluid } from "./coldWaterGlassFacts.js";
import { HP_DIALS, badgeRows, organCard, sceneState, type Organ } from "./experiments/heatPump3d/heatPumpScene.js";
import { g3, g4, g5 } from "./heatPumpCycleFacts.js";

const HeatPump3D = lazy(() => import("./experiments/heatPump3d/HeatPump3D.js"));
const VaporVolume3D = lazy(() => import("./experiments/vaporVolume3d/VaporVolume3D.js"));
const INK = "var(--mantine-color-text)", WATER = "var(--mantine-color-blue-6)", AMMONIA = "var(--mantine-color-teal-7)";

export const COLD_GLASS_BANNER =
  "The machine on water, at 1 kg/s: temperatures, pressures, duties and work are recorded runs of the engine, the tint is temperature and the phase follows the vapor fraction.  "
  + "The devices, the pipes, the beads and the liquid level are a drawing, not to scale.";

/** Draws its children once they are near the screen (a WebGL picture is not paid for by a reader who never scrolls there). */
function OnScreen({ children, waiting }: { children: ReactNode; waiting: ReactNode }): JSX.Element {
  const [seen, setSeen] = useState(false);
  const host = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = host.current;
    if (seen || !el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  return <Box ref={host}>{seen ? <Suspense fallback={waiting}>{children}</Suspense> : waiting}</Box>;
}
const note = (text: string): JSX.Element => <Text size="xs" c="dimmed">{text}</Text>;
const recorded = (which: Fluid): EngineRun => ({ mode: "recorded", case: COLD_WATER_CASES[which], commit: "stored results", chosenBy: "the two temperatures above choose which stored run is shown" });

export type SetKnob = (id: keyof ColdKnobs, v: number) => void;
/** The two knobs by number: the recorded temperatures and nothing between them. */
export function ColdKnobPanel({ k, set }: { k: ColdKnobs; set: SetKnob }): JSX.Element {
  const row = (id: keyof ColdKnobs, label: string, list: readonly number[]): JSX.Element => (
    <Box data-cold-knob={id}>
      <Text size="xs">{label}, K</Text>
      <SegmentedControl size="xs" aria-label={label} value={String(k[id])} onChange={(v) => set(id, Number(v))} data={list.map((v) => ({ value: String(v), label: String(v) }))} />
    </Box>
  );
  return (
    <Box style={{ display: "flex", flexWrap: "wrap", gap: 12, padding: "0 16px" }} data-cold-knobs="">
      {row("evapT", "Evaporating temperature", EVAPORATING)}{row("condT", "Condensing temperature", CONDENSING)}
    </Box>
  );
}

export function ColdWaterMachine({ k, set }: { k: ColdKnobs; set: SetKnob }): JSX.Element {
  const [organ, setOrgan] = useState<Organ>("compressor");
  const run = recordedRun("water", k), s = sceneState(run, null)!;
  return (
    <Stack gap="xs" data-figure="water-machine">
      <ColdKnobPanel k={k} set={set} />
      <OnScreen waiting={note(COLD_GLASS_BANNER)}>
        <HeatPump3D state={s} title={`Picked: ${organ}`} dials={HP_DIALS.water} banner={COLD_GLASS_BANNER}
          hint="slide an orange part to the next recorded temperature; click a device to see its card"
          card={[...badgeRows(run), ...organCard(run, null, organ, HP_DIALS.water)]} onPick={setOrgan}
          grips={{ specs: COLD_GRIPS, values: k, onCommit: (id, v) => set(id as keyof ColdKnobs, nearest(id === "evapT" ? EVAPORATING : CONDENSING, v)) }}
          fallback={note("The picture in three dimensions needs WebGL2, which this browser does not offer.  The compressor machine of the first figure is the same loop, and the card below reads its states.")} />
      </OnScreen>
      <Text size="sm" c="dimmed" data-caption="">
        The loop of the compressor machine with water inside.  The two dials read {g3(s.Plow! / 1000)} and {g3(s.Phigh! / 1000)} kPa, and the air outside is at about 101 kPa: the whole machine
        runs under vacuum.  The thermometer after the compressor reads {g5(s.T4)} K, far above the {g5(s.Tsc)} K at which the vapor condenses.
      </Text>
      <OriginMark of={["engine", "page"]} run={recorded("water")}
        note="stored runs of the water cycle at sixteen pairs of temperatures; both coefficients of performance and the liquid share after the valve are the page's arithmetic on them" />
    </Stack>
  );
}

/** The flat drawing of the two suction lines, one scale for both (also the picture where there is no WebGL2). */
export function VaporDrawing({ c }: { c: Compared }): JSX.Element {
  const px = 80, ground = 200, W = 430;
  const line = (x: number, len: number, s: Compared["water"], color: string, id: string): JSX.Element => {
    const d = s.d * px, e = s.edge * px, o = e * 0.28, y = ground - e / 2;
    return (
      <g data-suction={id} data-diameter={d} data-edge={e} stroke={color} strokeWidth={e > 60 ? 1.6 : 1} fill={color}>
        <rect x={x} y={y - d / 2} width={len} height={d} fillOpacity={0.35} />
        <rect x={x + len} y={ground - e} width={e} height={e} fillOpacity={0.2} />
        <path d={`M${x + len},${ground - e} l${o},${-o} h${e} l${-o},${o} Z M${x + len + e},${ground - e} l${o},${-o} v${e} l${-o},${o} Z`} fillOpacity={0.12} />
      </g>
    );
  };
  const t = (x: number, y: number, text: string, anchor: "start" | "middle" | "end" = "start", bold = false): JSX.Element =>
    <text x={x} y={y} fontSize={13} fill={INK} textAnchor={anchor} fontWeight={bold ? 700 : undefined}>{text}</text>;
  const xa = 322;
  return (
    <svg viewBox={`0 0 ${W} 262`} style={{ display: "block", width: "100%", maxWidth: 620, margin: "0 auto" }} role="img" data-vapor-drawing=""
      aria-label="The suction pipe and the vapor of one second of a water machine and of an ammonia machine that make the same cold, at one scale">
      <line x1={4} x2={W - 4} y1={ground} y2={ground} stroke={INK} />
      {line(10, 68, c.water, WATER, "water")}{line(xa, 50, c.ammonia, AMMONIA, "ammonia")}
      <path d={`M296,${ground} v${-px} M291,${ground} h10 M291,${ground - px} h10`} stroke={INK} strokeWidth={1.6} fill="none" />{t(296, ground - px - 7, "1 m", "middle")}
      {t(10, 220, "water", "start", true)}{t(10, 237, `pipe ${lengthText(c.water.d)}`)}{t(10, 254, `${volumeText(c.water.V)} in one second`)}
      {t(W - 8, 220, "ammonia", "end", true)}{t(W - 8, 237, `pipe ${lengthText(c.ammonia.d)}`, "end")}{t(W - 8, 254, `${volumeText(c.ammonia.V)} in one second`, "end")}
    </svg>
  );
}

export function VaporVolumes({ k, set }: { k: ColdKnobs; set: SetKnob }): JSX.Element {
  const c = compare(k), end = (v: number): Compared => compare({ ...k, evapT: v });
  const cold = end(EVAPORATING[0]!), warm = end(EVAPORATING[EVAPORATING.length - 1]!);
  const two = (label: string, f: (s: Compared["water"]) => string): { label: string; value: string } => ({ label, value: `water ${f(c.water)}, ammonia ${f(c.ammonia)}` });
  return (
    <Stack gap="xs" data-figure="vapor-volumes">
      <ColdKnobPanel k={k} set={set} />
      <OnScreen waiting={note(VAPOR_BANNER)}>
        <VaporVolume3D state={vaporState(c)} title={`${g3(c.volume)} times the volume of vapor, for the same ${COLD_KW} kW of cold`} drawing={<VaporDrawing c={c} />}
          rows={[
            two("vapor taken in every second", (s) => volumeText(s.V)), two(`suction pipe at ${SPEED} m/s`, (s) => lengthText(s.d)),
            two("pressure at the compressor inlet", (s) => `${g3(s.P_kPa)} kPa`), two("cold from each kilogram", (s) => `${g4(s.coldPerKg)} kJ/kg`),
            two("compressor work", (s) => `${g3(s.W)} kW`),
          ]}
          cardExtra={(
            <Stack gap={2} mt={6} data-hand-lines="">
              <Text size="sm" fw={600}>By hand, for water</Text>
              {handLines(c.water).map((l) => <Text key={l} size="sm">{l}</Text>)}
            </Stack>
          )} />
      </OnScreen>
      <Text size="sm" c="dimmed" data-caption="">
        Both machines make the same {COLD_KW} kW of cold.  The blue box is the vapor that the compressor of the water machine takes in during one second, and the green box is that of the ammonia machine.  The pressure of the water
        vapor is {g3(c.pressure)} times lower and the two molecules weigh almost the same, so one kilogram of it fills {g3(c.water.v / c.ammonia.v)} times more space.  Water gives back a part of it: one kilogram makes {g3(c.cold)} times more cold.
        The volume ends {g3(c.volume)} times larger and the pipe {g3(c.diameter)} times wider.  The work of the two compressors is nearly the same, {g3(c.water.W)} and {g3(c.ammonia.W)} kW:
        the water machine pays with its size and not with its electricity.  A warmer evaporator helps: from {EVAPORATING[0]} to {EVAPORATING[EVAPORATING.length - 1]} K the vapor of one
        second falls from {volumeText(cold.water.V)} to {volumeText(warm.water.V)}, because the vapor pressure of water rises.
      </Text>
      <OriginMark of="engine" run={recorded("water")} note="pressure, vapor density, duty and work of the water cycle" />
      <OriginMark of="engine" run={recorded("ammonia")} note="the same numbers of the ammonia cycle at the same two temperatures" />
      <OriginMark of="assumption" assumed={`${COLD_KW} kW of cold and a vapor speed of ${SPEED} m/s in both pipes; another speed changes both diameters by the same factor`} />
      <OriginMark of="page" arithmetic="mass flow = cold / cold per kg; volume flow = mass flow / vapor density; section = volume flow / speed" />
    </Stack>
  );
}

export const useColdKnobs = (): [ColdKnobs, SetKnob] => {
  const [k, setK] = useState<ColdKnobs>({ ...DECLARED });
  return [k, (id, v) => setK((o) => (o[id] === v ? o : { ...o, [id]: v }))];
};
