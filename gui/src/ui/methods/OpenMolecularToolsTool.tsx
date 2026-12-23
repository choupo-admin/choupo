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
  OpenMolecularToolsTool -- "From molecular structure to properties: the open
  computational tools".

  A handbook chapter (C535 rollout) with a live engine.  Three bundled cases
  run in the browser (choupoProps):
    props/compare/unifacDortmund02_butanol_water_gamma_infinity
        the engine's ideal-gas entropy of water (S_ig at four temperatures)
        and gamma-infinity of 1-butanol in water by UNIFAC and Dortmund;
    props/molecular/cosmoSAC03_ethanol_water_predictive
        the predictive COSMO-SAC scored against measured bubble temperatures;
    props/molecular/eval_nrtl_catalogue
        the fitted NRTL pair scored on the same measured points (a sibling
        case with its own sealed records, so a different frame; the chapter
        says so).
  Origins drawn: engine (the live numbers), page (the RRHO arithmetic of
  openMolecularRrho.ts, the differences, the molar mass), reference (the
  catalogue's records, Table XI as printed, the programs' own pages and
  recorded runs of 2026-11-22).

  The programs' table keeps every licence and example of the page it
  replaces; every fact is in openMolecularToolsLesson.ts.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Code, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { rawRecordFor } from "../../case/catalogue.js";
import { useMethodRun } from "../../case/methodRun.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  OT_CARDS, OT_CHAIN, OT_GROUPS, OT_LIMITS, OT_OPENING, OT_QUIZ, OT_STEPS, OT_WATER_RECORDED,
  type OtCard, type OtGroup,
} from "./openMolecularToolsLesson.js";
import {
  formulaMass, R_GAS, recordNumber, waterInertia, waterMass, waterRrho,
} from "./openMolecularRrho.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { setActiveMethodTool } from "./registry.js";

export { OT_QUIZ, OT_STEPS };

/** The case that prints S_ig of water at four temperatures and gamma-infinity of the butanols. */
export const OT_WITNESS = "props/compare/unifacDortmund02_butanol_water_gamma_infinity";
export const OT_WITNESS_COSMO = "props/molecular/cosmoSAC03_ethanol_water_predictive";
export const OT_WITNESS_NRTL = "props/molecular/eval_nrtl_catalogue";

/** Temperatures of the witness (K), the suffix of its operations, and the same in degrees C. */
const TEMPS: readonly { T: number; tag: string }[] = [
  { T: 298.15, tag: "25C" }, { T: 323.15, tag: "50C" }, { T: 348.15, tag: "75C" }, { T: 373.15, tag: "100C" },
];

/** Table XI of Gmehling, Li and Schiller (1993): gamma-infinity of 1-butanol in water at 25, 50, 75 and
 *  100 C, as printed (three significant figures).  The values are the `anchor` rows of the witness case. */
const TABLE_XI_NBUTANOL = {
  dortmund: [41.9, 43.0, 42.2, 40.0],
  original: [54.1, 47.9, 43.1, 39.4],
} as const;

const BORDER = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

const fx = (x: number | null | undefined, dp: number): string =>
  x === null || x === undefined || !Number.isFinite(x) ? "…" : x.toFixed(dp);
const sgn = (x: number, dp: number): string => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(dp)}`;

type Diag = { [k: string]: number };

function Scroll({ children }: { children: React.ReactNode }): JSX.Element {
  return <Box style={{ overflowX: "auto" }}>{children}</Box>;
}

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const PENDING = "The example is evaluated when the engine run has finished.";

/** The groups a record lists under one grouping scheme, in order, read from the record's text. */
export function groupsOf(text: string | null, scheme: string): string[] {
  if (!text) return [];
  const m = new RegExp(`^\\s*${scheme}\\s*\\(([^\\n]*)\\)\\s*;`, "m").exec(text);
  if (!m) return [];
  return [...m[1]!.matchAll(/group\s+(\w+)\s*;/g)].map((g) => g[1]!);
}

function Chain(): JSX.Element {
  return (
    <Box data-ot-chain="">
      <Group gap={6} align="stretch" wrap="wrap">
        {OT_CHAIN.map((c, i) => (
          <Group key={c.id} gap={6} wrap="nowrap" align="stretch">
            <Box px="sm" py={6} data-ot-chain-box={c.id} style={{ ...CARD, minWidth: 130 }}>
              <Text size="xs" fw={600}>{c.tool}</Text>
              <Text size="xs" c="dimmed">{c.hands}</Text>
            </Box>
            {i < OT_CHAIN.length - 1 && <Text size="lg" c="dimmed" style={{ alignSelf: "center" }}>→</Text>}
          </Group>
        ))}
      </Group>
    </Box>
  );
}

function CodeBlock({ card }: { card: OtCard }): JSX.Element {
  const c = card.code;
  return (
    <Box data-ot-code={card.id}>
      <Group gap={6}>
        <Text size="xs" fw={600}>Installation</Text>
        <Code>{c.install}</Code>
        <Badge size="xs" variant="light" color={c.status === "ran" ? "teal" : "orange"}>
          {c.status === "ran" ? "ran 2026-11-22" : "not run"}
        </Badge>
      </Group>
      {c.lines.length > 0 && (
        <Box component="pre" mt={4} px="sm" py={6} data-pan-x=""
          style={{ overflowX: "auto", fontSize: 12, margin: 0, border: `1px solid ${BORDER}`, borderRadius: 4 }}>
          {c.lines.join("\n")}
        </Box>
      )}
      <Text size="xs" c="dimmed" mt={4}>{c.evidence}</Text>
    </Box>
  );
}

function ProgramCard({ card }: { card: OtCard }): JSX.Element {
  return (
    <Box px="sm" py={10} data-ot-card={card.id} style={{ border: `1px solid ${BORDER}`, borderRadius: 4 }}>
      <Group gap={6}>
        <Text size="sm" fw={700}>{card.name}</Text>
        <Badge size="sm" variant="light">{card.licence}</Badge>
      </Group>
      <Text size="xs" mt={4}><b>Computes:</b> {card.computes}</Text>
      <Text size="xs" mt={2}><b>Licence, as read:</b> {card.licenceHow}.</Text>
      <Text size="xs" mt={2}>
        <b>Official page:</b>{" "}
        <Anchor href={card.url} target="_blank" rel="noopener noreferrer" size="xs"
          style={{ overflowWrap: "anywhere" }}>{card.url}</Anchor>
      </Text>
      <Text size="xs" mt={2}><b>Route without installation:</b> {card.browserRoute}</Text>
      <Box mt={6}><CodeBlock card={card} /></Box>
      <Text size="xs" mt={6}><b>Meeting point with Choupo:</b> {card.meets}</Text>
      <Box mt={6} px="sm" py={4} style={{ borderLeft: `3px solid ${BORDER}` }} data-ot-thesis={card.id}>
        <Text size="xs"><b>Possible study:</b> {card.thesis}</Text>
      </Box>
    </Box>
  );
}

function Programs(): JSX.Element {
  const [group, setGroup] = useState<OtGroup | "all">("all");
  const shown = useMemo(() => OT_CARDS.filter((c) => group === "all" || c.group === group), [group]);
  return (
    <Box data-ot-programs="">
      <Title order={5}>Programs, by quantity delivered</Title>
      <OriginMark of="reference"
        note="each licence and description as the project's own file or site states it, on 2026-11-22; each example marked ran or not run" />
      <Box data-pan-x="" style={{ overflowX: "auto" }} mt={6}>
        <SegmentedControl size="xs" value={group} onChange={(v) => setGroup(v as OtGroup | "all")}
          data={[{ value: "all", label: "all" }, ...OT_GROUPS.map((x) => ({ value: x.id, label: x.id }))]} />
      </Box>
      {OT_GROUPS.map((x) => (
        <Box key={x.id} data-ot-group={x.id} px="sm" py={6} mt={6} style={{ ...CARD, display: group === "all" || group === x.id ? "block" : "none" }}>
          <Text size="sm" fw={600}>{x.question}</Text>
          <Text size="xs" c="dimmed">{x.answer}</Text>
          <Text size="xs" mt={2}>Programs: {OT_CARDS.filter((c) => c.group === x.id).map((c) => c.name).join(", ")}</Text>
        </Box>
      ))}
      <Stack gap="sm" mt="sm">
        {shown.map((c) => <ProgramCard key={c.id} card={c} />)}
      </Stack>
    </Box>
  );
}

export function OpenMolecularToolsTool(): JSX.Element {
  const [pickT, setPickT] = useState<string>("298.15");
  const run = useMethodRun(OT_WITNESS, [], "open-molecular-tools", "choupoProps");
  const runCosmo = useMethodRun(OT_WITNESS_COSMO, [], "open-molecular-tools", "choupoProps");
  const runNrtl = useMethodRun(OT_WITNESS_NRTL, [], "open-molecular-tools", "choupoProps");

  const ops = run.result?.operationResults;
  const diagOf = (name: string): Diag | undefined => ops?.find((o) => o.name === name)?.diagnostics as Diag | undefined;
  const cosmo = runCosmo.result?.operationResults?.find((o) => o.name === "cosmo_score")?.diagnostics as Diag | undefined;
  const nrtl = runNrtl.result?.operationResults?.find((o) => o.name === "catalogue_as_assembled")?.diagnostics as Diag | undefined;

  const busy = run.busy || runCosmo.busy || runNrtl.busy;
  const err = run.err ?? runCosmo.err ?? runNrtl.err;
  const exRun: EngineRun = { mode: "live", case: OT_WITNESS, busy, runKey: `${!!ops}:${!!cosmo}:${!!nrtl}` };

  const waterRec = useMemo(() => rawRecordFor("water"), []);
  const ethanolRec = useMemo(() => rawRecordFor("ethanol"), []);
  const s298 = recordNumber(waterRec, "s_298");
  const mwEthanol = recordNumber(ethanolRec, "MW");

  const T = Number(pickT);
  const tag = TEMPS.find((x) => x.T === T)!.tag;
  const dW = diagOf(`dortmund_${tag}`);
  const rr = waterRrho(T, 101325);
  const engineS = dW?.S_ig;
  const P_STD = 1e5;

  // ---- the figure: ideal-gas entropy of water, engine against structure -------------------------
  const figure = (
    <Stack gap="xs" data-card="entropy-figure">
      <Group justify="space-between" wrap="wrap" align="center">
        <SegmentedControl size="xs" value={pickT} onChange={setPickT}
          data={TEMPS.map((x) => ({ value: String(x.T), label: `${x.T} K` }))} />
        <Text size="xs" c="dimmed">Ideal-gas entropy of water at {T} K and 101325 Pa, J/(mol K).</Text>
      </Group>
      <OriginMark of={["engine", "page", "reference"]} run={exRun}
        arithmetic="S_t, S_r and S_v by the rigid-rotor harmonic-oscillator relations of Section 1 from the geometry and the three frequencies of the PySCF example; difference = 100 (RRHO - engine)/engine"
        note="the engine's S_ig is the live run of the witness case; the two quantum programs' values are their recorded runs of 2026-11-22; the RRHO terms are this chapter's arithmetic" />
      {busy && !dW && (
        <Group gap={8}><Loader size="xs" /><Text size="sm" c="dimmed">The engine evaluates the ideal-gas entropy of water.</Text></Group>
      )}
      {err && !dW && (
        <Alert color="yellow">
          The engine run did not complete ({err}).  The case is tutorials/{OT_WITNESS}; runCase prints the same entropies.
        </Alert>
      )}
      <Scroll>
        <Table withTableBorder={false} verticalSpacing={4} data-entropy-table="">
          <Table.Thead>
            <Table.Tr><Table.Th>quantity</Table.Th><Table.Th ta="right">S, J/(mol K)</Table.Th><Table.Th>source</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            <Table.Tr data-row="engine"><Table.Td>engine, S<sub>ig</sub></Table.Td>
              <Table.Td ta="right" ff="monospace">{fx(engineS, 4)}</Table.Td>
              <Table.Td>catalogue record of water: s_298 and the heat-capacity polynomial</Table.Td></Table.Tr>
            <Table.Tr data-row="trans"><Table.Td>translation, S<sub>t</sub></Table.Td>
              <Table.Td ta="right" ff="monospace">{fx(rr.trans, 3)}</Table.Td><Table.Td>Sackur-Tetrode, 101325 Pa</Table.Td></Table.Tr>
            <Table.Tr data-row="rot"><Table.Td>rotation, S<sub>r</sub></Table.Td>
              <Table.Td ta="right" ff="monospace">{fx(rr.rot, 3)}</Table.Td><Table.Td>asymmetric top, σ = 2</Table.Td></Table.Tr>
            <Table.Tr data-row="vib"><Table.Td>vibration, S<sub>v</sub></Table.Td>
              <Table.Td ta="right" ff="monospace">{fx(rr.vib, 3)}</Table.Td><Table.Td>harmonic, 1790, 3972, 4062 1/cm</Table.Td></Table.Tr>
            <Table.Tr data-row="rrho"><Table.Td>RRHO total</Table.Td>
              <Table.Td ta="right" ff="monospace">{fx(rr.total, 3)}</Table.Td>
              <Table.Td>{engineS !== undefined ? `${sgn(100 * (rr.total - engineS) / engineS, 2)} % against the engine` : "…"}</Table.Td></Table.Tr>
            {T === 298.15 && OT_WATER_RECORDED.map((r) => (
              <Table.Tr key={r.id} data-row={r.id}><Table.Td>{r.label}</Table.Td>
                <Table.Td ta="right" ff="monospace">{fx(r.S, 2)}</Table.Td><Table.Td>recorded run, 2026-11-22</Table.Td></Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Scroll>
    </Stack>
  );

  // ---- Example 1: the entropy of water from structure -------------------------------------------
  const [ia, ib, ic] = waterInertia();
  const sStd = s298 !== null ? s298 - R_GAS * Math.log(101325 / P_STD) : null;
  const rr298 = waterRrho(298.15, 101325);
  const eng298 = diagOf("dortmund_25C")?.S_ig;
  const example1 = (
    <Example n={1} title="Entropy of water from its structure">
      <OriginMark of={["engine", "page", "reference"]} run={exRun}
        arithmetic="m = 18.015 u; I from the three atoms' coordinates about the centre of mass; S_t, S_r, S_v from Section 1; S(101325 Pa) = S(1 bar) - R ln(1.01325)"
        note="the geometry and frequencies are those of the PySCF example; the record's s_298 is the catalogue's; the engine's value is the live run" />
      <Text size="sm" data-example-entropy="">
        The molecule has mass {fx(waterMass(), 3)} u and principal moments of inertia
        {" "}{(ia * 1e47).toFixed(2)}, {(ib * 1e47).toFixed(2)} and {(ic * 1e47).toFixed(2)} × 10<sup>−47</sup> kg m<sup>2</sup>
        {" "}(from the geometry the PySCF row prints).  At 298.15 K and 101325 Pa the terms are S<sub>t</sub> = {fx(rr298.trans, 2)},
        S<sub>r</sub> = {fx(rr298.rot, 2)} and S<sub>v</sub> = {fx(rr298.vib, 3)} J/(mol K), a total of {fx(rr298.total, 2)}, the value
        PySCF prints for the same structure and frequencies.  The record of water in the catalogue carries
        s<sub>298</sub> = {fx(s298, 3)} J/(mol K) at 1 bar, a literature value from calorimetry and spectroscopy; at 101325 Pa it
        becomes {fx(sStd, 3)} J/(mol K), and the engine prints {fx(eng298, 4)}.  The structure-based total lies{" "}
        {rr298.total < (eng298 ?? Infinity) ? "below" : "above"} the engine's by {fx(eng298 !== undefined ? Math.abs(rr298.total - eng298) : null, 2)} J/(mol K)
        ({fx(eng298 !== undefined ? 100 * Math.abs(rr298.total - eng298) / eng298 : null, 2)} %): the geometry was not optimised and the
        frequencies are harmonic and from a small basis, and the record's own uncertainty is 0.010 J/(mol K).  The deviation
        grows slowly with temperature in the figure, as an unmodelled anharmonic contribution would.
      </Text>
    </Example>
  );

  // ---- Example 2: COSMO-SAC predicted against measured bubble temperatures ----------------------
  const example2 = (
    <Example n={2} title="Predicted and fitted activity coefficients on measured bubble temperatures">
      <OriginMark of={["engine", "reference"]}
        run={{ mode: "live", case: OT_WITNESS_COSMO, busy: runCosmo.busy || runNrtl.busy, runKey: `${!!cosmo}:${!!nrtl}` }}
        note="both scores are live runs (mode evaluate: nothing is fitted); the eleven measured bubble temperatures at 1 atm are a subset of the DECHEMA ethanol-water isobar, as the case cites it" />
      {cosmo && nrtl ? (
        <Text size="sm" data-example-cosmo="">
          COSMO-SAC (the LVPP-HFTZVP-2018 variant, no binary parameter, nothing adjusted to this system) predicts the
          bubble temperature of ethanol and water at 1 atm with an absolute average deviation of {fx(cosmo.aad, 2)} K, a root-mean-square
          deviation of {fx(cosmo.rms, 2)} K and a largest deviation of {fx(cosmo.max_abs_resid, 2)} K over {cosmo.n_data} measured points.
          The ethanol-water NRTL pair of the catalogue, regressed to measurements of this very pair, scores {fx(nrtl.aad, 2)} K and
          {" "}{fx(nrtl.max_abs_resid, 2)} K on its own points.  The two scores are not from one frame (the case that scores the pair seals
          its own pure-component records), but they are of one order: a model that sees only the pure molecules and
          a handful of universal constants reaches the accuracy of a model fitted to the pair.  A prediction of the average
          temperature does not establish that the shape of the curve is right; that comparison is the subject of the
          cosmo-sac chapter of the same shelf.
        </Text>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 3: gamma-infinity of 1-butanol in water, engine against Table XI -----------------
  const g3 = TEMPS.map((x) => ({
    ...x,
    dort: diagOf(`dortmund_${x.tag}`)?.gamma_nButanol,
    orig: diagOf(`unifac_${x.tag}`)?.gamma_nButanol,
  }));
  const ethGroups = (scheme: string): string => {
    const g = groupsOf(ethanolRec, scheme);
    return g.length ? g.join(", ") : "…";
  };
  const example3 = (
    <Example n={3} title="Infinite-dilution activity coefficient of 1-butanol in water">
      <OriginMark of={["engine", "reference", "page"]}
        run={{ mode: "live", case: OT_WITNESS, busy: run.busy, runKey: `${!!ops}` }}
        arithmetic="deviation = 100 (engine - printed)/printed"
        note="gamma-infinity is evaluated as gamma at x = 2.5e-9; the printed values are Table XI of Gmehling, Li and Schiller (1993), at their printed precision; the deviation is the page's arithmetic" />
      {ops ? (
        <>
          <Scroll>
            <Table verticalSpacing={4} withTableBorder={false} data-example-unifac="">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>t, °C</Table.Th>
                  <Table.Th ta="right">Dortmund, engine</Table.Th><Table.Th ta="right">Dortmund, printed</Table.Th>
                  <Table.Th ta="right">original, engine</Table.Th><Table.Th ta="right">original, printed</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {g3.map((r, i) => (
                  <Table.Tr key={r.tag}>
                    <Table.Td>{r.T - 273.15}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{fx(r.dort, 2)}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{TABLE_XI_NBUTANOL.dortmund[i]!.toFixed(1)}
                      {r.dort !== undefined ? ` (${sgn(100 * (r.dort - TABLE_XI_NBUTANOL.dortmund[i]!) / TABLE_XI_NBUTANOL.dortmund[i]!, 2)} %)` : ""}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{fx(r.orig, 2)}</Table.Td>
                    <Table.Td ta="right" ff="monospace">{TABLE_XI_NBUTANOL.original[i]!.toFixed(1)}
                      {r.orig !== undefined ? ` (${sgn(100 * (r.orig - TABLE_XI_NBUTANOL.original[i]!) / TABLE_XI_NBUTANOL.original[i]!, 2)} %)` : ""}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Scroll>
          <Text size="sm">
            The engine reproduces the printed values within the rounding of the table (three significant figures), for both
            models.  The original model exceeds the Dortmund model by {fx(100 * (g3[0]!.orig! / g3[0]!.dort! - 1), 0)} % at 25 °C
            and {g3[3]!.orig! < g3[3]!.dort! ? "falls below it by" : "exceeds it by"} {fx(100 * Math.abs(g3[3]!.orig! / g3[3]!.dort! - 1), 1)} % at 100 °C: the temperature dependence of the Dortmund
            interaction parameters and its r<sup>3/4</sup> combinatorial part separate the two at low temperature.
            The groups the catalogue assigns to ethanol are {ethGroups("unifac")} (original) and {ethGroups("unifacDortmund")}
            {" "}(Dortmund); the open library ugropy, run on the SMILES string CCO, returned the same two lists on 2026-11-22.
          </Text>
        </>
      ) : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 4: the molar mass of ethanol from its formula -------------------------------------
  const mEth = formulaMass({ C: 2, H: 6, O: 1 });
  const example4 = (
    <Example n={4} title="Molar mass of ethanol from its formula">
      <OriginMark of={["page", "reference"]}
        arithmetic="M = 2 M_C + 6 M_H + M_O with the standard atomic masses 12.011, 1.008 and 15.999 g/mol"
        note="the record's MW is the catalogue's; the RDKit value is its recorded run of 2026-11-22; no engine run computes this identity" />
      <Text size="sm" data-example-mass="">
        With 2 C, 6 H and 1 O, M = 2 × 12.011 + 6 × 1.008 + 15.999 = {fx(mEth, 3)} g/mol.  The record of ethanol carries
        MW = {fx(mwEthanol, 3)} g/mol, and RDKit returned 46.069 g/mol for the structure written CCO (formula C2H6O).  The three
        agree to the printed digits, which is what a structure-identity check of a record asks.
      </Text>
    </Example>
  );

  // ---- the chapter ----------------------------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const sec = (n: number): { id: string; title: string } => ({
    id: `s${n}`, title: OT_STEPS.find((s) => s.n === n)!.title,
  });
  const blocks: LessonBlock[] = [
    { ...sec(1), pieces: [bench(figure), { kind: "step", n: 1 }, bench(<Chain />), bench(example1)] },
    { ...sec(2), pieces: [{ kind: "step", n: 2 }, bench(example2)] },
    { ...sec(3), pieces: [{ kind: "step", n: 3 }, bench(example3)] },
    { ...sec(4), pieces: [{ kind: "step", n: 4 }] },
    { ...sec(5), pieces: [{ kind: "step", n: 5 }, bench(example4)] },
    {
      ...sec(6),
      pieces: [
        { kind: "step", n: 6 },
        bench(<Programs />),
        bench(
          <Text size="xs" c="dimmed">
            Related chapters:{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("property-data-sources")}>
              Property data sources
            </Anchor>{" "}(measured data and what its licence allows),{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("cosmo-sac-theory")}>
              COSMO-SAC, derived
            </Anchor>{" "}and{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("property-origins")}>
              Origin of property data
            </Anchor>.
          </Text>),
      ],
    },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "From molecular structure to properties: the open computational tools",
    question: OT_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Water at 298.15 K and 101325 Pa: S<sub>ig</sub> = {fx(eng298, 3)} J/(mol K) in the engine, {fx(rr298.total, 3)} from the
          structure by statistical thermodynamics.
        </Text>
        <OriginMark of={["engine", "page"]} run={exRun}
          note="the engine's value is the live run of the witness case; the structure-based value is this chapter's arithmetic" />
      </Group>
    ),
    steps: OT_STEPS, quiz: OT_QUIZ, limits: OT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="open-molecular-tools" doc={doc} />;
}

export default OpenMolecularToolsTool;
