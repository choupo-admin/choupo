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
  MaterialsTool -- the chapter "Materials of construction, seals and
  gaskets" (DEV.md 4c C84; a handbook chapter since C535).

  The engine decides and the chapter draws.  The bench re-runs the corpus case
  ammoniaReactor03_equilibriumApproach in the browser with one vessel's
  `material` word changed (materialsBench.ts) and shows, for that vessel, what
  the engine published -- wall, weight, F_M, F_P, bare-module cost -- and the
  warnings it raised, verbatim, beside what each material RECORD declares,
  read from data/standards/assets/.  The runs are taken one at a time through
  useCaseFilesRun and every answer is kept for the session, so the three worked
  examples (the wall, the cost relation, the weight) read the same runs as the
  table.  The arithmetic of the examples is the chapter's own, set beside the
  engine's number; nothing is substituted for the engine's number.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Alert, Anchor, Box, Button, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { KnobField, PanelNote } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import {
  BENCH_VESSELS, MATERIALS_WITNESS, benchFiles, constructionMaterials,
  vesselAnswer, vesselLines, type MaterialRecord, type VesselAnswer,
} from "./materialsBench.js";
import {
  MATERIALS_LIMITS, MATERIALS_OPENING, MATERIALS_QUIZ, MATERIALS_SOURCES, MATERIALS_STEPS, PARETO_ROWS,
} from "./materialsLesson.js";
import { LifeFigure, WallFigure, WindowFigure, type WallRow } from "./MaterialsFigures.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const kEur = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (v / 1000).toFixed(1) : "—";

/** The engine's defaults for a vessel whose case declares neither (the witness's postDict declares neither). */
const JOINT_EFFICIENCY = 1.0;
const CORROSION_ALLOWANCE_M = 0.003;

function PanTable({ children, miw = 560 }: { children: React.ReactNode; miw?: number }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" miw={miw}>{children}</Table>
    </Box>
  );
}

function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The wall of the shell by hand, in metres: the formula of the section on the wall. */
function handWall(P_bar: number, D_m: number, rec: MaterialRecord): number | null {
  if (rec.sigma_y === null) return null;
  const P = P_bar * 1e5;
  const denom = 2 * rec.sigma_y * 1e6 * JOINT_EFFICIENCY - 1.2 * P;
  return denom > 0 ? (P * D_m) / denom + CORROSION_ALLOWANCE_M : null;
}
/** F_P of the vessel correlation by hand: the formula of the section on cost. */
function handFP(P_bar: number, D_m: number, rec: MaterialRecord): number | null {
  if (rec.sigma_y === null) return null;
  const denom = 2 * (rec.sigma_y * 10 - 0.6 * P_bar);
  if (!(denom > 0) || P_bar <= 0) return null;
  return Math.max(((D_m * P_bar) / denom + 0.00315) / 0.0063, 1);
}

function ParetoTable(): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder fz="xs" miw={560}>
        <Table.Thead><Table.Tr>
          <Table.Th>family, in the order of use</Table.Th>
          <Table.Th>first chosen for</Table.Th>
          <Table.Th>defeated by</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {PARETO_ROWS.map((r) => (
            <Table.Tr key={r.family}>
              <Table.Td fw={600}>{r.family}</Table.Td>
              <Table.Td>{r.firstFor}</Table.Td>
              <Table.Td>{r.defeatedBy}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Box mt={6}>
        <OriginMark of="page" note="a teaching ordering, set by the chapter; no row carries a number" />
      </Box>
    </Box>
  );
}

/** One answer of the engine, kept for the session. */
interface Kept { answer: VesselAnswer | null; lines: string[]; err: string | null }

export function MaterialsTool(): JSX.Element {
  const materials = useMemo(() => constructionMaterials(), []);
  const [vessel, setVessel] = useState<string>(BENCH_VESSELS[0]!.unit);
  const shipped = BENCH_VESSELS.find((v) => v.unit === vessel)!.shipped;
  const [material, setMaterial] = useState<string>(shipped);
  //  Every material is taken in turn from the start, so the table and the
  //  examples are complete without a control being touched.
  const [queue, setQueue] = useState<string[]>(
    () => constructionMaterials().map((m) => m.name).filter((n) => n !== BENCH_VESSELS[0]!.shipped));
  const [kept, setKept] = useState<Map<string, Kept>>(new Map());
  //  Which (vessel, material) the run in hand was BUILT from: a result is
  //  filed under the case it answered, never under the control as it now stands.
  const built = useRef<string | null>(null);
  //  The vessels the run did not edit, in their shipped material: every run sizes all of them.
  const [plant, setPlant] = useState<Map<string, VesselAnswer>>(new Map());

  const key = `${vessel}|${material}`;
  const run = useCaseFilesRun(() => {
    built.current = key;
    return filesToCaseFiles(MATERIALS_WITNESS, benchFiles(vessel, material));
  }, `${MATERIALS_WITNESS}\u0000${key}`, "choupoSolve");

  useEffect(() => {
    if (run.busy || built.current === null) return;
    if (run.result === null && run.err === null) return;
    const k = built.current;
    const unit = k.split("|")[0]!;
    const entry: Kept = run.err !== null
      ? { answer: null, lines: vesselLines(run.log, unit), err: run.err }
      : { answer: vesselAnswer(run.result?.equipment, unit), lines: vesselLines(run.log, unit), err: null };
    for (const v of BENCH_VESSELS) {
      const a = run.err === null && (v.unit !== unit || k === `${v.unit}|${v.shipped}`) ? vesselAnswer(run.result?.equipment, v.unit) : null;
      if (a) setPlant((m) => (m.has(v.unit) ? m : new Map(m).set(v.unit, a)));
    }
    setKept((m) => (m.get(k) === entry ? m : new Map(m).set(k, entry)));
    if (k === key && queue.length > 0) {
      const [next, ...rest] = queue;
      setQueue(rest);
      setMaterial(next!);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.result, run.err, run.busy]);

  const pickVessel = (u: string) => {
    const sh = BENCH_VESSELS.find((v) => v.unit === u)!.shipped;
    setVessel(u);
    setQueue(materials.map((m) => m.name).filter((n) => n !== sh && !kept.has(`${u}|${n}`)));
    setMaterial(sh);
  };
  const now = kept.get(key);
  const live: EngineRun = { mode: "live", case: MATERIALS_WITNESS, busy: run.busy || queue.length > 0, runKey: key,
    responds: ["vessel", "material"] };
  const vs = BENCH_VESSELS.find((v) => v.unit === vessel)!;
  const answer = (m: string): VesselAnswer | null => kept.get(`${vessel}|${m}`)?.answer ?? null;
  const recOf = (name: string): MaterialRecord => materials.find((m) => m.name === name)!;
  const cs = answer("carbonSteel");
  const ship = answer(shipped);

  // ---- the bench: controls, the engine's lines, the table --------------------------
  const benchCard = (
    <Box p="sm" style={CARD} data-materials-bench="">
      <Title order={5}>Bench: one vessel in every material record</Title>
      <OriginMark of={["engine", "assumption"]} run={live} set={["vessel", "material"]}
        note="the vessel is chosen; the wall, the weight, the factors, the cost and the warnings are the engine's sizing and costing passes, run in this browser on the catalogue's material records" />
      <Text size="xs" c="dimmed" mt={4}>
        Each run is {MATERIALS_WITNESS} with the material of one vessel changed in system/postDict; the engine's answer is kept
        below. The shipped material is the one the case declares.
      </Text>
      <Box mt={10}>
        <KnobField label="vessel">
          <SegmentedControl size="xs" fullWidth value={vessel} onChange={pickVessel}
            data={BENCH_VESSELS.map((v) => ({ value: v.unit, label: v.unit }))} />
        </KnobField>
        <Text size="xs" c="dimmed" mt={2}>{vs.label}; shipped as {shipped}.</Text>
      </Box>
      <Group gap={6} mt={8}>
        {materials.map((m) => (
          <Button key={m.name} size="compact-xs" variant={material === m.name ? "filled" : "default"}
            onClick={() => { setQueue([]); setMaterial(m.name); }}>
            {m.name}{m.name === shipped ? " (shipped)" : ""}
          </Button>
        ))}
      </Group>

      <Title order={6} mt="sm">The engine's lines for {vessel} in {material}</Title>
      {run.busy || (!now && run.err === null) ? (
        <Group gap="sm" mt={4} wrap="nowrap">
          <Loader size="xs" />
          <Text size="xs" c="dimmed">
            the engine is solving the loop and sizing the vessels
            {queue.length > 0 ? ` (${queue.length} more materials queued)` : ""}
          </Text>
        </Group>
      ) : now?.err ? (
        <Alert color="red" variant="light" mt={4} title="Refused: the engine's message, verbatim">
          <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{[...now.lines, now.err].join("\n")}</Text>
        </Alert>
      ) : now && now.lines.length > 0 ? (
        <Box mt={4} p={6} style={{ background: "var(--mantine-color-default-hover)", borderRadius: 4 }}>
          {now.lines.map((l, i) => (
            <Text key={i} size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{l}</Text>
          ))}
        </Box>
      ) : (
        <Text size="sm" mt={4}>The engine announced nothing about this vessel.</Text>
      )}

      <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }} mt={8}>
        <Table striped withTableBorder fz="xs" miw={760}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th rowSpan={2}>material</Table.Th>
              <Table.Th colSpan={5} ta="center">what the record declares</Table.Th>
              <Table.Th colSpan={6} ta="center">what the engine published for {vessel}</Table.Th>
            </Table.Tr>
            <Table.Tr>
              <Table.Th ta="right">sigma_y [MPa], used as the allowable stress S</Table.Th>
              <Table.Th ta="right">density [kg/m3]</Table.Th>
              <Table.Th ta="right">F_M</Table.Th>
              <Table.Th ta="right">maxP [bar]</Table.Th>
              <Table.Th ta="right">maxT [K]</Table.Th>
              <Table.Th ta="right">wall [mm], teaching estimate*</Table.Th>
              <Table.Th ta="right">weight [kg]</Table.Th>
              <Table.Th ta="right">F_M</Table.Th>
              <Table.Th ta="right">F_P</Table.Th>
              <Table.Th ta="right">C_BM [kEUR]</Table.Th>
              <Table.Th>rating warning</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {materials.map((m) => {
              const k = kept.get(`${vessel}|${m.name}`);
              const a = k?.answer;
              const ratingLines = k?.lines.filter((l) => l.includes("[rating]")) ?? [];
              const ratingWords = [
                ratingLines.some((l) => l.includes("design pressure")) ? "maxP" : "",
                ratingLines.some((l) => l.includes("service temperature")) ? "maxT" : "",
              ].filter(Boolean).join(", ");
              return (
                <Table.Tr key={m.name}>
                  <Table.Td fw={m.name === material ? 700 : 400}>{m.name}{m.name === shipped ? " (shipped)" : ""}</Table.Td>
                  <Table.Td ta="right">{fx(m.sigma_y, 0)}</Table.Td>
                  <Table.Td ta="right">{fx(m.density, 0)}</Table.Td>
                  <Table.Td ta="right">{fx(m.F_M, 2)}</Table.Td>
                  <Table.Td ta="right">{fx(m.maxP, 0)}</Table.Td>
                  <Table.Td ta="right">{fx(m.maxT, 0)}</Table.Td>
                  <Table.Td ta="right">{k ? fx(a?.t_wall_mm, 1) : "pending"}</Table.Td>
                  <Table.Td ta="right">{k ? fx(a?.weight_kg, 0) : ""}</Table.Td>
                  <Table.Td ta="right">{k ? fx(a?.F_M, 2) : ""}</Table.Td>
                  <Table.Td ta="right">{k ? fx(a?.F_P, 2) : ""}</Table.Td>
                  <Table.Td ta="right">{k ? kEur(a?.bareModule) : ""}</Table.Td>
                  <Table.Td>{k ? (k.err ? "refused" : ratingWords ? `yes (${ratingWords})` : "none") : ""}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" mt={4} fw={600}>
        * Teaching estimate, temperature-dependent strength not modelled. Each wall is the thin-shell formula on one stress per record, the
        same at 300 K and at 700 K, with no minimum design temperature: it shows the response of the formula to a material and is not a
        mechanical design of the vessel at its service temperature.
      </Text>
      <PanelNote>
        The record columns are the files&apos; own declarations; the engine columns are read from the run&apos;s equipment list (the design
        sheet and cost row of the vessel). sigma_y is the number the engine uses as the allowable stress S; despite its symbol it is not a
        yield strength (the header of carbonSteel labels its 140 MPa an allowable at 250 degrees C), and no allowable is derived from a yield
        or tensile strength at temperature, as a pressure code does. F_M is a third, unrelated number: a cost factor. The engine compares
        maxP with the design pressure and maxT with the hottest stream on the vessel&apos;s ports, warns on each, and sizes and prices the
        vessel on the same allowable stress at every temperature. Each record labels its numbers as unsourced or awaiting primary
        citation, except the two F_M values that cite Turton.
      </PanelNote>
    </Box>
  );

  // ---- Example 1: the wall, by hand and by the engine ---------------------------------
  const exWall = (
    <Example n={1} title={`Shell wall of the ${vessel} in each material, by formula and by the engine`}>
      <OriginMark of={["engine", "page", "assumption"]} run={live} set={["vessel"]}
        arithmetic="t = P D / (2 S E - 1.2 P) + c_a, with P the case's pressureDesign, S the record's sigma_y, D the engine's diameter, E = 1 and c_a = 3 mm"
        assumed="E = 1 and c_a = 3 mm are the engine's defaults, which the case does not override (its postDict declares neither)" />
      <PanTable miw={620}>
        <Table.Thead><Table.Tr>
          <Table.Th>material</Table.Th><Table.Th ta="right">S [MPa]</Table.Th><Table.Th ta="right">P [bar g]</Table.Th>
          <Table.Th ta="right">D, engine [m]</Table.Th><Table.Th ta="right">pressure wall [mm]</Table.Th>
          <Table.Th ta="right">t, formula [mm]</Table.Th><Table.Th ta="right">t, engine [mm]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {materials.map((m) => {
            const a = answer(m.name);
            const t = a?.D_m != null ? handWall(vs.pressureDesign, a.D_m, m) : null;
            return (
              <Table.Tr key={m.name} data-wall={m.name}>
                <Table.Td>{m.name}</Table.Td><Table.Td ta="right">{fx(m.sigma_y, 0)}</Table.Td>
                <Table.Td ta="right">{fx(vs.pressureDesign, 0)}</Table.Td><Table.Td ta="right">{fx(a?.D_m, 3)}</Table.Td>
                <Table.Td ta="right">{t === null ? "—" : fx((t - CORROSION_ALLOWANCE_M) * 1000, 2)}</Table.Td>
                <Table.Td ta="right">{t === null ? "—" : fx(t * 1000, 2)}</Table.Td>
                <Table.Td ta="right">{fx(a?.t_wall_mm, 2)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The formula and the engine agree where both columns are filled. The pressure wall of aluminium over that of SS316 is{" "}
        {fx(((): number | null => {
          const al = answer("aluminium"), ss = answer("SS316");
          const a = al?.D_m != null ? handWall(vs.pressureDesign, al.D_m, recOf("aluminium")) : null;
          const b = ss?.D_m != null ? handWall(vs.pressureDesign, ss.D_m, recOf("SS316")) : null;
          return a !== null && b !== null ? (a - CORROSION_ALLOWANCE_M) / (b - CORROSION_ALLOWANCE_M) : null;
        })(), 2)}, the ratio of (2S - 1.2P) of the two records at this pressure.
      </Text>
    </Example>
  );

  const wallRows: WallRow[] = materials.flatMap((m) => {
    const t = answer(m.name)?.t_wall_mm ?? null;
    return t === null ? [] : [{ name: m.name, S_MPa: m.sigma_y, wall_mm: t }];
  });
  const wallFigure = wallRows.length > 1 && (
    <WallFigure rows={wallRows} vessels={BENCH_VESSELS.flatMap((v) => {
      const t = plant.get(v.unit)?.t_wall_mm ?? null;
      return t === null ? [] : [{ unit: v.unit, material: v.shipped, P_bar: v.pressureDesign, wall_mm: t }];
    })} allowance_mm={CORROSION_ALLOWANCE_M * 1000} vessel={vessel}
      mark={<OriginMark of={["engine", "page", "assumption"]} run={live} set={["vessel"]}
        arithmetic="pressure part = the engine's wall less the allowance" assumed="the allowance of 3 mm is the engine's default, which the case does not override" />} />
  );

  // ---- Example 2: the cost relation --------------------------------------------------
  const exCost = (
    <Example n={2} title={`Bare-module cost of the ${vessel}: C_BM = C_p (B1 + B2 F_M F_P)`}>
      <OriginMark of={["engine", "page", "reference"]} run={live} set={["vessel"]}
        arithmetic="C_p, B1, B2, F_M, F_P and C_BM are the engine's published numbers; the product C_p (B1 + B2 F_M F_P) and the ratios are the chapter's arithmetic; F_P by formula = max((t_P + 0.00315)/0.0063, 1) with t_P = D P / (2 (S - 0.6 P)), S and P in bar"
        note="the relation is Turton et al., Chapter 7 and Appendix A; the constants are the engine's" />
      <PanTable miw={780}>
        <Table.Thead><Table.Tr>
          <Table.Th>material</Table.Th><Table.Th ta="right">F_M</Table.Th><Table.Th ta="right">F_P, engine</Table.Th>
          <Table.Th ta="right">F_P, formula</Table.Th><Table.Th ta="right">C_p [kEUR]</Table.Th>
          <Table.Th ta="right">C_p (B1 + B2 F_M F_P) [kEUR]</Table.Th><Table.Th ta="right">C_BM, engine [kEUR]</Table.Th>
          <Table.Th ta="right">ratio to carbon steel, relation</Table.Th><Table.Th ta="right">ratio, engine</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {materials.map((m) => {
            const a = answer(m.name);
            const prod = a && a.purchased !== null && a.B1 !== null && a.B2 !== null && a.F_M !== null && a.F_P !== null
              ? a.purchased * (a.B1 + a.B2 * a.F_M * a.F_P) : null;
            const csProd = cs && cs.purchased !== null && cs.B1 !== null && cs.B2 !== null && cs.F_M !== null && cs.F_P !== null
              ? cs.purchased * (cs.B1 + cs.B2 * cs.F_M * cs.F_P) : null;
            const fpHand = a?.D_m != null ? handFP(vs.pressureDesign, a.D_m, m) : null;
            return (
              <Table.Tr key={m.name} data-cost={m.name}>
                <Table.Td>{m.name}</Table.Td><Table.Td ta="right">{fx(a?.F_M, 2)}</Table.Td>
                <Table.Td ta="right">{fx(a?.F_P, 3)}</Table.Td><Table.Td ta="right">{fx(fpHand, 3)}</Table.Td>
                <Table.Td ta="right">{kEur(a?.purchased)}</Table.Td><Table.Td ta="right">{kEur(prod)}</Table.Td>
                <Table.Td ta="right">{kEur(a?.bareModule)}</Table.Td>
                <Table.Td ta="right">{prod !== null && csProd !== null ? fx(prod / csProd, 2) : "—"}</Table.Td>
                <Table.Td ta="right">{a?.bareModule != null && cs?.bareModule ? fx(a.bareModule / cs.bareModule, 2) : "—"}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        C_p is the same in every row, because the vessel is costed on its volume and not on its weight. The constants are B1 = {fx(ship?.B1, 2)} and
        B2 = {fx(ship?.B2, 2)} for this item; F_P differs between rows because the allowable stress enters it.
        With the F_P of carbon steel the ratio of a row to carbon steel would lie between 1 and its F_M, and approach F_M as B2 F_P outweighs B1;
        a row whose allowable stress is much lower has a larger F_P, and its ratio can exceed its F_M.
      </Text>
    </Example>
  );

  // ---- Example 3: the weight ----------------------------------------------------------
  const exWeight = (
    <Example n={3} title={`Mass of the ${vessel} shell: m = rho pi D H t`}>
      <OriginMark of={["engine", "page"]} run={live} set={["vessel"]}
        arithmetic="m = rho pi D H t, with rho from the record and D, H, t from the engine's sizing" />
      <PanTable miw={560}>
        <Table.Thead><Table.Tr>
          <Table.Th>material</Table.Th><Table.Th ta="right">rho [kg/m3]</Table.Th><Table.Th ta="right">D [m]</Table.Th>
          <Table.Th ta="right">H [m]</Table.Th><Table.Th ta="right">t [mm]</Table.Th>
          <Table.Th ta="right">m, formula [kg]</Table.Th><Table.Th ta="right">m, engine [kg]</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {materials.map((m) => {
            const a = answer(m.name);
            const mass = a && a.D_m !== null && a.H_m !== null && a.t_wall_mm !== null && m.density !== null
              ? m.density * Math.PI * a.D_m * a.H_m * (a.t_wall_mm / 1000) : null;
            return (
              <Table.Tr key={m.name} data-weight={m.name}>
                <Table.Td>{m.name}</Table.Td><Table.Td ta="right">{fx(m.density, 0)}</Table.Td>
                <Table.Td ta="right">{fx(a?.D_m, 3)}</Table.Td><Table.Td ta="right">{fx(a?.H_m, 3)}</Table.Td>
                <Table.Td ta="right">{fx(a?.t_wall_mm, 2)}</Table.Td><Table.Td ta="right">{fx(mass, 0)}</Table.Td>
                <Table.Td ta="right">{fx(a?.weight_kg, 0)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
    </Example>
  );

  const related = (
    <Text size="sm">
      Related chapters:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("front-end-loading")}>front-end loading</Anchor>{" "}
      (the stage of a design at which the material of each item is fixed) and{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("overpressure")}>designing for overpressure</Anchor>{" "}
      (the relief valve every pressure vessel of the bench also requires).
    </Text>
  );

  const sources = (
    <Box>
      {MATERIALS_SOURCES.map((s) => (
        <Box key={s.id} mt={6}>
          <Text size="sm">{s.cite}</Text>
          <Text size="xs" c="dimmed">{s.used}</Text>
        </Box>
      ))}
    </Box>
  );

  // ---- the chapter ------------------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => MATERIALS_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The bench stands before its own text: its top is on the first screen.
    { id: "bench", title: titleOf(23), pieces: [bench(benchCard), { kind: "step", n: 23 }] },
    section("wall", 1),
    section("carbon-steel", 2),
    section("stainless", 3),
    section("duplex-nickel-titanium", 4),
    section("copper-aluminium", 5),
    section("non-metallics", 6),
    section("families", 7, bench(<ParetoTable />)),
    section("crystal", 8),
    section("iron-carbon", 9),
    section("transition", 10),
    section("creep", 11),
    section("welding", 12),
    section("sensitisation", 13),
    section("allowance", 14, ...(wallFigure ? [bench(wallFigure)] : []), bench(<LifeFigure allowance_mm={CORROSION_ALLOWANCE_M * 1000} />), bench(exWall)),
    section("cracking", 15, bench(<WindowFigure />)),
    section("htha", 16),
    section("ammonia-scc", 17),
    section("cost", 18, bench(exCost)),
    section("gaskets", 19),
    section("seals", 20),
    section("elastomers", 21),
    section("records", 22, bench(exWeight), bench(related)),
    { id: "sources", title: "Sources of the relations and records", pieces: [bench(sources)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Materials of construction, seals and gaskets",
    question: MATERIALS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {ship && cs
            ? <>The {vessel} of the engine&apos;s run: in {shipped} a wall of {fx(ship.t_wall_mm, 1)} mm and a bare-module cost of {kEur(ship.bareModule)} kEUR;
              in carbonSteel {fx(cs.t_wall_mm, 1)} mm and {kEur(cs.bareModule)} kEUR.</>
            : <>The wall and cost of the {vessel} in its shipped material and in carbon steel are read from the engine&apos;s runs and appear when they have finished.</>}
        </Text>
        <OriginMark of="engine" run={live} />
      </Group>
    ),
    steps: MATERIALS_STEPS, quiz: MATERIALS_QUIZ, limits: MATERIALS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="materials" doc={doc} />;
}
