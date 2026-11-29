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
  McCabeTool -- "Distillation, one step at a time" (C535, chapter McCabe of
  the Distillation family).  Moved out of MethodsWorkspace.tsx; the page is now
  a LessonDoc drawn by the one renderer (lessonDocument.tsx).  The engine feed
  is unchanged: binaryVleSpec (kind mccabe) -> choupoProps; McCabePlot only
  does the geometry on the curve it is handed.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useState } from "react";
import {
  Alert, Box, Button, Group, Loader, Select, Stack, Text, Title,
} from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";

import { metaByName, type ComponentMeta } from "../../case/catalogue.js";
import type { ExploreSpec } from "../../case/exploreSynth.js";
import {
  binaryVleSpec, orderBinaryByVolatility, type LocalUnifac,
} from "../../case/methodFeeds.js";
import { hasPair } from "../../case/pairsCatalogue.js";
import { hasUnifacGroups } from "../../case/unifacGroups.js";
import { paToDisplay, parsePressure, pressureLabel } from "../../state/displayUnits.js";
import { useStore } from "../../state/store.js";
import { popOutExploreMccabe } from "../explore/exploreMccabePopOut.js";
import { dropCsvColumn } from "../plotting/csvShape.js";
import { McCabePlot } from "../plotting/McCabePlot.js";
import { HandOffFooter, useEngineCsv } from "./engineBench.js";
import { KnobField, KnobNumber } from "./knobPanel.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import { MCCABE_LEAD, MCCABE_LIMITS, MCCABE_QUIZ, MCCABE_STEPS } from "./mccabeLesson.js";
import { OriginMark } from "./origin.js";

// ---- McCabe-Thiele ----------------------------------------------------------
// The SAME engine feed the Explorer's T-x-y uses (binaryVleSpec, kind mccabe):
// the equilibrium curve y*(x) arrives ALREADY COMPUTED by the engine; the R/q
// staircase in McCabePlot is pure geometry over it, zero re-solve.

/* THE ONE-ROW CONSTANTS ARE GONE, with the row they measured.  This tool's
 * setup bar needed 1020 px to stay on one line and the psychrometric one 1520 —
 * numbers that existed to decide whether a horizontal strip should wrap.  A
 * vertical panel does not wrap; it scrolls, and its width is the reader's.  The
 * FIT RULE they fed (`fitsRow`) is not gone at all: it now decides whether the
 * panel starts folded, asked of the panel's own minimum against the measured
 * host (ui/panelContract.autoCollapseDefault). */

export function McCabeTool({ catalogue, localUnifac, componentFiles }: {
  catalogue: ComponentMeta[];
  localUnifac: LocalUnifac;
  componentFiles: Record<string, string>;
}): JSX.Element {
  const prefs = useStore((s) => s.displayPrefs);
  const Pu = prefs.pressure;
  const [compA, setCompA] = useState("benzene");
  const [compB, setCompB] = useState("toluene");
  const [activity, setActivity] = useState("NRTL");
  const [eos, setEos] = useState("idealGas");
  const [P, setP] = useState(101325);   // Pa, canonical SI
  const [nPts, setNPts] = useState(60);

  const vleNames = useMemo(
    () => catalogue.filter((m) => m.vleAble).map((m) => m.name).sort(),
    [catalogue]);

  // Honest DEFAULT model (same rule as the Explorer): a fitted-pair model with
  // NO curated pair silently collapses to ideal — when the pair has UNIFAC
  // groups instead, default to predictive UNIFAC.  Fires only on a component
  // change, so a manual model pick for the same pair is respected.
  useEffect(() => {
    const unifacAble = (c: string) =>
      (metaByName(c, catalogue)?.hasUnifac ?? false) || hasUnifacGroups(c, localUnifac);
    if (!unifacAble(compA) || !unifacAble(compB)) return;
    setActivity((prev) =>
      (prev === "NRTL" || prev === "Wilson") && !hasPair(prev, compA, compB) ? "UNIFAC" : prev);
  }, [compA, compB, catalogue, localUnifac]);

  const pairOk = compA !== compB && !!metaByName(compA, catalogue)?.vleAble
    && !!metaByName(compB, catalogue)?.vleAble;
  const spec = useMemo<ExploreSpec | null>(() => pairOk
    ? binaryVleSpec({
        pair: [compA, compB], catalogue, kind: "mccabe",
        activity, eos, P, n: nPts, localUnifac,
        componentFiles: Object.keys(componentFiles).length > 0 ? componentFiles : undefined,
      })
    : null,
  [pairOk, compA, compB, catalogue, activity, eos, P, nPts, localUnifac, componentFiles]);

  const { csv, err, busy, advisories } = useEngineCsv(spec);
  // The plot reads y_eq_<more volatile>: pass the pair in the SAME order the
  // spec ran it, so the curve lookup can never miss.
  const [vA, vB] = orderBinaryByVolatility([compA, compB], catalogue);
  const mccabeCsv = csv ? dropCsvColumn(csv, "liquid_stable") : null;

  // The Explorer's no-lie rule rides along: a fitted-pair model with no
  // curated pair is announced, never silently drawn as ideal.
  const idealLie = (activity === "NRTL" || activity === "Wilson") && pairOk
    && !hasPair(activity, compA, compB)
    ? `No curated ${activity} pair covers ${compA}–${compB}, so this diagram assumes ideal mixing — `
      + `it cannot show an azeotrope. Switch γ to UNIFAC (predictive, from the components' groups), `
      + `or curate a ${activity} pair for this system.`
    : null;

  const alerts: React.ReactNode[] = [];
  if (err) alerts.push(<Alert key="err" color="red" variant="light">{err}</Alert>);
  if (!pairOk) alerts.push(
    <Alert key="pair" color="yellow" variant="light" title="Pick a binary">
      McCabe-Thiele needs two different compounds that both have vapour-liquid equilibrium data.
    </Alert>);
  if (idealLie) alerts.push(
    <Alert key="ideal" color="orange" variant="light"
      title="Assuming ideal mixing — not your real system">
      <Text size="xs">{idealLie}</Text>
    </Alert>);
  if (advisories.length > 0) alerts.push(
    <Alert key="adv" color="yellow" variant="light" title="Solver advisory">
      {advisories.map((a) => <Text key={a} size="xs">{a}</Text>)}
    </Alert>);

  // ONE plot pane, whichever way the setup bar is folded — the fold moves
  // chrome around the diagram, never a second copy of it.
  const plotPane = (
    <Box style={{ minWidth: 0, height: 520, position: "relative" }}>
      {mccabeCsv ? (
        <McCabePlot csv={mccabeCsv} compA={vA} compB={vB} P={P} allowWide />
      ) : (
        <Box style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
          {busy
            ? <Group gap={8}><Loader size="sm" /><Text size="sm" c="dimmed">computing the equilibrium curve…</Text></Group>
            : <Text size="sm" c="dimmed" ta="center" maw={460}>
                The engine computes the real equilibrium curve y*(x) for the pair at P;
                the staircase then re-walks in pure geometry as you turn R and q.
              </Text>}
        </Box>
      )}
    </Box>
  );

  const setupRail = (
      <>
        <KnobField label="light">
          <Select size="xs" searchable data={vleNames} value={compA} w="100%"
            onChange={(v) => setCompA(v ?? compA)} allowDeselect={false} />
        </KnobField>
        <KnobField label="heavy">
          <Select size="xs" searchable data={vleNames} value={compB} w="100%"
            onChange={(v) => setCompB(v ?? compB)} allowDeselect={false} />
        </KnobField>
        <KnobField label="γ (activity model)">
          <Select size="xs" data={["ideal", "NRTL", "Wilson", "UNIFAC"]} value={activity}
            onChange={(v) => setActivity(v ?? "NRTL")} w="100%" allowDeselect={false} />
        </KnobField>
        <KnobField label="EoS (vapour)">
          <Select size="xs" data={["idealGas", "SRK", "PR"]} value={eos}
            onChange={(v) => setEos(v ?? "idealGas")} w="100%" allowDeselect={false} />
        </KnobField>
        <KnobNumber label={`P (${pressureLabel(Pu)})`} value={paToDisplay(P, Pu)}
          onChange={(v) => setP(parsePressure(v, Pu))} />
        <KnobNumber label="points on the curve" value={nPts} min={2}
          onChange={setNPts} />
        {busy && (
          <Group gap={6} wrap="nowrap">
            <Loader size="xs" /><Text size="xs" c="dimmed">computing…</Text>
          </Group>
        )}
        {mccabeCsv && (
          <Button variant="light" size="compact-xs" color="accent"
            leftSection={<IconExternalLink size={14} />}
            aria-label="pop out McCabe analyzer"
            onClick={() => popOutExploreMccabe({
              csv: mccabeCsv, compA: vA, compB: vB, P, model: activity,
            })}>
            Pop out the analyzer
          </Button>
        )}
      </>
  );

  const lead = MCCABE_LEAD;
  const doc: LessonDoc = {
    title: "Distillation, one step at a time",
    lead: `The question. ${lead.question}  The one idea. ${lead.idea}  One number. ${lead.number}`,
    question: "A distillation column splits a mixture into a purer top and a "
      + "purer bottom product.  Every extra stage (a tray, in effect) makes "
      + "the column dearer; every extra bit of liquid sent back down from "
      + "the top (the reflux) costs reboiler energy for as long as the plant "
      + "runs.  You might expect less reflux to need only a few more trays.  "
      + "Up to a point it does, and then no number of stages is enough.  "
      + "So how many stages does the split need, and how does that depend "
      + "on the reflux?",
    steps: MCCABE_STEPS, quiz: MCCABE_QUIZ, limits: MCCABE_LIMITS,
    sections: {
      question: [{ kind: "step", n: 1 }],
      try: [
        { kind: "bench", node: (
          <>
            <Box>
              <Title order={5}>Now walk it</Title>
              <Text size="sm" mt={4}>
                Pick a pair and the engine computes the real equilibrium curve
                y*(x) at your pressure; the staircase then re-walks in pure
                geometry as you turn the reflux ratio and the feed condition on
                the diagram itself.  Choosing the components is part of the
                lesson here — the same construction on ethanol/water and on
                benzene/toluene teaches two different things.
              </Text>
            </Box>
            <Box style={{ display: "grid", gap: 14, marginTop: 14,
              gridTemplateColumns: "minmax(210px, 250px) 1fr" }}>
              <Stack gap={8}>
                <OriginMark of="assumption" note="the pair, P, R and q you choose" />
                {setupRail}
              </Stack>
              <Box style={{ minWidth: 0 }}>
                <OriginMark of={["engine", "page"]}
                  note="y*(x) is a choupoProps run in this browser; the operating lines, the staircase and its stage counts are the page's geometry on that curve" />
                {plotPane}
              </Box>
            </Box>
          </>
        ) },
        { kind: "bench", node: <HandOffFooter spec={spec} alerts={[]} /> },
      ],
      //  Steps 2-4 follow the figure (DEV.md 4c C277): the picture a student
      //  stays for comes after ONE step, not three.
      see: [{ kind: "step", n: 2 }, { kind: "step", n: 3 }, { kind: "step", n: 4 }],
      why: [{ kind: "step", n: 5 }],
    },
  };
  return <LessonDocument tool="mccabe" doc={doc} alerts={alerts} />;
}
