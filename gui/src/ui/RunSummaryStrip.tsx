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
  RunSummaryStrip -- THE FLOWSHEET'S RUN, SAID WHERE THE READER LOOKS (DEV.md
  4c C168, slice 1).

  Replaces the post-run toast ("Run complete -- see Streams", gone in four
  seconds).  A persistent strip above the canvas, one line, every value the
  ENGINE's (case/runSummary.ts picks them; nothing is computed here but the
  display-unit conversion the stream table also applies):

    before a run   "Not run yet" -- and that the canvas shows the case's
                   DECLARED inputs and the SEEDS of 0/, not results
    running        "Running…"
    after a run    converged · recycle loops · mass closure · energy residual ·
                   advisories (and model boundaries) · the products' F, T, P,
                   with doors to Streams, Reports and the Log
    failed         that the drawn result is from an earlier run

  ONE BUTTON HIDES IT (FoldButton; folded by default on a narrow screen).
  Hidden, one line stays: the sentence, in red when the run did not converge,
  and a red badge for each law the engine says is violated.  A FAILED run is
  never hidden: its reason stays, so there is nothing to fold and no button.

  It is a STATUS REGION (role=status, aria-live=polite): the sentence that
  changes when a run ends is announced to a screen reader once, without
  stealing focus (WCAG 4.1.3).
\*---------------------------------------------------------------------------*/

import type { ReactNode } from "react";
import { Anchor, Badge, Box, Group, Text, Tooltip } from "@mantine/core";

import { declaredProductNames, engineFailureLine, runSummary, runSummarySentence, type RunSummary } from "../case/runSummary.js";
import type { RunResult } from "../adapters/SolverAdapter.js";
import { PANELS } from "../state/prefs.js";
import { useStore, type WorkspaceKey } from "../state/store.js";
import { useCoarsePointer, useNarrowViewport } from "./methods/methodsChrome.js";
import {
  dutyLabel, flowBasis, formatDuty, formatFlow, formatPressure, formatSig, formatTemperature, pressureLabel, temperatureLabel,
} from "../state/displayUnits.js";

function Item({ label, children, title }: { label: string; children: ReactNode; title?: string }) {
  return (
    <Group gap={4} wrap="nowrap" title={title} style={{ flex: "0 0 auto" }}>
      <Text size="11px" c="dimmed" tt="uppercase" fw={700} style={{ letterSpacing: 0.4 }}>{label}</Text>
      <Text size="xs" ff="monospace">{children}</Text>
    </Group>
  );
}

const NOT_PUBLISHED = <Text span size="xs" c="dimmed" fs="italic">not published</Text>;

function Door({ to, children }: { to: WorkspaceKey; children: ReactNode }) {
  const setActiveWorkspace = useStore((s) => s.setActiveWorkspace);
  return (
    <Anchor component="button" type="button" size="xs" onClick={() => setActiveWorkspace(to)}>
      {children}
    </Anchor>
  );
}

function Products({ s, noStreamStates, declared }: {
  s: RunSummary; noStreamStates: boolean; declared: string[];
}) {
  const prefs = useStore((st) => st.displayPrefs);
  if (s.products.length === 0) {
    //  A run that published NO stream states (a time-integrated one) has not
    //  said "no products": it has not said anything about them (C481).
    if (noStreamStates && declared.length > 0)
      return (
        <Item label="products"
          title="This run is time-integrated: it writes its streams to the <t>/ directories and publishes no steady stream table, so no product state is drawn here.  The Trajectory plot carries the vessel's state over time.">
          {declared.join(", ")} <i>(no steady state published)</i>
        </Item>
      );
    return <Item label="products">none</Item>;
  }
  const mass = flowBasis(prefs.flow) === "mass";
  return (
    <Group gap={10} wrap="wrap" style={{ minWidth: 0 }}>
      <Text size="11px" c="dimmed" tt="uppercase" fw={700} style={{ letterSpacing: 0.4 }}>products</Text>
      {s.products.map((p) => {
        //  The engine's own fields: F (kmol/s, overall) or F_mass (kg/s),
        //  converted to the display unit like every stream table.
        const F = mass ? p.F_mass : p.F;
        return (
          <Text key={p.name} size="xs" ff="monospace" data-run-product={p.name} style={{ whiteSpace: "nowrap" }}>
            <b>{p.name}</b>{" "}
            {F === undefined ? "—" : `${formatFlow(F, prefs.flow)} ${prefs.flow}`}
            {" · "}{formatTemperature(p.T, prefs.temperature)} {temperatureLabel(prefs.temperature)}
            {" · "}{formatPressure(p.P, prefs.pressure)} {pressureLabel(prefs.pressure)}
          </Text>
        );
      })}
    </Group>
  );
}

import { RunReplay } from "./RunReplay.js";
import { FoldButton, useFold } from "./FoldButton.js";

/** The room the hide / show button needs on a touch screen, its gap included
 *  (69 px wide, measured; 61 with a mouse). */
const FOLD_W = 80;

export function RunSummaryStrip() {
  const runResult: RunResult | null | undefined = useStore((s) => s.runResult);
  const runStatus = useStore((s) => s.runStatus);
  const duty = useStore((s) => s.displayPrefs.duty);
  const flowsheet = useStore((st) => st.caseFiles?.flowsheet);
  const touch = useCoarsePointer();
  const narrow = useNarrowViewport();
  const s = runResult && runResult.status === "done" ? runSummary(runResult) : null;
  const phase = runStatus === "running" ? "running" : runStatus === "error" ? "error" : s ? "done" : "idle";
  const sentence = runSummarySentence(s, phase);
  const [open, toggle] = useFold(PANELS.runSummary);
  const foldable = phase === "done" || phase === "idle";

  return (
    <Box data-run-summary={phase} style={{
      flex: "0 0 auto", paddingBlock: 4, paddingLeft: 16,
      borderBottom: "1px solid light-dark(var(--mantine-color-gray-3), var(--mantine-color-dark-5))",
      background: "light-dark(var(--mantine-color-white), var(--mantine-color-dark-7))",
      display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", minWidth: 0,
      //  The button sits in the top right corner.  On a wide screen every row
      //  stops short of it; on a narrow one only the first row does (the
      //  sentence's own padding), so the rows below keep the whole width.
      position: "relative", paddingRight: foldable && !narrow ? (touch ? 8 + FOLD_W : 68) : 16,
    }}>
      {/* The status region: the ONE sentence that changes when a run ends. */}
      <Text size="xs" fw={700} role="status" aria-live="polite" data-run-status=""
        c={!open && s?.converged === false && phase === "done"
          ? "light-dark(var(--mantine-color-red-8), var(--mantine-color-red-4))" : undefined}
        style={{ display: "flex", alignItems: "center",
          minHeight: foldable && touch ? 32 : undefined,
          flex: foldable && narrow ? "1 1 100%" : "0 1 auto",
          paddingRight: foldable && narrow ? FOLD_W : undefined }}>
        {sentence}
      </Text>
      {!open && phase === "done" && s?.violatedLaws.map((l) => (
        <Badge key={l} size="sm" color="red" variant="filled" data-violated-law={l}
          style={{ textTransform: "none" }}>
          {l} violated
        </Badge>
      ))}
      {open && phase === "done" && <RunReplay />}
      {open && phase === "idle" && (
        <Text size="xs" c="dimmed">
          The canvas shows the case's declared inputs and, on produced streams, the seeds of
          its <code>0/</code> files -- starting values, not results.  A phase is drawn only where
          the <code>0/</code> file declares one; "?" means the run resolves it.
        </Text>
      )}
      {phase === "error" && (
        <>
          {engineFailureLine(runResult?.log) && (
            <Text size="xs" ff="monospace" data-run-failure="">
              Engine: {engineFailureLine(runResult?.log)}
            </Text>
          )}
          <Text size="xs" c="dimmed">Anything drawn is from an earlier run. <Door to="log">Log</Door></Text>
        </>
      )}
      {open && s && phase === "done" && (
        <>
          <Item label="converged" title={s.inheritedFrom !== null
            ? `${s.inheritedFrom} was solved inside the plant run, and this is that run's verdict.  The engine tests convergence once per run, over every unit and tear, not per sector, and the loops that carry the plant's recycles pass THROUGH this sector rather than belong to it.  Run the sector alone for a test of its own.`
            : "The engine's own verdict (converged in the result)."}>
            {s.converged === null ? NOT_PUBLISHED
              : s.converged ? (s.inheritedFrom !== null ? "yes (plant run)" : "yes")
              : <Badge size="xs" color="red" variant="filled">{s.inheritedFrom !== null ? "no (plant run)" : "no"}</Badge>}
            {s.recycleLoops > 0 ? ` · ${s.recycleLoops} recycle loop${s.recycleLoops === 1 ? "" : "s"}` : ""}
          </Item>
          <Item label="mass" title={s.mass?.scope === "process"
            ? "The PROCESS closure the engine published: the declared utility circuits are set aside (the total closure is in Reports)."
            : "The plant-boundary mass closure the engine published."}>
            {s.mass === null ? NOT_PUBLISHED
              : s.mass.pct === null ? <Text span size="xs" c="dimmed" fs="italic">unavailable</Text>
              : `${formatSig(s.mass.pct, 6)} %${s.mass.scope === "process" ? " (process)" : ""}`}
          </Item>
          <Item label="energy" title={s.inheritedFrom !== null
            ? `The engine closes the first law once, on the PLANT boundary (the plant run's energy balance); it publishes no energy balance for ${s.inheritedFrom} alone.  Run the sector alone for one over its own boundary.`
            : "The plant-boundary first law the engine published: its residual, and its percentage of the energy exchanged where the engine has that scale."}>
            {s.energy === null
              ? (s.inheritedFrom !== null
                ? <Text span size="xs" c="dimmed" fs="italic">closed on the plant boundary, not per sector</Text>
                : NOT_PUBLISHED)
              : <>residual {formatDuty(s.energy.residualKW, duty, 4)} {dutyLabel(duty)}
                  {s.energy.pct === null ? " (no scale for a %)" : ` (${formatSig(s.energy.pct, 3)} %)`}</>}
          </Item>
          <Item label="advisories" title="What the engine raised that qualifies the answer -- grouped in the Log and on the Streams tab.">
            {s.advisories}
            {s.modelBoundaries.total > 0 ? ` · ${s.modelBoundaries.total} model boundar${s.modelBoundaries.total === 1 ? "y" : "ies"}`
              + (s.modelBoundaries.refused > 0 ? ` (${s.modelBoundaries.refused} refused)` : "") : ""}
          </Item>
          <Products s={s} noStreamStates={(runResult?.streams.length ?? 0) === 0}
            declared={declaredProductNames(flowsheet)} />
          <Group gap={8} wrap="nowrap" style={{ flex: "0 0 auto" }}>
            {s.declaredViews > 0 && (
              <Tooltip label="The figures and tables this case declares: the run set beside the measured data" withArrow>
                <span data-door="views"><Door to="plots">Views</Door></span>
              </Tooltip>
            )}
            <Tooltip label="The stream table, the balances and the advisories" withArrow>
              <span><Door to="streams">Streams</Door></span>
            </Tooltip>
            <Door to="reports">Reports</Door>
            <Door to="log">Log</Door>
          </Group>
        </>
      )}
      {foldable && (
        <Box style={{ position: "absolute", display: "flex", top: touch ? 4 : 2, right: narrow ? 16 : 8 }}>
          <FoldButton id="run-summary" open={open} onToggle={toggle} what="the run summary" />
        </Box>
      )}
    </Box>
  );
}
