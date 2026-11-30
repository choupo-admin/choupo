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
  SaltMixingNH4Na -- the two NaCl + NH4Cl chapters of the salt-mixtures page
  (DEV.md 4c C570 S8).

  THE TASK: given a measured two-salt solubility table, see how each number
  becomes theta and psi, how far the result can be trusted, and what holding
  a fitted parameter beside the wrong neighbours does to it.

  EVERY NUMBER is the recorded run of the curation case NH4-Na-Cl
  (saltMixingNH4NaRecord.ts, logs named there) or a row of the case's own
  .dat files (saltMixingNH4Na.ts); nothing is typed twice.
\*---------------------------------------------------------------------------*/

import { useMemo } from "react";
import { Box, Table, Text, Title } from "@mantine/core";

import { formatSig } from "../../state/displayUnits.js";
import { Plot, darkLayout } from "../plotting/plotly.js";
import { OriginMark } from "./origin.js";
import { fieldRows, invariantRows } from "./saltMixingNH4Na.js";
import {
  BINARY_CATALOGUE, CASE_FIELDS, CASE_FIT, CASE_HELD_OUT, CASE_ROWS, CATALOGUE_FIT, NH4NA_RUN,
  type NH4NaRow,
} from "./saltMixingNH4NaRecord.js";


const g = (v: number): string => formatSig(v);
const BORDER = "var(--mantine-color-default-border)";
const LN10 = Math.LN10;

function Card({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box px="sm" py="xs" data-card={id}
      style={{ border: `1px solid ${BORDER}`, borderRadius: 6, borderLeft: "3px solid var(--mantine-color-accent-5)" }}>
      <Title order={5} mb={4}>{title}</Title>
      {children}
    </Box>
  );
}

const lay = (title: string, x: string, y: string) => ({
  ...darkLayout,
  title: { text: title, font: { ...darkLayout.font, size: 13 } },
  xaxis: { ...darkLayout.xaxis, title: { text: x } },
  yaxis: { ...darkLayout.yaxis, title: { text: y } },
  legend: { ...darkLayout.legend, orientation: "h", y: -0.25 },
  margin: { ...darkLayout.margin, b: 110 },
});

/** Chapter 1: the measured fields and what the fitted curve says on the window. */
export function NH4NaFieldsCard(): JSX.Element {
  const { traces, nField, nInv } = useMemo(() => {
    const rows = fieldRows();
    const levels = [...new Set(rows.filter((r) => r.solid === "NH4Cl").map((r) => r.levelMolkg))].sort((a, b) => a - b);
    const tr: unknown[] = [];
    for (const s of ["NaCl", "NH4Cl"] as const) {
      const rs = rows.filter((r) => r.solid === s);
      tr.push({ x: rs.map((r) => r.T), y: rs.map((r) => (s === "NaCl" ? r.mNaCl : r.mNH4Cl)),
        type: "scatter", mode: "markers", name: `${s} field, measured (${rs.length} rows)`,
        marker: { size: 5 } });
      const fit = CASE_ROWS.filter((r) => r.solid === s);
      tr.push({ x: fit.map((r) => r.T), y: fit.map((r) => r.mSat), type: "scatter", mode: "markers",
        name: `${s} field, re-solved with the fitted theta and psi`,
        marker: { symbol: "x", size: 9, line: { width: 2 } } });
    }
    void levels;
    return { traces: tr, nField: rows.length, nInv: invariantRows().length };
  }, []);
  return (
    <Card id="nh4na-fields" title="NaCl + NH4Cl: the measured saturation fields and the fitted rows">
      <OriginMark of={["reference", "engine"]}
        note={`dots: ${nField} rows of Farelo, Fernandes & Avelino 2005, Table 1, read from the case's own file; crosses: the re-solved solubility of the engine's fit (${NH4NA_RUN.logs[0]}); ${nInv} invariant points in Table 3`} />
      <Box data-figure="nh4na-fields" style={{ width: "100%", height: 360 }}>
        <Plot data={traces} useResizeHandler style={{ width: "100%", height: "100%" }}
          layout={lay("Solubility of the saturating salt along its field", "T  [K]", "molality of the saturating salt  [mol/kg water]")} />
      </Box>
      <Text size="xs" c="dimmed">
        Each dot is a saturation temperature at one fixed level of the co-salt: NaCl falls and NH4Cl
        rises with temperature.  The fit saw only {CASE_FIT.nFit} of these rows, those inside
        {" "}{g(CASE_FIT.tMin)}-{g(CASE_FIT.tMax)} K; the crosses mark where the engine re-solves
        the fitted rows and the {CASE_FIT.nHeldOut} it was never shown.
      </Text>
    </Card>
  );
}

/** r = ln IAP - ln K at mixing zero and at the fit: how much each row asks of theta and psi. */
export function NH4NaZeroCard(): JSX.Element {
  const mixed = CASE_ROWS.filter((r) => r.role !== "binary");
  return (
    <Card id="nh4na-zero" title="What the two mixing parameters have to explain, row by row">
      <OriginMark of={["engine"]}
        note={`r = ln IAP - ln K(T) of the saturating solid; recorded run of ${NH4NA_RUN.caseDir} (${NH4NA_RUN.logs[0]}), commit ${NH4NA_RUN.commit}`} />
      <Text size="xs" c="dimmed" mb={4}>
        At the measured solubility a real solution is saturated, so r should be zero.  With theta = psi = 0 it
        is not: r(zero) is what a mixture with no cation-cation interaction would leave over.  The fitted
        theta and psi shrink it.  Saturation index = r / ln 10.
      </Text>
      <Table withTableBorder fz="xs" data-table="nh4na-zero">
        <Table.Thead><Table.Tr><Table.Th>T / K</Table.Th><Table.Th>solid</Table.Th>
          <Table.Th>m NaCl</Table.Th><Table.Th>m NH4Cl</Table.Th><Table.Th>r(zero)</Table.Th>
          <Table.Th>r(fit)</Table.Th><Table.Th>solubility error %</Table.Th><Table.Th>role</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {mixed.map((r, i) => (
            <Table.Tr key={i}><Table.Td>{r.T}</Table.Td><Table.Td>{r.solid}</Table.Td>
              <Table.Td>{r.mNaCl}</Table.Td><Table.Td>{r.mNH4Cl}</Table.Td>
              <Table.Td>{r.rZero}</Table.Td><Table.Td>{r.rFit}</Table.Td>
              <Table.Td>{r.errPct}</Table.Td><Table.Td>{r.role === "heldOut" ? "held out" : "fitted"}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Card>
  );
}

function binaryTable(rows: readonly NH4NaRow[]): JSX.Element {
  return (
    <Table withTableBorder fz="xs">
      <Table.Thead><Table.Tr><Table.Th>solid</Table.Th><Table.Th>T / K</Table.Th>
        <Table.Th>r</Table.Th><Table.Th>SI</Table.Th><Table.Th>solubility error %</Table.Th></Table.Tr></Table.Thead>
      <Table.Tbody>
        {rows.map((r, i) => (
          <Table.Tr key={i}><Table.Td>{r.solid}</Table.Td><Table.Td>{r.T}</Table.Td>
            <Table.Td>{r.rFit}</Table.Td><Table.Td>{g(r.rFit / LN10)}</Table.Td><Table.Td>{r.errPct}</Table.Td></Table.Tr>
        ))}
      </Table.Tbody>
    </Table>
  );
}

/** Chapter 2: the diagnosis. */
export function NH4NaDiagnosisCard(): JSX.Element {
  const worst = BINARY_CATALOGUE.filter((r) => r.solid === "NH4Cl")
    .reduce((a, b) => (Math.abs(b.errPct) > Math.abs(a.errPct) ? b : a));
  const caseBinary = CASE_ROWS.filter((r) => r.role === "binary");
  const traces = useMemo(() => [
    ...(["NaCl", "NH4Cl"] as const).map((s) => {
      const rs = BINARY_CATALOGUE.filter((r) => r.solid === s);
      return { x: rs.map((r) => r.T), y: rs.map((r) => r.errPct), type: "scatter", mode: "lines+markers",
        name: `${s} alone, catalogue K(T)` };
    }),
    ...(["NaCl", "NH4Cl"] as const).map((s) => {
      const rs = caseBinary.filter((r) => r.solid === s);
      return { x: rs.map((r) => r.T), y: rs.map((r) => r.errPct), type: "scatter", mode: "markers",
        marker: { symbol: "x", size: 9, line: { width: 2 } }, name: `${s} alone, the case's own K(T)` };
    }),
  ], [caseBinary]);
  const comb = (th: number, ps: number): number => th + CASE_FIT.combinationWeight * ps;
  const fit = (label: string, th: number, ths: number, ps: number, pss: number, ok: boolean, nacl: string, nh4: string) => (
    <Table.Tr key={label}><Table.Td>{label}</Table.Td>
      <Table.Td>{g(th)} ± {g(ths)}</Table.Td><Table.Td>{g(ps)} ± {g(pss)}</Table.Td>
      <Table.Td>{nacl}</Table.Td><Table.Td>{nh4}</Table.Td>
      <Table.Td>{ok ? "agree within 2σ" : "disagree: rejected"}</Table.Td>
      <Table.Td>{g(comb(th, ps))}</Table.Td></Table.Tr>
  );
  const f2 = (x: { theta: number; psi: number }): string => `${g(x.theta)} / ${g(x.psi)}`;
  return (
    <Card id="nh4na-diagnosis" title="Why a fitted parameter is only as good as what it was held beside">
      <OriginMark of={["engine", "reference"]}
        note={`three recorded runs of ${NH4NA_RUN.caseDir} (${NH4NA_RUN.logs.join(", ")}); the binary rows are Farelo et al. 2005 Tables 1-2 and 1993 Table 1`} />
      <Text size="sm" mb={6}>
        <b>1. Price the pure salts first.</b>  The same laboratory also measured each salt alone.
        With the catalogue's K(T) the engine mispredicts those end-points: sal-ammoniac reaches
        SI {g(worst.rFit / LN10)} at {worst.T} K, a solubility error of {worst.errPct} %.  A mixing
        signal is about a percent, so theta and psi would absorb that error.
      </Text>
      <Box data-figure="nh4na-binary" style={{ width: "100%", height: 320 }}>
        <Plot data={traces} useResizeHandler style={{ width: "100%", height: "100%" }}
          layout={lay("The pure-salt end-points, before and after the case's own K(T)", "T  [K]", "predicted minus measured solubility  [%]")} />
      </Box>
      <Text size="xs" c="dimmed" mb={6}>Catalogue K(T), every end-point of the laboratory:</Text>
      {binaryTable(BINARY_CATALOGUE)}
      <Text size="sm" mt={10} mb={6}>
        <b>2. Fit both ways, then ask each crystallisation field alone.</b>  If the model is right the NaCl
        field and the NH4Cl field give the same theta and psi.  With the catalogue's K(T) they do not:
        the grade is rejected.  With the case's own K(T), drawn from the binary rows, they agree.
      </Text>
      <Table withTableBorder fz="xs" data-table="nh4na-fits">
        <Table.Thead><Table.Tr><Table.Th>K(T) of the two solids</Table.Th><Table.Th>theta</Table.Th>
          <Table.Th>psi</Table.Th><Table.Th>NaCl field alone (theta / psi)</Table.Th>
          <Table.Th>NH4Cl field alone (theta / psi)</Table.Th><Table.Th>the two fields</Table.Th>
          <Table.Th>theta + {CASE_FIT.combinationWeight} psi</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {fit("catalogue", CATALOGUE_FIT.theta, CATALOGUE_FIT.thetaSe, CATALOGUE_FIT.psi, CATALOGUE_FIT.psiSe,
            CATALOGUE_FIT.fieldsAgree, f2(CATALOGUE_FIT.naclField), f2(CATALOGUE_FIT.nh4clField))}
          {fit("the case's own", CASE_FIT.theta, CASE_FIT.thetaSe, CASE_FIT.psi, CASE_FIT.psiSe,
            CASE_FIELDS.fieldsAgree, f2(CASE_FIELDS.naclField), f2(CASE_FIELDS.nh4clField))}
        </Table.Tbody>
      </Table>
      <Text size="sm" mt={10}>
        <b>3. Only a combination is identified.</b>  The correlation of the two estimates is {g(CASE_FIT.correlation)}:
        the data fix theta + {CASE_FIT.combinationWeight} psi = {g(comb(CASE_FIT.theta, CASE_FIT.psi))},
        and theta alone is known only to ± {g(CASE_FIT.thetaSe)}.  The diagnostic fit with psi forced to
        zero gives theta {g(CASE_FIT.thetaOnly)}, close to that combination, but the two fields then disagree
        and its grade is rejected.  Quote the pair, not either number.
      </Text>
      <Text size="sm" mt={6}>
        <b>4. What was held out.</b>  In-sample, the largest solubility error is {g(CASE_FIT.inSampleMaxPct)} %.
        On rows the fit never saw:
      </Text>
      <Table withTableBorder fz="xs" data-table="nh4na-heldout">
        <Table.Thead><Table.Tr><Table.Th>held-out group</Table.Th><Table.Th>rows</Table.Th>
          <Table.Th>AAD %</Table.Th><Table.Th>max %</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {CASE_HELD_OUT.map((h) => (
            <Table.Tr key={h.what}><Table.Td>{h.what}</Table.Td><Table.Td>{h.n}</Table.Td>
              <Table.Td>{h.aad}</Table.Td><Table.Td>{h.max}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Card>
  );
}
