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
  DataSourcesTool -- "Sources of property data: selection, licence and
  provenance" (DEV.md 4c C322), a handbook chapter (C535 rollout) with a live
  engine where the subject meets it.

  The engine meets the subject at one point: a measured series, fitted and
  held out, with a band declared before the fit and a verdict.  The engine
  runs tutorials/props/curation/curate02_vle_heldout_ethanol_water in the
  browser (choupoProps) and the chapter sets its published held-out deviation,
  band and verdict beside the arithmetic of the band rule and beside the
  uncertainties the case's dataset states.  The sources, their licences and
  the policy classes are tables of what the sources' own pages said on the
  date each row carries; the engine computes nothing of them.

  Origins drawn: engine (the run), page (the arithmetic of the band, the
  ratio of means), reference (the sources as read, the policy, the dataset's
  provenance, the quoted record).

  Every fact of the sources is in dataSourcesLesson.ts; what is read from the
  case's own files is in dataSourcesCase.ts.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Alert, Anchor, Badge, Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import {
  DS_CASE_DIR, DS_OP, DS_WITNESS, readCase,
} from "./dataSourcesCase.js";
import {
  BAND_TMEAN_K, BAND_U_K, DS_CHOICE_WORD, DS_EXERCISE, DS_LIMITS, DS_OPENING,
  DS_QUIZ, DS_RECORD_OF_A_DATUM, DS_STEPS, EXAMPLE_DATASETS, EXAMPLE_RECORD, EXAMPLE_URLS,
  EXCLUDED, LICENCE_CLASSES, PICKER, RECORD_LINES, SOURCES, bandPct, roundUp2,
  type LicenceClass,
} from "./dataSourcesLesson.js";
import { HELD_CASE, HeldOutFigure } from "./DataSourcesFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { setActiveMethodTool } from "./registry.js";

//  The quiz and the steps are the lesson file's; the tool keeps their names
//  exported, which is where the tests that cover every quiz look for them.
export { DS_QUIZ, DS_STEPS };

const BORDER = "var(--mantine-color-default-border)";
const CARD = { border: `1px solid ${BORDER}`, borderRadius: 6 } as const;

const fx = (x: number | null | undefined, dp: number): string =>
  x === null || x === undefined || !Number.isFinite(x) ? "…" : x.toFixed(dp);
const sgn = (x: number, dp: number): string => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(dp)}`;

const PENDING = "The example is evaluated when the engine run has finished.";

const CLASS_WORD: Record<LicenceClass, string> = {
  "public-domain": "public domain",
  open: "open licence",
  aggregator: "aggregator, no grant",
  noncommercial: "NonCommercial",
  "no-grant": "no grant",
};

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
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

function Picker(): JSX.Element {
  return (
    <PanTable>
      <Table.Thead>
        <Table.Tr>
          <Table.Th>property</Table.Th>
          <Table.Th>system</Table.Th>
          <Table.Th>conditions</Table.Th>
          <Table.Th>source consulted first</Table.Th>
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {PICKER.map((r) => (
          <Table.Tr key={r.id} data-picker-row={r.id}>
            <Table.Td>{r.property}</Table.Td>
            <Table.Td>{r.system}</Table.Td>
            <Table.Td>{r.conditions}</Table.Td>
            <Table.Td>{r.lookFirst}</Table.Td>
          </Table.Tr>
        ))}
      </Table.Tbody>
    </PanTable>
  );
}

function SourceMap(): JSX.Element {
  return (
    <Box>
      <Title order={6}>The map of free sources</Title>
      <OriginMark of="reference"
        note="each licence as the source's own page states it, on the date shown" />
      <Stack gap="xs" mt={6}>
        {SOURCES.map((s) => (
          <Box key={s.id} px="sm" py={8} data-source={s.id} style={CARD}>
            <Group gap={6}>
              <Text size="sm" fw={600}>{s.name}</Text>
              <Badge size="sm" variant="light">{CLASS_WORD[s.cls]}</Badge>
            </Group>
            <Text size="xs" mt={4}><b>Holds:</b> {s.holds}</Text>
            <Text size="xs"><b>Access:</b> {s.access}</Text>
            <Text size="xs"><b>Citation:</b> {s.cite}</Text>
            <Text size="xs"><b>Licence:</b> {s.licence}</Text>
            <Text size="xs"><b>Treatment under Choupo's policy:</b> {s.allows}</Text>
            <Text size="xs" c="dimmed">Read {s.date}: {s.read}.</Text>
            <Anchor href={s.url} target="_blank" rel="noopener noreferrer"
              size="xs" style={{ overflowWrap: "anywhere" }}>
              source page
            </Anchor>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

function Excluded(): JSX.Element {
  return (
    <Box>
      <Title order={6}>Classes excluded from a public project</Title>
      <PanTable>
        <Table.Tbody>
          {EXCLUDED.map((e) => (
            <Table.Tr key={e.id} data-excluded={e.id}>
              <Table.Td style={{ verticalAlign: "top" }}><b>{e.what}</b></Table.Td>
              <Table.Td>
                <Text size="xs">{e.example}</Text>
                <Text size="xs" c="dimmed">{e.why}</Text>
                {e.url && (
                  <Text size="xs" c="dimmed">
                    Read {e.date}: {e.read}.{" "}
                    <Anchor href={e.url} target="_blank" rel="noopener noreferrer"
                      size="xs">source page</Anchor>
                  </Text>
                )}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

function LicenceTable(): JSX.Element {
  return (
    <Box>
      <OriginMark of="reference"
        note="the project's own policy, quoted from the file and line each rule names" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>class</Table.Th>
            <Table.Th>read</Table.Th>
            <Table.Th>cite</Table.Th>
            <Table.Th>copy a value into a public record</Table.Th>
            <Table.Th>redistribute the table</Table.Th>
            <Table.Th>rule written in</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {LICENCE_CLASSES.map((c) => (
            <Table.Tr key={c.cls} data-licence-class={c.cls}>
              <Table.Td>
                <b>{c.name}</b>
                <Text size="xs" c="dimmed">Examples: {c.examples}</Text>
              </Table.Td>
              <Table.Td>{c.read}</Table.Td>
              <Table.Td>{c.cite}</Table.Td>
              <Table.Td>{c.copyValues}</Table.Td>
              <Table.Td>{c.redistribute}</Table.Td>
              <Table.Td><Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{c.rule.file}</Text></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

function RecordQuote(): JSX.Element {
  return (
    <Box data-record-quote="">
      <OriginMark of="reference"
        note={`quoted from ${EXAMPLE_RECORD}; the number is the line of the file`} />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>line</Table.Th>
            <Table.Th>the file states</Table.Th>
            <Table.Th>meaning</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {RECORD_LINES.map((r) => (
            <Table.Tr key={r.line} data-record-line={r.line}>
              <Table.Td>{r.line}</Table.Td>
              <Table.Td>
                <Text size="xs" ff="monospace" style={{ overflowWrap: "anywhere" }}>{r.text}</Text>
              </Table.Td>
              <Table.Td>{r.means}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        The case that regenerates the points ({EXAMPLE_DATASETS}
        {EXAMPLE_URLS.map((u, i) => `${i === 0 ? ", lines " : " and "}${u.line}`).join("")}) declares where each
        article file is served:{" "}
        {EXAMPLE_URLS.map((u, i) => (
          <span key={u.url}>
            {i > 0 && " and "}
            <Anchor href={u.url} target="_blank" rel="noopener noreferrer" size="xs">{u.url}</Anchor>
          </span>
        ))}.
      </Text>
    </Box>
  );
}

/** The number a quoted record line carries (`aad_K       0.218818;`). */
function recordNumber(key: string): number {
  const line = RECORD_LINES.find((r) => r.text.startsWith(key));
  const m = line ? /([0-9.]+);/.exec(line.text) : null;
  return m ? Number(m[1]) : NaN;
}

type Diag = { [k: string]: number };
type Cur = { [k: string]: string | number | undefined };

export function DataSourcesTool(): JSX.Element {
  const run = useMethodRun(DS_WITNESS, [], "property-data-sources", "choupoProps");
  const reading = useMemo(() => readCase(), []);
  const op = run.result?.operationResults?.find((o) => o.name === DS_OP);
  const diag = op?.diagnostics as Diag | undefined;
  const cur = op?.curation as Cur | undefined;
  const aadPct = diag?.["aad_heldout_pct"];
  const aadK = diag?.["aad_heldout_K"];
  const bandEngine = cur?.["acceptanceMaxAADPct"] !== undefined ? Number(cur["acceptanceMaxAADPct"]) : undefined;
  const verdict = cur?.["verdict"];
  const exRun: EngineRun = { mode: "live", case: DS_WITNESS, busy: run.busy, runKey: `${!!diag}` };
  const live = diag !== undefined && cur !== undefined && aadPct !== undefined && aadK !== undefined;

  // ---- the figure: one measured series, fitted, held out, judged ---------------
  const figure = (
    <Stack gap="xs" data-card="heldout-figure">
      <Text size="sm" fw={600}>
        Ethanol and water at 101.3 kPa: fourteen measured bubble points, ten fitted, four held out
      </Text>
      <OriginMark of={["engine", "reference"]} run={exRun}
        note={`the deviations, the band and the verdict are the engine's run of tutorials/${DS_WITNESS}; the temperatures and their stated uncertainties are the case's dataset`} />
      {run.busy && !live && (
        <Group gap={8}><Loader size="xs" /><Text size="sm" c="dimmed">The engine fits the pair and judges it on the held-out points.</Text></Group>
      )}
      {run.err && !live && (
        <Alert color="yellow">
          The engine run did not complete ({run.err}).  The case is tutorials/{DS_WITNESS}; runCase prints the
          same fit and verdict.
        </Alert>
      )}
      {live && (
        <Box style={{ overflowX: "auto" }}>
          <Table withTableBorder={false} verticalSpacing={4} data-heldout-table="">
            <Table.Tbody>
              <Table.Tr><Table.Td>points fitted</Table.Td><Table.Td ta="right" ff="monospace">{fx(diag!["n_data"], 0)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>points held out</Table.Td><Table.Td ta="right" ff="monospace">{fx(diag!["n_heldout"], 0)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>held-out deviation, AAD</Table.Td><Table.Td ta="right" ff="monospace">{fx(aadPct, 4)} % ({fx(aadK, 4)} K)</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>band declared before the fit</Table.Td><Table.Td ta="right" ff="monospace">{fx(bandEngine, 3)} %</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>verdict</Table.Td><Table.Td ta="right"><Badge variant="outline" color={verdict === "validated" ? "teal" : "gray"}>{String(verdict ?? "…")}</Badge></Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
      )}
      {reading && (
        <Box style={{ overflowX: "auto" }}>
          <Table withTableBorder={false} verticalSpacing={4} data-held-points="">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>held-out row</Table.Th>
                <Table.Th ta="right">x of ethanol</Table.Th>
                <Table.Th ta="right">T measured, K</Table.Th>
                <Table.Th ta="right">stated U (95 %), K</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {reading.held.map((r) => (
                <Table.Tr key={r.row}>
                  <Table.Td>{r.row}</Table.Td>
                  <Table.Td ta="right" ff="monospace">{fx(r.x1, 4)}</Table.Td>
                  <Table.Td ta="right" ff="monospace">{fx(r.T, 2)}</Table.Td>
                  <Table.Td ta="right" ff="monospace">{fx(r.U, 2)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      )}
      <Text size="xs" c="dimmed">
        The engine's result is a table of numbers; the T-x-y diagram of the same series is drawn by the views of
        the case ({DS_CASE_DIR}).
      </Text>
    </Stack>
  );

  // ---- Example 1: the treatment of six data -------------------------------------
  const example1 = (
    <Example n={1} title="Treatment of six data of a design project by licence class">
      <OriginMark of="reference"
        note="the treatments follow from the licences read on the dates shown; the six data are constructed on the real sources" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>datum</Table.Th>
            <Table.Th>treatment</Table.Th>
            <Table.Th>reason</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {DS_EXERCISE.map((e) => (
            <Table.Tr key={e.id} data-exercise-case={e.id}>
              <Table.Td>{e.datum}</Table.Td>
              <Table.Td><b>{DS_CHOICE_WORD[e.answer]}</b></Table.Td>
              <Table.Td>{e.why}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Example>
  );

  // ---- Example 2: the provenance of one measured series --------------------------
  const example2 = (
    <Example n={2} title="Declaration of one measured series">
      <OriginMark of="reference"
        note={`read from the provenance block and the uncertainty block of the dataset file of tutorials/${DS_WITNESS}`} />
      {reading ? (
        <>
          <Box style={{ overflowX: "auto" }} data-example-provenance="">
            <Table verticalSpacing={4} withTableBorder={false}>
              <Table.Tbody>
                <Table.Tr><Table.Td>source</Table.Td><Table.Td>{reading.provenance.source}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>review status</Table.Td><Table.Td>{reading.provenance.reviewStatus}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>citation</Table.Td><Table.Td>{reading.provenance.citation}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>archive</Table.Td><Table.Td>{reading.provenance.archive}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>DOI</Table.Td><Table.Td ff="monospace">{reading.provenance.doi}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>fingerprint of the article file</Table.Td><Table.Td ff="monospace" style={{ overflowWrap: "anywhere" }}>{reading.provenance.sha256}</Table.Td></Table.Tr>
                <Table.Tr><Table.Td>stated uncertainty</Table.Td><Table.Td>expanded, {reading.level} % level, from {fx(Math.min(...reading.rows.map((r) => r.U)), 2)} to {fx(Math.max(...reading.rows.map((r) => r.U)), 2)} K per point</Table.Td></Table.Tr>
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm">
            The series is declared {reading.provenance.source}, with the paper by DOI, the fingerprint of the
            file the points were read from and an uncertainty per point.
            {/NotChecked/.test(reading.provenance.reviewStatus)
              ? " The review status records that the transcription was not checked against the article."
              : ""}
            {" "}The uncertainty is the article's, and the band of Example 3 is built from it.
          </Text>
        </>
      ) : <Text size="sm" c="dimmed">The case's dataset is read when it is available.</Text>}
    </Example>
  );

  // ---- Example 3: the band of the series ----------------------------------------
  const example3 = (
    <Example n={3} title="Acceptance band of the ethanol and water series">
      <OriginMark of={["engine", "page", "reference"]} run={exRun}
        arithmetic="Δmax = U_max + δ_1 + δ_2; b_raw = 100 Δmax / mean T; b = b_raw rounded up to two significant figures"
        note="the stated uncertainties, temperatures and endpoint errors are the case's files; the arithmetic is the page's; the declared band is the engine's" />
      {reading ? (() => {
        const dmax = reading.maxU + reading.endpoints.water + reading.endpoints.ethanol;
        const raw = bandPct(reading.maxU, reading.meanT, reading.endpoints.water + reading.endpoints.ethanol);
        const up = roundUp2(raw);
        const sameRounded = roundUp2(reading.statedRaw) === up;
        return (
          <Text size="sm" data-example-band="">
            The held-out rows are {reading.held.map((r) => r.row).join(", ")}, with a mean temperature of
            {" "}{fx(reading.meanT, 2)} K and a largest stated uncertainty of {fx(reading.maxU, 2)} K.  The case
            gives the errors of the catalogue's vapour-pressure models at the pure endpoints as
            {" "}{fx(reading.endpoints.water, 3)} K for water and {fx(reading.endpoints.ethanol, 3)} K for ethanol.
            Then Δ<sub>max</sub> = {fx(reading.maxU, 2)} + {fx(reading.endpoints.water, 3)} + {fx(reading.endpoints.ethanol, 3)} = {fx(dmax, 3)} K,
            b<sub>raw</sub> = 100 × {fx(dmax, 3)} / {fx(reading.meanT, 2)} = {fx(raw, 4)} %, and b = {fx(up, 3)} % after rounding up.{" "}
            {live && bandEngine !== undefined
              ? <>The band the engine reads from the case is {fx(bandEngine, 3)} %, which {Math.abs(bandEngine - up) < 5e-7 ? "equals" : "differs from"} the result above.</>
              : PENDING}
            {" "}The origin sentence of the case prints the raw band as {fx(reading.statedRaw, 4)} %; the sum above
            gives {fx(raw, 4)} %, and the two {sameRounded ? "round up to the same band" : "round up to different bands"}.
          </Text>
        );
      })() : <Text size="sm" c="dimmed">The case's files are read when they are available.</Text>}
    </Example>
  );

  // ---- Example 4: per cent and kelvin; the mean of the ratios --------------------
  const example4 = (
    <Example n={4} title="The held-out deviation in kelvin and in per cent">
      <OriginMark of={["engine", "page"]} run={exRun}
        arithmetic="AAD_K as a percentage of the mean temperature: 100 AAD_K / mean T, against the engine's mean of the ratios"
        note="both deviations are the engine's; the ratio of the means is the page's arithmetic" />
      {live && reading ? (() => {
        const ratioOfMeans = 100 * aadK! / reading.meanT;
        const spread = (Math.max(...reading.held.map((r) => r.T)) - Math.min(...reading.held.map((r) => r.T))) / reading.meanT * 100;
        return (
          <Text size="sm" data-example-ratio="">
            The engine publishes the held-out deviation as {fx(aadK, 4)} K and as {fx(aadPct, 5)} % of the
            measured temperature, the mean of the four ratios |ΔT|/T.  The mean deviation in kelvin over the mean
            held-out temperature of {fx(reading.meanT, 2)} K gives 100 × {fx(aadK, 4)} / {fx(reading.meanT, 2)} = {fx(ratioOfMeans, 5)} %.
            The two differ by {sgn(100 * (aadPct! - ratioOfMeans) / ratioOfMeans, 2)} % of the second: the mean of
            ratios and the ratio of means coincide when the held-out temperatures are equal, and the held-out
            temperatures here span {fx(spread, 1)} % of their mean.  The band rule divides a mean allowance by
            a mean temperature, and the engine's deviation averages the ratios point by point.  The band is{" "}
            {bandEngine !== undefined ? fx(bandEngine / aadPct!, 2) : "…"} times the deviation, so
            the verdict is the same by either form.
          </Text>
        );
      })() : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- Example 5: the model beside the measurement --------------------------------
  const example5 = (
    <Example n={5} title="The held-out deviation against the stated uncertainty">
      <OriginMark of={["engine", "page", "reference"]} run={exRun}
        arithmetic="AAD_K / mean U; band in kelvin = band × mean T / 100"
        note="the deviation and the band are the engine's; the stated uncertainties are the case's dataset (Lai, Lin and Tu 2014); the ratios are the page's arithmetic" />
      {live && reading && bandEngine !== undefined ? (() => {
        const bandK = bandEngine / 100 * reading.meanT;
        const rel = aadK! / reading.meanU;
        return (
          <Text size="sm" data-example-uncertainty="">
            The four held-out temperatures carry stated expanded uncertainties of {fx(Math.min(...reading.held.map((r) => r.U)), 2)} to
            {" "}{fx(reading.maxU, 2)} K, {fx(reading.meanU, 4)} K on average.  The pair, fitted to ten other points of
            the same series, deviates from the four by {fx(aadK, 4)} K on average, {fx(rel, 2)} times their mean uncertainty:
            the deviation is {rel <= 1 ? "not larger than" : "larger than"} the uncertainty with which the
            measurement is known.  The band, {fx(bandEngine, 3)} % of {fx(reading.meanT, 2)} K, is {fx(bandK, 3)} K;
            the deviation is {fx(100 * aadK! / bandK, 0)} % of it, and the verdict is {String(verdict)}.
            A mean deviation not larger than the mean uncertainty of the held-out measurements cannot be told,
            as a mean, from the scatter of the measurements themselves; the figure below shows the four points
            one by one, each against its own uncertainty.
          </Text>
        );
      })() : <Text size="sm" c="dimmed">{PENDING}</Text>}
    </Example>
  );

  // ---- the drawn figure: the four points behind the mean -----------------------------
  const heldOut = reading && (
    <HeldOutFigure reading={reading} mark={<OriginMark of={["engine", "page", "reference"]}
      run={{ mode: "recorded", case: HELD_CASE, commit: "stored results" }}
      arithmetic="mean of the four distances; allowance = U_max + δ_1 + δ_2"
      note="the differences are the engine's run of the case; the uncertainties and the endpoint errors are the case's files" />} />
  );

  // ---- Example 6: the band of the catalogue's pair -----------------------------------
  const rawDmc = bandPct(BAND_U_K, BAND_TMEAN_K);
  const nHeld = recordNumber("points");
  const aadKDmc = recordNumber("aad_K");
  const aadPctDmc = recordNumber("aad_pct");
  const example6 = (
    <Example n={6} title="Acceptance band of the methanol and dimethyl carbonate record">
      <OriginMark of={["page", "reference"]}
        arithmetic="b_raw = 100 U / mean T (endpoint terms zero); b = b_raw rounded up to two significant figures"
        note="the uncertainty, the mean temperature and the deviations are quoted from the record; the arithmetic is the page's" />
      <Text size="sm" data-band="">
        The record states U<sub>95</sub> = {BAND_U_K} K for the held-out study, a mean bubble temperature of {BAND_TMEAN_K} K
        and endpoint terms of zero, because the held-out study reports no pure-component bubble point.  Then
        b<sub>raw</sub> = 100 × {BAND_U_K} / {BAND_TMEAN_K} = {rawDmc.toFixed(4)} %, and b = <b>{roundUp2(rawDmc).toFixed(3)} %</b> after
        rounding up, which is the band of line 119.  The {fx(nHeld, 0)} held-out points deviate by {fx(aadKDmc, 4)} K
        on average, {fx(aadPctDmc, 5)} % of the measured temperature, {fx(100 * aadPctDmc / roundUp2(rawDmc), 0)} % of the
        band; the average deviation is {aadKDmc < BAND_U_K ? "smaller than" : "larger than"} the stated uncertainty of {BAND_U_K} K, and the verdict is validated.
      </Text>
    </Example>
  );

  // ---- the chapter ------------------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const step = (n: number): Piece => ({ kind: "step", n });
  const title = (n: number): string => DS_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "series", title: "A measured series, fitted and held out", pieces: [bench(figure)] },
    { id: "selection", title: title(1), pieces: [step(1), bench(<Picker />)] },
    { id: "sources", title: title(2), pieces: [step(2), bench(<SourceMap />), bench(<Excluded />)] },
    { id: "licence-classes", title: title(3), pieces: [step(3), bench(<LicenceTable />), bench(example1)] },
    { id: "origin-words", title: title(4), pieces: [step(4), bench(example2)] },
    { id: "uncertainty", title: title(5), pieces: [step(5), bench(example3), bench(example4), bench(example5), ...(heldOut ? [bench(heldOut)] : [])] },
    {
      id: "citation", title: title(6),
      pieces: [
        step(6),
        bench(
          <Box data-record-of-a-datum="">
            <Text size="sm" fw={600}>The record of a datum</Text>
            <Box component="ol" mt={4} pl={20}>
              {DS_RECORD_OF_A_DATUM.map((w, i) => <li key={i}><Text size="sm">{w}</Text></li>)}
            </Box>
          </Box>),
      ],
    },
    {
      id: "fitted-record", title: title(7),
      pieces: [
        step(7), bench(<RecordQuote />), bench(example6),
        bench(
          <Text size="xs" c="dimmed">
            Related chapters:{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("property-origins")}>
              Origin of property data
            </Anchor>{" "}(how an estimate is made),{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("property-trust")}>
              Consistency of property data
            </Anchor>{" "}(tests of a record) and{" "}
            <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("database-to-parameters")}>
              Binary parameters from measured data
            </Anchor>{" "}(the fit and the held-out verdict of a pair).
          </Text>),
      ],
    },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Sources of property data: selection, licence and provenance",
    question: DS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Ethanol and water, four held-out points: AAD {fx(aadPct, 4)} % against a band of {fx(bandEngine, 3)} %, verdict {String(verdict ?? "…")}.
        </Text>
        <OriginMark of="engine" run={exRun}
          note="the deviation, the band and the verdict are the engine's run in the browser" />
      </Group>
    ),
    steps: DS_STEPS, quiz: DS_QUIZ, limits: DS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="property-data-sources" doc={doc} />;
}

export default DataSourcesTool;
