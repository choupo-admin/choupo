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
  PlantLayoutTool -- "Plant layout: where each item stands, and why"
  (DEV.md 4c C75), in the handbook form (C535).

  One chapter, one section per quantity (item extents, separation and its
  measure, separation by kind, the draft, the wind sector, the zone envelope,
  pipe length and plot area).  ONE ENGINE RUN stands behind every figure and
  example: the ammonia synthesis loop's declared plot plan
  (plant/ammonia02_full_plant), run in the browser at every change of the
  controls, with the declared numbers written into the witness's own
  system/layoutDict (layoutExercise.ts).

  THE ENGINE DECIDES, THE CHAPTER DRAWS.  The figure is the engine's layout
  block, drawn by the same scene builder and three.js component the Reports
  workspace uses; its [layout] lines and any refusal are printed verbatim.
  Each worked example takes its inputs from that block and sets the chapter's
  own arithmetic (plantLayoutMath.ts) beside the engine's finding for the
  same pair, so a disagreement would be visible.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Alert, Anchor, Box, Button, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";

import type { PlantLayout } from "../../adapters/SolverAdapter.js";
import { methodCase, useCaseFilesRun } from "../../case/methodRun.js";
import { layoutScene } from "../../case/plantLayout.js";
import {
  canPopOutLayout, refreshLayoutStash, type LayoutPopOutStash,
} from "../../case/layoutPopOut.js";
import { fingerprintCase } from "../../case/staleness.js";
import type { CaseFiles } from "../../case/types.js";
import { openLayoutPopOut } from "../../state/useLayoutPopOut.js";
import { PlantLayout3D } from "../plotting/PlantLayout3D.js";
import { ExportLayoutButton } from "../ExportLayoutButton.js";
import { PipeRegister } from "../PlantLayoutTables.js";
import { KnobField, KnobNumber, PanelNote } from "./knobPanel.js";
import {
  DRUM, LAYOUT_WITNESS, PRESETS, REFERENCE_ITEM, SHIPPED, layoutLines, layoutOverrides,
  type LayoutKnobs,
} from "./layoutExercise.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { Tex } from "./lessonStep.js";
import {
  PLANT_LAYOUT_LIMITS, PLANT_LAYOUT_OPENING, PLANT_LAYOUT_QUIZ, PLANT_LAYOUT_STEPS,
  LAYOUT_SOURCES, SOURCES_PROVENANCE,
} from "./plantLayoutLesson.js";
import {
  centreDistance, downwindBearing, edgeDistance, engineHas, findingsOf, leastEastX, pipeStats,
  sectorRows, separationRows, zoneRows,
} from "./plantLayoutMath.js";
import { OriginMark, type EngineRun, type OriginKind } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

export const PLANT_LAYOUT_TITLE = "Plant layout: where each item stands, and why";

/** The bench makes no staleness claim (case/layoutPopOut.ts). */
const NOT_STALE = { stale: false, pendingEdits: 0 } as const;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(160px, 100%), 1fr))",
} as const;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

// ---- the one engine run ------------------------------------------------------------------------

interface Bench {
  knobs: LayoutKnobs;
  preset: string;
  setKnobs: (k: LayoutKnobs, preset: string) => void;
  patch: (p: Partial<LayoutKnobs>) => void;
  run: ReturnType<typeof useCaseFilesRun>;
  layout: PlantLayout | undefined;
  popStash: LayoutPopOutStash | null;
  engine: EngineRun;
}

function useBench(): Bench {
  const [knobs, setK] = useState<LayoutKnobs>(SHIPPED);
  const [preset, setPreset] = useState<string>("shipped");
  const overrides = useMemo(() => layoutOverrides(knobs), [knobs]);
  //  The case each run was BUILT from is kept, so that the pop-out tab is titled with the
  //  fingerprint of the run it draws and not of controls that may have moved while it ran.
  const built = useRef<{ files: CaseFiles; knobs: LayoutKnobs } | null>(null);
  const run = useCaseFilesRun(() => {
    const files = methodCase(LAYOUT_WITNESS, overrides);
    built.current = { files, knobs };
    return files;
  }, `${LAYOUT_WITNESS}\u0000${JSON.stringify(knobs)}`, "choupoSolve");
  const layout = run.result?.layout;
  const popStash = useMemo<LayoutPopOutStash | null>(() => {
    if (run.busy || run.err !== null || !built.current) return null;
    const lay = run.result?.layout;
    if (!canPopOutLayout(lay)) return null;
    const edits: { [k: string]: string } = {};
    for (const [k, v] of Object.entries(built.current.knobs)) edits[k] = String(v);
    return { v: 1, source: "bench", caseName: LAYOUT_WITNESS, layout: lay,
             ran: { fingerprint: fingerprintCase(built.current.files), edits },
             declared: null };
  }, [run.result, run.busy, run.err]);
  //  An open pop-out tab follows the run: each new run redraws it.
  useEffect(() => {
    if (!popStash) return;
    try { refreshLayoutStash(window.localStorage, popStash); } catch { /* blocked */ }
  }, [popStash]);
  const engine: EngineRun = {
    mode: "live", case: LAYOUT_WITNESS, busy: run.busy,
    responds: ["the placement, the wind and the measure word"], runKey: JSON.stringify(knobs),
  };
  return {
    knobs, preset, run, layout: run.err === null ? layout : undefined, popStash, engine,
    setKnobs: (k, p) => { setK(k); setPreset(p); },
    patch: (p) => { setK((k) => ({ ...k, ...p })); setPreset(""); },
  };
}

// ---- the figure and its controls --------------------------------------------------------------

function BenchFigure({ b }: { b: Bench }): JSX.Element {
  const { run, layout, popStash } = b;
  const scene = useMemo(() => layoutScene(layout), [layout]);
  const lines = layoutLines(run.log);
  return (
    <Box data-testid="plant-layout-figure" p="sm"
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Declared plot plan of the ammonia loop, checked by the engine</Title>
      <OriginMark of={["engine", "assumption"]} run={b.engine}
        note="placements and separations are the case's declarations; findings, routes and areas are the engine's layout check" />
      {run.err === null && scene && (
        <Box mt={8}>
          {popStash && (
            <Group justify="flex-end" mb={4} gap="xs">
              <Button size="compact-xs" variant="default"
                leftSection={<IconExternalLink size={13} />}
                title="Open this plot plan full-window in a new browser tab"
                onClick={() => openLayoutPopOut(popStash)}>
                Open in new tab
              </Button>
              <ExportLayoutButton layout={popStash.layout} stale={NOT_STALE} getStash={() => popStash} />
            </Group>
          )}
          <PlantLayout3D scene={scene} height={420} />
        </Box>
      )}
      <Title order={6} mt="sm">Engine report</Title>
      {run.err !== null ? (
        <Alert color="red" variant="light" mt={4} title="Refused: the engine's message, verbatim">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>
            {[...new Set([...lines.filter((l) => l.includes("layoutDict: ")), run.err])].join("\n")}
          </Text>
        </Alert>
      ) : run.busy || run.result === null ? (
        <Group gap="sm" mt={4} wrap="nowrap">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">solving the loop and checking the layout …</Text>
        </Group>
      ) : lines.length === 0 ? (
        <Text size="sm" mt={4}>
          No announcement: every declared distance, the wind rule and every zone hold for this plan.
        </Text>
      ) : (
        <Box mt={4} p={6} style={{ background: "var(--mantine-color-default-hover)", borderRadius: 4 }}>
          {lines.map((l, i) => (
            <Text key={i} size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{l}</Text>
          ))}
        </Box>
      )}
      {layout && layout.findings.length > 0 && (
        <PanTable>
          <Table.Thead><Table.Tr>
            <Table.Th>finding</Table.Th><Table.Th>items</Table.Th>
            <Table.Th ta="right">measured [m]</Table.Th>
            <Table.Th ta="right">declared [m]</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {layout.findings.map((f) => (
              <Table.Tr key={f.id}>
                <Table.Td ff="monospace">{f.kind}</Table.Td>
                <Table.Td>{f.a} · {f.b}</Table.Td>
                <Table.Td ta="right">{f.kind === "deadRule" || f.kind === "outsideArea" || f.kind === "sizingRefused" ? "" : fx(f.value, 2)}</Table.Td>
                <Table.Td ta="right">{f.kind === "outsideArea" || f.kind === "sizingRefused" ? "" : fx(f.limit, 2)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      {run.err === null && scene && layout && <PipeRegister layout={layout} />}
      {run.err === null && scene && (
        <PanelNote>
          Each item is drawn by its equipment kind on its envelope: the diameter and length its
          sizer published, or the box the case declared; heads, skirts, saddles, ladders and
          platforms are drawing and not data.  Translucent cylinders are the declared zones (zone 1
          wire, zone 2 faint and dashed); an item named in a finding is orange and its label
          carries ⚠; the arrow is the wind.  Tubes are the pipes the engine routed over its rack,
          coloured and shaped by phase, with particles in the direction of flow (faster for a
          larger mass flow, stylised).  Orbit: drag; pan: right-drag; zoom: wheel; Fit frames the
          plant.  Every position, distance and zone extent of this witness is an author-set
          assumption for the exercise and not a value from any standard.
        </PanelNote>
      )}
    </Box>
  );
}

function BenchControls({ b }: { b: Bench }): JSX.Element {
  const { knobs, preset } = b;
  const chosen = PRESETS.find((p) => p.id === preset);
  return (
    <Box p="sm" data-testid="plant-layout-controls"
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Controls</Title>
      <Text size="xs" c="dimmed" mt={4}>
        Each change re-runs the witness {LAYOUT_WITNESS} with these values written into its
        system/layoutDict.  The seven moves are positions of the let-down drum and of the control
        room, the wind bearing and the measure word of the separation table.
      </Text>
      <Group gap={6} mt={8}>
        {PRESETS.map((p) => (
          <Button key={p.id} size="compact-xs" variant={preset === p.id ? "filled" : "default"}
            onClick={() => b.setKnobs(p.knobs, p.id)}>
            {p.label}
          </Button>
        ))}
      </Group>
      <Box mt={10} style={KNOB_GRID}>
        <KnobNumber label="let-down drum x [m]" value={knobs.drumX} step={0.5} decimals={2}
          onChange={(v) => b.patch({ drumX: v })} />
        <KnobNumber label="let-down drum y [m]" value={knobs.drumY} step={0.5} decimals={2}
          onChange={(v) => b.patch({ drumY: v })} />
        <KnobNumber label="control room x [m]" value={knobs.roomX} step={1} decimals={1}
          onChange={(v) => b.patch({ roomX: v })} />
        <KnobNumber label="control room y [m]" value={knobs.roomY} step={1} decimals={1}
          onChange={(v) => b.patch({ roomY: v })} />
        <KnobNumber label="wind blows from, true bearing [deg]" value={knobs.windFrom}
          min={0} max={359} step={15} decimals={0} onChange={(v) => b.patch({ windFrom: v })} />
      </Box>
      <Box mt={10} style={{ maxWidth: 320 }}>
        <KnobField label="separations measured">
          <SegmentedControl size="xs" fullWidth value={knobs.measure}
            data={[{ value: "edgeToEdge", label: "edge to edge" },
                   { value: "centreToCentre", label: "centre to centre" }]}
            onChange={(v) => b.patch({ measure: v as LayoutKnobs["measure"] })} />
        </KnobField>
      </Box>
      {chosen && (
        <Text size="sm" mt={10}>
          <Text span fw={600}>Expected from the declared geometry: </Text>{chosen.expect}
        </Text>
      )}
    </Box>
  );
}

// ---- the worked examples ------------------------------------------------------------------------

/** A worked example, headed "Example n"; the mark says whose numbers it holds. */
function Example({ n, title, origin, originNote, run, children }: {
  n: number; title: string; origin: OriginKind | readonly OriginKind[]; originNote: string;
  run?: EngineRun; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 6, minWidth: 0 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box my={4}><OriginMark of={origin} note={originNote} run={run} /></Box>
      <Stack gap={8}>{children}</Stack>
    </Box>
  );
}

function Pending({ b }: { b: Bench }): JSX.Element {
  return (
    <Text size="sm" c="dimmed">
      {b.run.err !== null
        ? "The engine stopped at the present controls (see the engine report); the example resumes once a layout is published."
        : "Awaiting the engine's layout for this witness."}
    </Text>
  );
}

function Example1({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const rows = (L?.items ?? []).filter((i) => !i.nonProcess).slice(0, 8);
  return (
    <Example n={1} title="Extents of the placed process items" origin={["engine", "assumption"]}
      originNote="published sizes are the sizer's; the boxes of compressors and exchangers are the case's declarations" run={b.engine}>
      {!L ? <Pending b={b} /> : (
        <>
          <Text size="sm">
            An item whose sizer published a diameter and a length is a cylinder with{" "}
            <Tex mode="inline" src={"d_x = d_y = D,\; d_z = H"} />; the ratio{" "}
            <Tex mode="inline" src={"H/D"} /> then follows from the sizing.  Other items stand on
            the box the case declares.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>item</Table.Th><Table.Th>kind</Table.Th><Table.Th>shape</Table.Th>
              <Table.Th>size from</Table.Th><Table.Th ta="right">d_x [m]</Table.Th>
              <Table.Th ta="right">d_y [m]</Table.Th><Table.Th ta="right">d_z [m]</Table.Th>
              <Table.Th ta="right">H/D</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.map((i) => (
                <Table.Tr key={i.id}>
                  <Table.Td ff="monospace">{i.id}</Table.Td><Table.Td>{i.kind}</Table.Td>
                  <Table.Td>{i.shape}, {i.orientation}</Table.Td>
                  <Table.Td>{i.footprintFrom === "published" ? "sizer" : "case"}</Table.Td>
                  <Table.Td ta="right">{fx(i.dx, 3)}</Table.Td><Table.Td ta="right">{fx(i.dy, 3)}</Table.Td>
                  <Table.Td ta="right">{fx(i.dz, 3)}</Table.Td>
                  <Table.Td ta="right">{i.footprintFrom === "published" && i.dx > 0 ? fx(i.dz / i.dx, 2) : "—"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
        </>
      )}
    </Example>
  );
}

/** The separator and the let-down drum, read from the engine's block. */
function pairOf(L: PlantLayout) {
  const ref = L.items.find((i) => i.id === REFERENCE_ITEM);
  const drum = L.items.find((i) => i.id === DRUM);
  return ref && drum ? { ref, drum } : null;
}

function Example2({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const p = L ? pairOf(L) : null;
  const row = L && p ? separationRows(L).find((r) => (r.a === p.ref.id && r.b === p.drum.id) || (r.a === p.drum.id && r.b === p.ref.id)) : undefined;
  const f = L && p ? findingsOf(L, "separation").find((x) => (x.a === p.ref.id && x.b === p.drum.id) || (x.a === p.drum.id && x.b === p.ref.id)) : undefined;
  return (
    <Example n={2} title="Distance of the let-down drum from the separator" origin={["engine", "page", "assumption"]}
      originNote="extents and the declared distance are the engine's block; the two distances are the chapter's arithmetic, beside the engine's finding" run={b.engine}>
      {!L || !p ? <Pending b={b} /> : (
        <>
          <Text size="sm">
            Both items are standing cylinders, <Tex mode="inline" src={"D_a"} /> = {fx(p.ref.dx, 3)} m
            (separator) and <Tex mode="inline" src={"D_b"} /> = {fx(p.drum.dx, 3)} m (let-down drum), on one
            line of <Tex mode="inline" src={"y"} />.  Centres {fx(p.ref.x, 2)} m and {fx(p.drum.x, 2)} m:
          </Text>
          <Tex mode="display" src={`s_\\mathrm{c} = ${fx(centreDistance(p.ref, p.drum), 3)}\\ \\text{m}, \\qquad s_\\mathrm{e} = ${fx(centreDistance(p.ref, p.drum), 3)} - \\frac{${fx(p.ref.dx, 3)} + ${fx(p.drum.dx, 3)}}{2} = ${fx(edgeDistance(p.ref, p.drum), 3)}\\ \\text{m}`} />
          <Text size="sm">
            {row ? (<>
              The table of the case declares {fx(row.required, 2)} m between kinds {row.kindA} and{" "}
              {row.kindB}, measured {row.measure === "edgeToEdge" ? "edge to edge" : "centre to centre"}; the
              measured distance in that sense is {fx(row.measured, 3)} m, {row.short
                ? `a shortfall of ${fx(row.required - row.measured, 3)} m` : `a margin of ${fx(row.measured - row.required, 3)} m`}.
            </>) : "No separation rule of the case names this pair of kinds."}{" "}
            {f ? `The engine's finding for the pair carries ${fx(f.value, 3)} m against ${fx(f.limit, 2)} m.`
               : "The engine holds no separation finding for the pair."}
          </Text>
        </>
      )}
    </Example>
  );
}

function Example3({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const p = L ? pairOf(L) : null;
  const row = L && p ? separationRows(L).find((r) => (r.a === p.ref.id && r.b === p.drum.id) || (r.a === p.drum.id && r.b === p.ref.id)) : undefined;
  return (
    <Example n={3} title="Least x of the drum under each measure word" origin={["engine", "page", "assumption"]}
      originNote="the declared distance and the extents are the engine's block; the bounds are the chapter's arithmetic" run={b.engine}>
      {!L || !p || !row ? <Pending b={b} /> : (() => {
        const xe = leastEastX(p.ref, p.drum, row.required, "edgeToEdge");
        const xc = leastEastX(p.ref, p.drum, row.required, "centreToCentre");
        return (
          <>
            <Text size="sm">
              With the declared <Tex mode="inline" src={"s_\\mathrm{min}"} /> = {fx(row.required, 2)} m, the drum standing east of the separator
              on the same <Tex mode="inline" src={"y"} /> is held to one of two bounds, depending on the word the table carries.
            </Text>
            <PanTable>
              <Table.Thead><Table.Tr>
                <Table.Th>measure</Table.Th><Table.Th>bound</Table.Th>
                <Table.Th ta="right">least x [m]</Table.Th><Table.Th ta="right">drum at x [m]</Table.Th>
                <Table.Th>result</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {([["edge to edge", `x_ref + (D_ref + D)/2 + s_min`, xe], ["centre to centre", `x_ref + s_min`, xc]] as const).map(([w, bound, x]) => (
                  <Table.Tr key={w}>
                    <Table.Td>{w}</Table.Td><Table.Td ff="monospace">{bound}</Table.Td>
                    <Table.Td ta="right">{fx(x, 3)}</Table.Td><Table.Td ta="right">{fx(p.drum.x, 3)}</Table.Td>
                    <Table.Td>{p.drum.x >= x - 1e-6 ? "holds" : `short by ${fx(x - p.drum.x, 3)} m`}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </PanTable>
            <Text size="sm">
              The two bounds differ by {fx(xe - xc, 3)} m, half the sum of the two diameters.  The
              table of the case measures {row.measure === "edgeToEdge" ? "edge to edge" : "centre to centre"}.
            </Text>
          </>
        );
      })()}
    </Example>
  );
}

function Example4({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const rows = L ? separationRows(L) : [];
  const shortPage = rows.filter((r) => r.short).length;
  const engineN = L ? findingsOf(L, "separation").length : 0;
  return (
    <Example n={4} title="Pairs checked against the table of kinds" origin={["engine", "page", "assumption"]}
      originNote="the declared table, the kinds and the footprints are the engine's block; each measured distance is the chapter's arithmetic" run={b.engine}>
      {!L ? <Pending b={b} /> : (
        <>
          <Text size="sm">
            {rows.length} placed pairs have kinds that a table names; the six with the least margin
            follow.  The chapter's arithmetic finds {shortPage} short; the engine reports {engineN} separation
            finding{engineN === 1 ? "" : "s"}.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>pair</Table.Th><Table.Th>kinds</Table.Th><Table.Th>measure</Table.Th>
              <Table.Th ta="right">measured [m]</Table.Th><Table.Th ta="right">declared [m]</Table.Th>
              <Table.Th ta="right">margin [m]</Table.Th><Table.Th>engine</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.slice(0, 6).map((r) => (
                <Table.Tr key={`${r.a}|${r.b}|${r.required}`}>
                  <Table.Td ff="monospace">{r.a} · {r.b}</Table.Td><Table.Td>{r.kindA} · {r.kindB}</Table.Td>
                  <Table.Td>{r.measure === "edgeToEdge" ? "edge" : "centre"}</Table.Td>
                  <Table.Td ta="right">{fx(r.measured, 2)}</Table.Td><Table.Td ta="right">{fx(r.required, 2)}</Table.Td>
                  <Table.Td ta="right">{fx(r.measured - r.required, 2)}</Table.Td>
                  <Table.Td>{engineHas(L, "separation", r.a, r.b) ? "announced" : "holds"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
        </>
      )}
    </Example>
  );
}

function Example5({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const p = L ? pairOf(L) : null;
  const row = L && p ? separationRows(L).find((r) => (r.a === p.ref.id && r.b === p.drum.id) || (r.a === p.drum.id && r.b === p.ref.id)) : undefined;
  return (
    <Example n={5} title="The drum placed by the draft rule, the separator taken as its predecessor" origin={["engine", "page", "assumption"]}
      originNote="extents and the declared distance are the engine's block; the two terms are the chapter's arithmetic of the draft" run={b.engine}>
      {!L || !p || !row ? <Pending b={b} /> : (() => {
        const g = Math.max(p.ref.dx, p.ref.dy, p.drum.dx, p.drum.dy);
        const xGap = p.ref.x + 0.5 * p.ref.dx + g + 0.5 * p.drum.dx;
        const xRule = leastEastX(p.ref, p.drum, row.required, "edgeToEdge");
        const xDraft = Math.ceil(Math.max(xGap, xRule) * 100 - 1e-9) / 100;
        return (
          <>
            <Text size="sm">
              The drafting gap is the largest plan extent of the two items, <Tex mode="inline" src={"g"} /> = {fx(g, 3)} m.
              The first term of the draft rule gives <Tex mode="inline" src={"x"} /> = {fx(xGap, 3)} m; the declared
              {" "}{fx(row.required, 2)} m edge to edge gives {fx(xRule, 3)} m.  The larger is taken and rounded up to the
              centimetre: {fx(xDraft, 2)} m.  {xRule > xGap ? "The declared separation governs." : "The drafting gap governs."}
              {" "}The drum of the case stands at {fx(p.drum.x, 2)} m.
            </Text>
          </>
        );
      })()}
    </Example>
  );
}

function Example6({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const w = L?.wind;
  const rows = L && w ? sectorRows(L.items, w) : [];
  const near = rows.filter((r) => r.withinReach).sort((p, q) => Math.abs(p.offDownwind) - Math.abs(q.offDownwind)).slice(0, 8);
  const agree = L ? rows.filter((r) => r.announced === engineHas(L, "ignitionDownwind", r.ignition, r.release)).length : 0;
  return (
    <Example n={6} title="Sector test of each release source against each ignition source" origin={["engine", "page", "assumption"]}
      originNote="the wind, the items, the sources and the findings are the engine's block; the bearings and the sector verdicts are the chapter's arithmetic" run={b.engine}>
      {!L ? <Pending b={b} /> : !w ? <Text size="sm">The case declares no wind.</Text> : (
        <>
          <Text size="sm">
            Wind from {fx(w.from, 0)} deg true, plan north at {fx(w.planNorth, 0)} deg, so the downwind direction is{" "}
            {fx(downwindBearing(w), 0)} deg; half-angle {fx(w.halfAngle, 0)} deg, reach {fx(w.reach, 0)} m.  Of {rows.length} release
            and ignition pairs, {rows.filter((r) => r.withinReach).length} lie within the reach; the verdicts of the chapter's arithmetic
            and of the engine agree on {agree} of {rows.length}.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>release</Table.Th><Table.Th>ignition</Table.Th>
              <Table.Th ta="right">s_c [m]</Table.Th><Table.Th ta="right">true bearing [deg]</Table.Th>
              <Table.Th ta="right">off downwind [deg]</Table.Th><Table.Th>chapter</Table.Th><Table.Th>engine</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {near.map((r) => (
                <Table.Tr key={`${r.release}|${r.ignition}`}>
                  <Table.Td ff="monospace">{r.release}</Table.Td><Table.Td ff="monospace">{r.ignition}</Table.Td>
                  <Table.Td ta="right">{fx(r.distance, 1)}</Table.Td><Table.Td ta="right">{fx(r.trueBearing, 1)}</Table.Td>
                  <Table.Td ta="right">{fx(r.offDownwind, 1)}</Table.Td>
                  <Table.Td>{r.announced ? "downwind" : "clear"}</Table.Td>
                  <Table.Td>{engineHas(L, "ignitionDownwind", r.ignition, r.release) ? "announced" : "clear"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="xs" c="dimmed">The eight pairs within reach that lie nearest the downwind direction.</Text>
        </>
      )}
    </Example>
  );
}

function Example7({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const rows = L ? zoneRows(L.items) : [];
  const agree = L ? rows.filter((r) => r.inside === L.findings.some((f) => f.kind === "ignitionInZone" && f.a === r.ignition && f.b === `${r.release}#zone${r.zone}`)).length : 0;
  return (
    <Example n={7} title="Ignition sources against the declared zone envelopes" origin={["engine", "page", "assumption"]}
      originNote="the zones, the items and the findings are the engine's block; the axis distances and the heights are the chapter's arithmetic" run={b.engine}>
      {!L ? <Pending b={b} /> : (
        <>
          <Text size="sm">
            {rows.length} pairs of declared zone and ignition source; the axis distance is taken to the nearest point of the
            ignition footprint.  The verdicts of the chapter's arithmetic and of the engine agree on {agree} of {rows.length}; the six
            closest to their envelope follow.
          </Text>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>release</Table.Th><Table.Th>zone</Table.Th><Table.Th>ignition</Table.Th>
              <Table.Th ta="right">d_axis [m]</Table.Th><Table.Th ta="right">r_z [m]</Table.Th>
              <Table.Th ta="right">height overlap [m]</Table.Th><Table.Th>chapter</Table.Th><Table.Th>engine</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.slice(0, 6).map((r) => (
                <Table.Tr key={`${r.release}|${r.zone}|${r.ignition}`}>
                  <Table.Td ff="monospace">{r.release}</Table.Td><Table.Td>{r.zone}</Table.Td>
                  <Table.Td ff="monospace">{r.ignition}</Table.Td>
                  <Table.Td ta="right">{fx(r.axisDistance, 2)}</Table.Td><Table.Td ta="right">{fx(r.radius, 2)}</Table.Td>
                  <Table.Td ta="right">{fx(r.heightOverlap, 2)}</Table.Td>
                  <Table.Td>{r.inside ? "inside" : "outside"}</Table.Td>
                  <Table.Td>{L.findings.some((f) => f.kind === "ignitionInZone" && f.a === r.ignition && f.b === `${r.release}#zone${r.zone}`) ? "announced" : "clear"}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
        </>
      )}
    </Example>
  );
}

function Example8({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const st = L ? pipeStats(L) : null;
  return (
    <Example n={8} title="Routed pipe lengths" origin={["engine", "page"]}
      originNote="the lengths are the engine's routes; the sum and the mean are the chapter's arithmetic beside the engine's own total" run={b.engine}>
      {!L || !st ? <Pending b={b} /> : (
        <>
          <Text size="sm">
            The engine routed {st.count} pipes on the rack.  Their lengths sum to {fx(st.total, 2)} m
            {L.summary ? <> (the engine's total: {fx(L.summary.pipeLength, 2)} m)</> : null}, a mean of {fx(st.mean, 2)} m per pipe.
            The longest are{" "}
            {st.longest.map((p, i) => `${p.id.replace(/^pipe:/, "")} ${fx(p.length, 2)} m${i < st.longest.length - 1 ? ", " : ""}`).join("")}.
            A move of the drum or of the control room changes these lengths at once; the register under the figure lists each pipe with its route.
          </Text>
        </>
      )}
    </Example>
  );
}

function Example9({ b }: { b: Bench }): JSX.Element {
  const L = b.layout;
  const pl = L?.plot;
  return (
    <Example n={9} title="Plot area and the share the footprints cover" origin={["engine", "page"]}
      originNote="the areas are the engine's plot block; the share is the chapter's quotient beside the engine's own" run={b.engine}>
      {!L || !pl ? <Pending b={b} /> : (
        <Text size="sm">
          The plot, the envelope of footprints, pipes, roads and declared areas grown by a margin of {fx(pl.margin, 1)} m,
          measures {fx(pl.xMax - pl.xMin, 1)} m by {fx(pl.yMax - pl.yMin, 1)} m, that is {fx(pl.plotArea, 0)} m2.  The footprints
          cover {fx(pl.footprintArea, 0)} m2, a share <Tex mode="inline" src={"f = A_\\mathrm{fp}/A_\\mathrm{plot}"} /> = {fx(pl.footprintArea / pl.plotArea, 4)}
          {" "}(the engine's quotient: {fx(pl.footprintShare, 4)}).  Where the case declares a land price, the appraisal prices the plot
          area, so each square metre added by spreading the items has a cost.
        </Text>
      )}
    </Example>
  );
}

// ---- the chapter -------------------------------------------------------------------------------

export function PlantLayoutTool(): JSX.Element {
  const b = useBench();
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => PLANT_LAYOUT_STEPS.find((s) => s.n === n)!.title;

  const sources = (
    <Box data-testid="plant-layout-sources">
      <Text size="sm">{SOURCES_PROVENANCE}</Text>
      {LAYOUT_SOURCES.map((s) => (
        <Box key={s.id} mt={6}>
          <Text size="sm">{s.cite}</Text>
          <Text size="xs" c="dimmed">{s.used}</Text>
        </Box>
      ))}
      <Text size="sm" mt={10}>
        Distance is one layer of protection among several; the other layers, and the case for removing a hazard
        before a layer is added, are treated in{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("process-safety")}>
          process safety
        </Anchor>
        , the relief devices that a plan must also find room for in{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("overpressure")}>
          overpressure design
        </Anchor>
        , and the volume that a bund must hold in{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("bund")}>
          secondary containment
        </Anchor>
        .  A pharmaceutical plant is laid out mostly inside a building, where the questions are rooms, grades, air
        pressures and the ways that people and material pass through them: the subject of{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("gmp-layout")}>
          the GMP interior of a tablet plant
        </Anchor>.
      </Text>
    </Box>
  );

  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the section's text: the figure's top is on the first screen.
    { id: "plot-plan", title: title(1),
      pieces: [bench(<BenchFigure b={b} />), bench(<BenchControls b={b} />), { kind: "step", n: 1 }] },
    { id: "item-extents", title: title(2), pieces: [{ kind: "step", n: 2 }, bench(<Example1 b={b} />)] },
    { id: "separation-distance", title: title(3),
      pieces: [{ kind: "step", n: 3 }, bench(<Example2 b={b} />), bench(<Example3 b={b} />)] },
    { id: "separation-by-kind", title: title(4), pieces: [{ kind: "step", n: 4 }, bench(<Example4 b={b} />)] },
    { id: "spacing-sources", title: title(5), pieces: [{ kind: "step", n: 5 }] },
    { id: "draft-arrangement", title: title(6), pieces: [{ kind: "step", n: 6 }, bench(<Example5 b={b} />)] },
    { id: "wind-and-ignition", title: title(7), pieces: [{ kind: "step", n: 7 }, bench(<Example6 b={b} />)] },
    { id: "hazardous-area-zones", title: title(8), pieces: [{ kind: "step", n: 8 }, bench(<Example7 b={b} />)] },
    { id: "pipe-length-and-plot-area", title: title(9),
      pieces: [{ kind: "step", n: 9 }, bench(<Example8 b={b} />), bench(<Example9 b={b} />)] },
    { id: "sources", title: "Sources", pieces: [bench(sources)] },
  ];
  const L = b.layout;
  const doc: LessonDoc = {
    form: "handbook",
    title: PLANT_LAYOUT_TITLE,
    question: PLANT_LAYOUT_OPENING,
    openingNumber: L?.summary ? (
      <Box data-opening-number="">
        <Text size="sm">
          The declared plan: {L.summary.placed} items placed, {L.summary.findings} finding{L.summary.findings === 1 ? "" : "s"},{" "}
          {L.summary.pipes} pipes of {fx(L.summary.pipeLength, 1)} m in all
          {L.plot ? <>, plot {fx(L.plot.plotArea, 0)} m2</> : null}.
        </Text>
        <OriginMark of="engine" run={b.engine} />
      </Box>
    ) : undefined,
    steps: PLANT_LAYOUT_STEPS, quiz: PLANT_LAYOUT_QUIZ, limits: PLANT_LAYOUT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="plant-layout" doc={doc} />;
}
