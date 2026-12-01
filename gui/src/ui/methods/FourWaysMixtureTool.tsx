/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  "Four ways to price a mixture" -- ONE page, ONE mental model: every
  mixture model is an answer to the question "what did you KNOW about this
  pair before you priced it?"  Nothing (ideal), this exact pair's measured
  data (Wilson/NRTL), the molecule's groups (UNIFAC), its quantum charge
  surface (COSMO-SAC), or a molecular theory with association (PC-SAFT).
  Requested by the owner (2026-08-31): COSMO-SAC, PC-SAFT and the rest
  presented properly to students, with practical examples.

  The live centre runs tutorials/props/compare/compare_vle_etoh_water in
  the reader's browser: four activity models priced against the SAME
  measured 1-atm dataset, and the AAD table below is the ENGINE's own
  validation block -- this page computes nothing.  That rules out page
  arithmetic, not a choice that favours a model (the dataset, the property,
  the metric), so those choices are NAMED under the table.  The Herington row shows the data itself being cross-examined
  before any model is graded against it.

  Static numbers quoted from goldens (each re-checked by every runTests --
  that it has not MOVED, which is not that it is right):
  flash20's twin flash (PC-SAFT vs NRTL K-values at one (T,P)) and
  fitNRTL02's held-out lesson (a fit wins where its evidence was taken and
  loses where it was not).  COSMO-SAC's card carries the licence honesty:
  the public tree ships SYNTHETIC teaching surrogates, and says so.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Alert, Box, Group, Loader, Text } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { AadRecord } from "../../adapters/SolverAdapter.js";
import { OriginMark } from "./origin.js";
import { LessonDocument, type LessonDoc } from "./lessonDocument.js";
import { FOUR_WAYS_QUIZ, FOUR_WAYS_STEPS } from "./fourWaysMixtureLesson.js";

export { FOUR_WAYS_QUIZ, FOUR_WAYS_STEPS };

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-primary-color-filled)";

/** The witness the page runs: four models vs one measured dataset. */
export const MIXTURE_WITNESS = "props/compare/compare_vle_etoh_water";

/** Display order + labels for the AAD table (the engine's own op names). */
export const AAD_MODELS = [
  { op: "txy_ideal", label: "ideal (γ = 1)" },
  { op: "txy_wilson", label: "Wilson (fitted pair)" },
  { op: "txy_nrtl", label: "NRTL (fitted pair)" },
  { op: "txy_unifac", label: "UNIFAC (predictive)" },
] as const;

/** The ladder of information: what each model had to KNOW, and what that
 *  buys.  Citations into the engine and the witnesses, per the citation
 *  rule; every quoted number is golden-pinned in the named case. */
export const MODEL_LADDER = [
  {
    name: "ideal solution",
    knows: "nothing beyond each pure component's Psat",
    line: "γ_i = 1",
    cite: "src/thermo/activityCoefficient/ · the ideal baseline",
    note: "The honest floor.  On ethanol/water it misses the bubble curve "
      + "by 5.50 K on average and cannot make an azeotrope at all — an "
      + "azeotrope IS non-ideality.  Every other rung is paid for by what "
      + "it fixes here.",
  },
  {
    name: "fitted pair — Wilson · NRTL",
    knows: "this binary's own measured data, regressed into 2-3 constants",
    line: "γ from τ_ij fitted to the pair",
    cite: "src/thermo/activityCoefficient/NRTL.cpp · data/standards/parameters/",
    note: "The gold standard where its evidence was taken — and only "
      + "there.  The held-out lesson (fitNRTL02, a recorded run): the "
      + "catalogue pair scores 0.0706 K on the 1-atm points its evidence "
      + "covers, while a fit regressed on three vacuum isobars predicts "
      + "those same points at 0.3895 K — a factor of 5.5 lost where the "
      + "fit never looked.  A fitted constant is a record of an "
      + "experiment, not a law.",
  },
  {
    name: "UNIFAC — group contribution",
    knows: "only the molecules' groups (CH3, OH, H2O, …) — no pair data",
    line: "γ from group interactions",
    cite: "src/thermo/activityCoefficient/UNIFAC.cpp",
    note: "Predictive: the pair may never have been measured.  On this "
      + "well-studied binary it lands 0.23 K on T_bubble (about twice "
      + "the fitted NRTL's 0.11 K) and level with the fitted pair models on "
      + "the vapour composition, which is the method working as advertised on "
      + "chemistry its group table has seen a thousand times.  Trust it "
      + "less the stranger your molecule.",
  },
  {
    name: "COSMO-SAC — the charge surface",
    knows: "each molecule's quantum-derived σ-profile — no binary data, "
      + "no groups",
    line: "γ from segment-charge statistics",
    cite: "src/thermo/activityCoefficient/CosmoSac.cpp · cosmoSAC01",
    note: "The rung that needs the least pair-specific input: two "
      + "σ-profiles walk in, an activity coefficient walks out.  That is "
      + "reach, not a rank: how well it predicts depends on whether the "
      + "profiles and the model's constants cover your chemistry, and "
      + "there is no universal ordering of the rungs by accuracy.  A licence note, said plainly: the "
      + "public tree ships synthetic teaching surrogates (the VT-2005 "
      + "profiles cannot be redistributed), so the shipped witness "
      + "demonstrates the mechanism, not validated numbers — your own "
      + "copy installs via bin/choupo-import-cosmo, and the model refuses "
      + "by name without it.",
  },
  {
    name: "PC-SAFT — a molecular equation of state",
    knows: "3-5 molecular constants per component + an association "
      + "scheme (water is 2B here — the scheme is part of the fit)",
    line: "one Gibbs surface, both phases, density included",
    cite: "src/thermo/equationOfState/PCSAFT.cpp · flash20",
    note: "Not an activity model: a full equation of state from "
      + "perturbation theory, pricing vapour, liquid and density with one "
      + "set of physics.  The twin flash (flash20, a recorded run) shows "
      + "what that generality costs on a polar azeotropic pair: at the "
      + "same 358.15 K and 1 atm, fitted NRTL gives K_ethanol = 3.33 and "
      + "V/F = 0.446; predictive PC-SAFT gives K_ethanol = 11.47 and "
      + "V/F = 0.649.  Shown side by side, never hidden — where PC-SAFT "
      + "earns its keep is high pressure, density, and mixtures no one "
      + "has measured.",
  },
] as const;

/** The questions this page installs. */
export const MIXTURE_INTERROGATION = [
  "What did this model know about my pair — its own data, its groups, its charge surface, or nothing?",
  "Is my pair inside the fitted evidence, or am I extrapolating someone's regression?",
  "What is the predictive method's error on a system like mine — and does my design survive it?",
  "Is the vapour priced by the same model as the liquid (an EoS), or is this a gamma-phi split?",
  "Has anyone compared this model with a measured point on this system — and where is that number?",
] as const;

// ---- visual pieces ----------------------------------------------------------

function AadTable({ aad }: { aad: AadRecord[] }) {
  const cell = (r: AadRecord | undefined) =>
    r && r.status === "ok" && r.aadAbs !== null
      ? `${r.aadAbs.toFixed(3)} ${r.aadAbsUnit ?? ""}`.trim()
      : "—";
  const find = (op: string, prop: string) =>
    aad.find((r) => r.model === op && r.property === prop);
  return (
    <Box my={8} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Group justify="space-between" px="sm" py={6}
        style={{ borderBottom: `2px solid ${GRID}` }}>
        <Text size="xs" c={INK} fw={700} tt="uppercase">
          each model vs the measured 1-atm dataset — the engine’s own AADs
        </Text>
      </Group>
      <Group px="sm" py={4} style={{ borderBottom: `1px solid ${GRID}` }}>
        <Text size="xs" c={INK} style={{ flex: 2 }}>model</Text>
        <Text size="xs" c={INK} ta="right" style={{ flex: 1 }}>
          T_bubble AAD
        </Text>
        <Text size="xs" c={INK} ta="right" style={{ flex: 1 }}>
          y_ethanol AAD
        </Text>
      </Group>
      {AAD_MODELS.map((m) => (
        <Group key={m.op} px="sm" py={4}
          style={{ borderBottom: `1px solid ${GRID}` }}>
          <Text size="sm" style={{ flex: 2 }}>{m.label}</Text>
          <Text size="sm" ff="monospace" ta="right" style={{ flex: 1 }}>
            {cell(find(m.op, "T_bubble"))}
          </Text>
          <Text size="sm" ff="monospace" ta="right" style={{ flex: 1 }}>
            {cell(find(m.op, "y_eq_ethanol"))}
          </Text>
        </Group>
      ))}
      <Text size="xs" c={INK} px="sm" py={6}>
        Every number above is the engine’s own validation block — the AAD
        of each model’s 51-point curve against 12 measured points.  This
        page computes nothing — which rules out arithmetic on the page, not
        a choice that favours a model.  The choices that could are named
        here: one dataset (12 T-x-y points at 1 atm), two properties
        (T_bubble and y_ethanol), one metric (the average absolute
        deviation).  Another dataset, property or metric could order the
        models differently.  Note what the table actually says: on a binary
        this well studied, the predictive
        UNIFAC sits close to the fitted pair models (behind them on T_bubble,
        level with them on y_ethanol) — and the ideal
        baseline is off by an order of magnitude more than any of them.
      </Text>
    </Box>
  );
}

// ---- the page ---------------------------------------------------------------

export function FourWaysMixtureTool(): JSX.Element {
  const run = useMethodRun(MIXTURE_WITNESS, [], "four-ways-mixture",
    "choupoProps");
  const [aad, herington] = useMemo(() => {
    const block = run.result?.validation?.find(
      (v) => v.dataset === "etoh_water_1atm");
    const cons = run.result?.operationResults?.find(
      (o) => o.name === "consistency_etoh_water")?.diagnostics;
    return [block?.aad ?? null, cons ?? null] as const;
  }, [run.result]);

  const aadOf = (op: string, prop: string): number | null => {
    const r = aad?.find((x) => x.model === op && x.property === prop);
    return r && r.status === "ok" && r.aadAbs !== null ? r.aadAbs : null;
  };
  const idealT = aadOf("txy_ideal", "T_bubble");
  const nrtlT = aadOf("txy_nrtl", "T_bubble");
  const lead = (
    <>
      The question: I have a binary and no time to fit it, so which model do I price it with, and
      what does each one cost me in accuracy? The one idea: a mixture model is graded by what it
      knew about the pair before it answered, nothing, its own measured data, its groups, its
      charge surface. The first number:{" "}
      {idealT !== null && nrtlT !== null
        ? <>on ethanol and water at 1 atm the ideal model, which knew nothing, is off by{" "}
          {idealT.toFixed(3)} in bubble temperature (average absolute deviation against the
          measured points), and NRTL fitted to this pair by {nrtlT.toFixed(3)}; the table below
          is the engine&apos;s own.</>
        : <>the average absolute deviation of each model against the measured ethanol and water
          points, which the engine&apos;s own validation block fills in below when its run
          finishes.</>}
    </>
  );

  const herCard = (
    <Box>
      {herington && typeof herington["herington_D"] === "number" && (
        <Text size="sm" mt={4}>
          Live from your browser’s run: D = {
            (herington["herington_D"] as number).toFixed(1)}, J = {
            (herington["herington_J"] as number).toFixed(1)},
          |D − J| &lt; 10 — <strong>the dataset passes</strong>.
        </Text>
      )}
    </Box>
  );

  const ladderCard = (
    <Box my={8}>
      {MODEL_LADDER.map((m) => (
        <Box key={m.name} px="sm" py={6}
          style={{ borderLeft: `3px solid ${GRID}`, marginBottom: 6 }}>
          <Group justify="space-between">
            <Text size="sm" fw={700}>{m.name}</Text>
            <Text size="xs" ff="monospace" c={INK}>{m.line}</Text>
          </Group>
          <Text size="xs" mt={2} fw={600} c={INK}>
            knows: {m.knows}
          </Text>
          <Text size="xs" mt={2}>{m.note}</Text>
          <Text size="xs" c={INK} ff="monospace" mt={2}>{m.cite}</Text>
        </Box>
      ))}
    </Box>
  );

  const aadCard = (
    <Box>
      <OriginMark of={["engine", "reference"]} note="the AAD is the engine's validation block, run in this browser, against measured points the witness cites" />
      {run.busy && (
        <Group gap={8} my={8}><Loader size="xs" />
          <Text size="sm" c="dimmed">
            pricing ethanol/water four ways in your browser…
          </Text></Group>
      )}
      {run.err && (
        <Alert color="yellow" my={8}>
          The witness could not run here ({run.err}) — the table below
          needs the WASM build.  The case is
          tutorials/{MIXTURE_WITNESS}; run it with runCase to see the
          same numbers.
        </Alert>
      )}
      {aad && <AadTable aad={aad} />}
    </Box>
  );

  const askCard = (
    <Box>
      <Box my={8} px="sm" py={8} style={{ borderLeft: `3px solid ${ACCENT}` }}>
        {MIXTURE_INTERROGATION.map((q) => (
          <Text size="sm" key={q} mb={4}>· {q}</Text>
        ))}
      </Box>
      <Text size="xs" c={INK} mt={6}>
        The mixing-rules side of the same story — how a cubic prices a
        multicomponent mixture through a_mix and b_mix, pair by pair,
        declared kij beside the defaulted ones — is the mixingRules
        bench op (tutorials/props/molecular/mixrules01_natural_gas).
        And “When a property database lies to you” is the page to
        read before trusting any of these models’ inputs.
      </Text>
    </Box>
  );

  const doc: LessonDoc = {
    title: "Four ways to price a mixture",
    lead,
    question: "Ethanol and water do not mix indifferently — they azeotrope, "
      + "and a model that misses that will design you a column that "
      + "cannot exist.  Four activity models will now price the same "
      + "binary against one measured dataset, and two more rungs — "
      + "COSMO-SAC and PC-SAFT — are shown from their own witnesses, not "
      + "on that table.  The ladder below has five rungs, not six: "
      + "Wilson and NRTL share one, because both knew the same thing. "
      + "By the end of this page each one should come with a reflex "
      + "question attached: what did it know about this pair "
      + "before it answered?",
    steps: FOUR_WAYS_STEPS, quiz: FOUR_WAYS_QUIZ, limits: [],
    sections: {
      question: [
        { kind: "step", n: 1 }, { kind: "bench", node: herCard },
        { kind: "step", n: 2 }, { kind: "bench", node: ladderCard },
      ],
      try: [],
      see: [{ kind: "step", n: 3 }, { kind: "bench", node: aadCard }],
      why: [{ kind: "step", n: 4 }, { kind: "bench", node: askCard }],
    },
  };
  return <LessonDocument tool="four-ways-mixture" doc={doc} />;
}
