/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Two figures of the ultrafiltration chapter (C1092): the flux against the
  pressure, one recorded point for each choice of the reader, and the membrane
  in cross-section at a low, a middle and a high pressure.  The numbers are
  ufKneeModel.ts's (the recorded runs); the file holds none.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Button, Group, SegmentedControl, SimpleGrid, Stack, Text, Title } from "@mantine/core";

import { OriginMark } from "../origin.js";
import type { EngineRun } from "../originKinds.js";
import { PALETTE, Plot, concentrationColour, type Series } from "./UfBench.js";
import { KNEE, filmProfile, kneeFlux, kneeWall, membraneShare, modelCurve } from "./ufKneeModel.js";

const g3 = (v: number): string => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—");
const RUN_OF: EngineRun = { mode: "recorded", case: KNEE.case, commit: "stored results" };
const CHOSEN: EngineRun = { ...RUN_OF, chosenBy: "the solution and the pressure" };
/** Controls a finger can hit. */
const TALL = { label: { minHeight: 40, display: "flex", alignItems: "center", justifyContent: "center" } } as const;
const MARKS = ["circle", "square", "triangle", "diamond"] as const;

const nameOf = (c: number): string => (c > 0 ? `PEG ${c} g/L` : "water");

// ---- 1. one point for each choice ------------------------------------------------------------

export interface KneeChoice { id: string; tmp: number }
const FIRST: KneeChoice = { id: "PEG20", tmp: KNEE.tmp_bar[0]! };

export function KneeExplorer({ start = [FIRST], model = false }: { start?: readonly KneeChoice[]; model?: boolean }): JSX.Element {
  const [seen, setSeen] = useState<readonly KneeChoice[]>(start);
  const [at, setAt] = useState<KneeChoice>(start[start.length - 1] ?? FIRST);
  const [law, setLaw] = useState(model);
  const go = (next: KneeChoice): void => {
    setAt(next);
    setSeen((s) => (s.some((p) => p.id === next.id && p.tmp === next.tmp) ? s : [...s, next]));
  };
  const xmax = Math.max(...KNEE.tmp_bar) * 1.08;
  const shown = KNEE.solutions.map((s, i) => ({ s, i, pts: seen.filter((p) => p.id === s.id).map((p) => ({ x: p.tmp, y: kneeFlux(s.id, p.tmp) })) })).filter((q) => q.pts.length > 0);
  const top = Math.max(...shown.flatMap((q) => q.pts.map((p) => p.y)));
  const ymax = top > 100 ? 160 : top > 60 ? 110 : 60;
  const series: Series[] = [
    ...(law ? shown.map(({ s }, n) => ({ key: `m${s.id}`, label: "the model, one curve for each solution", quiet: n > 0, color: concentrationColour(s.c_PEG_gL), line: true, dash: true,
      pts: modelCurve(s.c_PEG_gL, Math.min(xmax, s.c_PEG_gL > 0 ? xmax : ymax / (kneeFlux("water", 1)))) })) : []),
    ...shown.map(({ s, i, pts }) => ({ key: s.id, label: `${nameOf(s.c_PEG_gL)}: ${pts.length} of ${KNEE.tmp_bar.length} pressures`, color: concentrationColour(s.c_PEG_gL), marker: MARKS[i % MARKS.length]!, open: true, pts })),
  ];
  const c = KNEE.solutions.find((s) => s.id === at.id)!.c_PEG_gL;
  return (
    <Stack gap="sm" data-uf-explore="">
      <Text size="sm">
        Each choice below puts one point on the graph.  Look for the pressure at which each solution leaves the line of pure water, and for what the
        concentration does to that pressure.
      </Text>
      <Box>
        <Text size="xs" fw={700}>Solution</Text>
        <SegmentedControl size="sm" value={at.id} onChange={(id) => go({ ...at, id })} styles={TALL} data-uf-explore-solution=""
          data={KNEE.solutions.map((s) => ({ value: s.id, label: s.c_PEG_gL > 0 ? `${s.c_PEG_gL} g/L` : "water" }))} />
      </Box>
      <Box>
        <Text size="xs" fw={700}>Transmembrane pressure, bar</Text>
        <SegmentedControl size="sm" value={String(at.tmp)} onChange={(v) => go({ ...at, tmp: Number(v) })} styles={TALL} data-uf-explore-tmp=""
          data={KNEE.tmp_bar.map((t) => ({ value: String(t), label: String(t) }))} />
      </Box>
      <Group gap="sm" align="center">
        <Text size="sm" data-uf-explore-now="">{nameOf(c)} at {at.tmp} bar: J_v = <b>{g3(kneeFlux(at.id, at.tmp))}</b> L/(m² h)</Text>
        <OriginMark of={["engine", "page"]} run={CHOSEN} arithmetic="the dashed curves, when asked for, are the two laws of the next section with the constants of the case"
          note="twenty-eight recorded points, four solutions by seven pressures" />
      </Group>
      <Plot id="explore" xlabel="transmembrane pressure, bar" ylabel="J_v, L/(m² h)" xr={[0, xmax]} yr={[0, ymax]} series={series} />
      <Group gap="sm">
        <Button size="sm" mih={40} onClick={() => setLaw((v) => !v)} data-uf-explore-model="">{law ? "Hide the model" : "Show the model over the points"}</Button>
        <Button size="sm" mih={40} variant="default" onClick={() => { setSeen([at]); setLaw(false); }} data-uf-explore-clear="">Start again</Button>
      </Group>
    </Stack>
  );
}

// ---- 2. the membrane in cross-section -----------------------------------------------------------

const SECTION = { id: "PEG20", tmps: [0.5, 1, 4] } as const;

/** One cross-section: solution at the left, film, membrane, permeate.  Height is concentration, on one scale for the three. */
function WallDrawing({ tmp }: { tmp: number }): JSX.Element {
  const C = KNEE.solutions.find((s) => s.id === SECTION.id)!.c_PEG_gL, cg = KNEE.c_gel_gL;
  const J = kneeFlux(SECTION.id, tmp), wall = kneeWall(SECTION.id, tmp), gel = wall >= cg * (1 - 1e-6);
  const W = 310, H = 214, top = 40, base = 178, film = 96, mem = 206, memW = 16, layer = gel ? 26 : 0;
  const Y = (c: number): number => base - (c / cg) * (base - top);
  const X = (x: number): number => film + x * (mem - layer - film);
  const ink = "var(--mantine-color-text)", soft = "var(--mantine-color-default-border)", poly = concentrationColour(C), water = PALETTE[0]!;
  const prof = filmProfile(C, wall).map((p) => `${X(p.x).toFixed(1)},${Y(p.c).toFixed(1)}`).join(" ");
  const arrow = 12 + J * 0.9;
  const say = { fontSize: 12.5, fill: ink } as const;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 380, display: "block" }} role="img" data-uf-wall={tmp}
      aria-label={`Polymer from the bulk to the wall at ${tmp} bar: ${g3(C)} to ${g3(wall)} g/L, flux ${g3(J)} L/(m2 h)`}>
      <line x1={8} x2={mem} y1={Y(cg)} y2={Y(cg)} stroke={PALETTE[4]} strokeWidth={1.2} strokeDasharray="4 3" />
      <text x={8} y={Y(cg) - 6} {...say}>gel, {g3(cg)} g/L</text>
      <polygon points={`8,${base} 8,${Y(C)} ${prof} ${X(1)},${base}`} fill={poly} opacity={0.22} />
      <polyline points={`8,${Y(C)} ${prof}`} fill="none" stroke={poly} strokeWidth={2.2} />
      {gel && <rect x={mem - layer} y={Y(cg)} width={layer} height={base - Y(cg)} fill={poly} opacity={0.75} />}
      <line x1={film} x2={film} y1={top + 14} y2={base} stroke={soft} strokeWidth={1.4} strokeDasharray="3 3" />
      <line x1={8} x2={mem} y1={base} y2={base} stroke={ink} strokeWidth={1} />
      <rect x={mem} y={top - 12} width={memW} height={base - top + 12} fill={ink} opacity={0.35} />
      <text x={12} y={Y(C) - 7} {...say}>{g3(C)} g/L</text>
      {gel
        ? <text x={mem - layer - 6} y={Y(cg) + 24} textAnchor="end" {...say}>gel layer</text>
        : <><circle cx={mem} cy={Y(wall)} r={4} fill={poly} /><text x={mem - 10} y={Y(wall) - 8} textAnchor="end" {...say} fontWeight={700}>wall {g3(wall)} g/L</text></>}
      <text x={(8 + film) / 2} y={base + 16} textAnchor="middle" {...say}>bulk</text>
      <text x={(film + mem) / 2} y={base + 16} textAnchor="middle" {...say}>film</text>
      <text x={mem + memW / 2} y={base + 16} textAnchor="middle" {...say}>membrane</text>
      <line x1={mem + memW + 6} x2={mem + memW + 6 + arrow} y1={112} y2={112} stroke={water} strokeWidth={6} />
      <polygon points={`${mem + memW + 6 + arrow},103 ${mem + memW + 6 + arrow + 13},112 ${mem + memW + 6 + arrow},121`} fill={water} />
      <text x={mem + memW + 6} y={94} {...say}>J_v {g3(J)}</text>
    </svg>
  );
}

export function WallSection(): JSX.Element {
  const [low, mid, high] = SECTION.tmps, C = KNEE.solutions.find((s) => s.id === SECTION.id)!.c_PEG_gL;
  const w = (t: number): string => g3(kneeWall(SECTION.id, t));
  const captions: Record<number, string> = {
    [low]: `The flux carries polymer to the wall and diffusion takes it back.  The wall stands at ${w(low)} g/L.`,
    [mid]: `Twice the pressure gives twice the flux, and ${g3(kneeWall(SECTION.id, mid) / kneeWall(SECTION.id, low))} times the concentration at the wall, ${w(mid)} g/L.  The membrane still decides the flux.`,
    [high]: `The wall cannot pass ${g3(KNEE.c_gel_gL)} g/L: the polymer sets there as a gel.  The membrane still uses only the ${g3(membraneShare(SECTION.id, high))} bar of the knee.  The other ${g3(high - membraneShare(SECTION.id, high))} of the ${high} bar press the water through the gel.  More pressure makes the layer thicker, not the flux larger.`,
  };
  return (
    <Stack gap={6} data-uf-walls="">
      <Group gap={8} align="center" wrap="wrap">
        <Title order={5}>What stands at the wall: PEG {C} g/L at three pressures</Title>
        <OriginMark of={["engine", "page"]} run={RUN_OF}
          arithmetic="the curve across the film is C (C_w/C)^x, the film model's own shape between the bulk and the wall of the run; the pressure across the membrane is J_v/L_p"
          note="the flux and the concentration at the wall are those of the runs; the widths of the film and of the gel layer are drawn, not computed" />
      </Group>
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
        {SECTION.tmps.map((t) => (
          <Stack key={t} gap={4}>
            <Text size="sm" fw={700}>{t} bar</Text>
            <WallDrawing tmp={t} />
            <Text size="sm" data-uf-wall-caption={t}>{captions[t]}</Text>
          </Stack>
        ))}
      </SimpleGrid>
      <Text size="xs" c="dimmed">Height is the concentration of the polymer, on one scale.  J_v is in L/(m² h).  The widths of the film and of the gel layer are drawn, not computed.</Text>
    </Stack>
  );
}

/** The two figures, ready to hand to ufBlocks. */
export const UfKneeParts = (): { explore: JSX.Element; walls: JSX.Element } => ({ explore: <KneeExplorer />, walls: <WallSection /> });
