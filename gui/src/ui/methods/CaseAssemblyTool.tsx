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
  CaseAssemblyTool -- how dictionaries assemble a case (DEV.md 4c C53), as a
  handbook chapter with a live engine (C535, 2026-12-06).

  The witness is the real flash01 case, read from the bundled tutorial
  registry: the file tree, the text of every file and the run are that
  case's, never a copy typed here.

  THE FIGURE is the case's tree and, beside it, the selected file as written
  with what it states and which function of the engine reads it and when
  (caseAssembly.FILE_ROLES, every line held to the tree by a test).  Each
  section then carries its worked example, read from the files or from the
  engine's own run:

    * the files per folder, the quantities with their SI values, the order
      of assembly beside the lines the run printed, the streams against
      the files of 0/, the tier each record is read from, the files a run
      wrote, and the engine's message on a damaged copy.

  The chapter runs the engine at most twice: the intact case (on load, for
  the narration and the files a run writes) and the damaged copy selected.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Alert, Badge, Box, Button, Group, Loader, Stack, Table, Text, Title, UnstyledButton,
} from "@mantine/core";

import { useNarrowViewport } from "./methodsChrome.js";
import { PanelNote } from "./knobPanel.js";
import {
  ASSEMBLY, BREAKS, CASE_ASSEMBLY_WITNESS, CITES, FILE_ROLES, FOLDERS,
  applyBreak, breakDiff, citeText, componentsOf, declaredNumbers, declaredQuantities,
  depthOf, narrationOf, recordSources, refusalOf, streamsOf, writtenFiles,
  type CaseBreak, type FileRole, type FolderId,
} from "./caseAssembly.js";
import {
  CASE_ASSEMBLY_LIMITS, CASE_ASSEMBLY_OPENING, CASE_ASSEMBLY_QUIZ, CASE_ASSEMBLY_STEPS,
} from "./caseAssemblyLesson.js";
import { ReadingOrderFigure, RecordFigure } from "./CaseAssemblyFigures.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useCaseFilesRun, useMethodRun } from "../../case/methodRun.js";
import { filesToCaseFiles, tutorialByName } from "../../cases/tutorials.js";
import { OriginMark, type EngineRun } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-color-accent-5)";
const SELECTED = "light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-5))";

const QUESTION: { [d in Exclude<FolderId, "root">]: string } =
  Object.fromEntries(FOLDERS.map((f) => [f.dir, f.question])) as
    { [d in Exclude<FolderId, "root">]: string };

/** Monospace text that wraps rather than widening the page at 390 px. */
function Mono({ children, c }: { children: ReactNode; c?: string }): JSX.Element {
  return (
    <Text span ff="monospace" size="xs" c={c}
      style={{ overflowWrap: "anywhere", lineHeight: 1.45 }}>{children}</Text>
  );
}

/** Prose in which a `backticked` span is text of a file, drawn in the file's typeface. */
function Prose({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split("`").map((part, i) => (i % 2 === 1
        ? <Text key={i} span ff="monospace" fz="0.92em">{part}</Text>
        : <span key={i}>{part}</span>))}
    </>
  );
}

/** A whole file, as written, in a box that scrolls inside itself. */
function FileText({ text }: { text: string }): JSX.Element {
  return (
    <Box component="pre" m={0} px="sm" py={6}
      style={{ border: `1px solid ${GRID}`, borderRadius: 4, maxHeight: 340,
        overflow: "auto", fontSize: 11.5, lineHeight: 1.45,
        fontFamily: "var(--mantine-font-family-monospace)",
        whiteSpace: "pre" }}>
      {text.length === 0 ? "(empty file, zero bytes)" : text}
    </Box>
  );
}

const CARD = { border: `1px solid ${GRID}`, borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const pending = (
  <Text size="xs" c="dimmed" data-example-pending="">
    The lines of this example are read from the engine&apos;s run and appear when it has finished.
  </Text>
);

/** A table that scrolls inside itself at phone width. */
function Grid({ head, rows, minWidth }: {
  head: readonly string[]; rows: readonly (readonly ReactNode[])[]; minWidth: number;
}): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <Table withTableBorder withColumnBorders fz="xs" style={{ minWidth }}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i}>{r.map((c, j) => <Table.Td key={j}>{c}</Table.Td>)}</Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

// ---- The files ---------------------------------------------------------------

function FileTree({ selected, onSelect }: {
  selected: string; onSelect: (path: string) => void;
}): JSX.Element {
  const rows: JSX.Element[] = [];
  let lastFolder: FolderId | null = null;
  let lastSub = "";
  for (const r of FILE_ROLES) {
    if (r.folder !== lastFolder) {
      lastFolder = r.folder;
      lastSub = "";
      if (r.folder !== "root") {
        const f = FOLDERS.find((x) => x.dir === r.folder)!;
        rows.push(
          <Group key={`dir-${r.folder}`} gap={6} mt={6} pl={9 + 14} wrap="nowrap">
            <Mono>{r.folder}/</Mono>
            <Badge size="xs" variant="light" tt="none">{f.question}</Badge>
          </Group>);
      }
    }
    const parts = r.path.split("/");
    const sub = parts.slice(1, -1).join("/");
    if (sub && sub !== lastSub) {
      lastSub = sub;
      rows.push(
        <Box key={`sub-${r.path}`} pl={9 + 28}><Mono>{sub}/</Mono></Box>);
    }
    const name = parts[parts.length - 1]!;
    const on = r.path === selected;
    rows.push(
      <UnstyledButton key={r.path} onClick={() => onSelect(r.path)}
        aria-pressed={on}
        aria-label={`file ${r.path}`}
        style={{ display: "block", width: "100%", borderRadius: 4,
          padding: "2px 6px", paddingLeft: 6 + 14 * (depthOf(r.path) + 1),
          background: on ? SELECTED : undefined,
          borderLeft: `3px solid ${on ? ACCENT : "transparent"}` }}>
        <Mono>{name}</Mono>
      </UnstyledButton>);
  }
  return (
    <Box>
      <Mono c="dimmed">flash01_benzene_toluene/</Mono>
      <Box mt={4}>{rows}</Box>
    </Box>
  );
}

function FileCard({ role, text }: { role: FileRole; text: string | undefined }): JSX.Element {
  return (
    <Stack gap={8} style={{ minWidth: 0 }}>
      <Group gap={8} wrap="wrap">
        <Mono>{role.path}</Mono>
        {role.folder !== "root" && (
          <Badge size="xs" variant="light" tt="none">{QUESTION[role.folder]}</Badge>
        )}
      </Group>
      <Box>
        <Text size="xs" c="dimmed" fw={700}>Content</Text>
        <Text size="sm" mt={2}><Prose text={role.says} /></Text>
      </Box>
      <Box>
        <Text size="xs" c="dimmed" fw={700}>Readers and moment of reading</Text>
        <Stack gap={6} mt={4}>
          {role.readers.map((rd, i) => (
            <Box key={i} pl={8} style={{ borderLeft: `2px solid ${GRID}` }}>
              <Text size="sm">
                <Text span fw={600}>{rd.who}</Text>
                {": "}<Prose text={rd.when} />
              </Text>
              <Mono c="dimmed">{citeText(CITES[rd.cite])}</Mono>
            </Box>
          ))}
        </Stack>
      </Box>
      <Box>
        <Text size="xs" c="dimmed" fw={700} mb={4}>File as written</Text>
        {text === undefined
          ? <Alert color="red">The file is absent from the bundled case.</Alert>
          : <FileText text={text} />}
      </Box>
    </Stack>
  );
}

// ---- The chapter -------------------------------------------------------------

export function CaseAssemblyTool(): JSX.Element {
  const narrow = useNarrowViewport();

  const entry = tutorialByName(CASE_ASSEMBLY_WITNESS);
  const raw = entry?.files.rawFiles;

  const [selected, setSelected] = useState("system/controlDict");
  const role = FILE_ROLES.find((r) => r.path === selected) ?? FILE_ROLES[0]!;

  //  The intact case, run once: its log narrates the assembly (section 3) and
  //  its result lists the files a run writes (section 6).
  const authored = useMethodRun(raw ? CASE_ASSEMBLY_WITNESS : null, [],
    "as-authored", "choupoSolve");
  const narration = useMemo(
    () => narrationOf(authored.result?.log ?? authored.log ?? ""),
    [authored.result, authored.log]);
  const written = authored.result ? writtenFiles(authored.result) : [];
  const vOverF = authored.result?.kpis?.["flash01"]?.["V_over_F"];
  const authoredEngine: EngineRun = {
    mode: "live", case: CASE_ASSEMBLY_WITNESS, busy: authored.busy, responds: [], runKey: "as-authored",
  };

  //  The damaged copy selected, run on a COPY.
  const [breakId, setBreakId] = useState<CaseBreak["id"]>(BREAKS[0]!.id);
  const brk = BREAKS.find((b) => b.id === breakId) ?? BREAKS[0]!;
  const broken = useCaseFilesRun(
    raw ? () => filesToCaseFiles(CASE_ASSEMBLY_WITNESS, applyBreak(raw, brk)) : null,
    brk.id, "choupoSolve", { failure: "the damaged copy stops the engine with its message" });
  const refusal = refusalOf(broken.log);
  const brokenEngine: EngineRun = {
    mode: "live", case: CASE_ASSEMBLY_WITNESS, busy: broken.busy,
    responds: ["damaged copy"], runKey: brk.id,
  };
  const [showLog, setShowLog] = useState(false);

  //  From the assembly list: open the file and bring the figure into view.
  const pick = (path: string): void => {
    setSelected(path);
    if (typeof document !== "undefined")
      document.getElementById(narrow ? "case-assembly-card" : "case-assembly-files")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const choose = (path: string): void => {
    if (narrow) pick(path); else setSelected(path);
  };

  // ---- the figure: the tree and the selected file -----------------------------
  const figure = (
    <Box id="case-assembly-files" data-lesson-panel="files of the case" px="sm" py="sm" style={CARD}>
      <Text size="xs" c="dimmed" fw={700} mb={4}>Files of flash01</Text>
      <Box mb={8}>
        <OriginMark of="assumption" assumed="the files of the witness case, as its author declared them" />
      </Box>
      {raw ? (
        <Box style={{ display: "grid", gap: 16,
          gridTemplateColumns: narrow ? "1fr" : "minmax(200px, 250px) 1fr" }}>
          <Box><FileTree selected={selected} onSelect={choose} /></Box>
          <Box id="case-assembly-card" style={{ minWidth: 0 }}>
            <FileCard role={role} text={raw[role.path]} />
          </Box>
        </Box>
      ) : (
        <Alert color="red" title="Witness case absent">
          tutorials/{CASE_ASSEMBLY_WITNESS} is absent from this build, so the files cannot be shown.
        </Alert>
      )}
    </Box>
  );

  // ---- section 1: layout --------------------------------------------------------
  const folderRows = raw
    ? (["root", "system", "constant", "0"] as const).map((f) => {
      const files = Object.keys(raw).filter((k) =>
        f === "root" ? !k.includes("/") : k.startsWith(`${f}/`));
      return [f === "root" ? "case root" : `${f}/`,
        f === "root" ? "the case's own files" : QUESTION[f],
        files.length, files.map((x) => x.split("/").pop()).join(", ")] as const;
    }) : [];
  const example1 = (
    <Example n={1} title="Files of flash01 by folder">
      <Grid head={["folder", "answers", "files", "names"]} minWidth={420}
        rows={folderRows.map((r) => [r[0], r[1], r[2], <Mono key="n">{r[3]}</Mono>])} />
      <Group gap={6}>
        <OriginMark of="page" arithmetic="the files of the bundled case are listed by folder and counted" />
      </Group>
    </Example>
  );

  // ---- section 2: grammar and units --------------------------------------------
  const quantities = raw ? declaredQuantities(raw) : [];
  const fixed = (x: number): string =>
    x === 0 ? "0" : Math.abs(x) >= 1000 ? x.toFixed(0) : String(Number(x.toPrecision(3)));
  const example2 = (
    <Example n={2} title="Quantities of flash01 as written and as stored">
      <Grid head={["file", "entry", "written", "stored (SI)"]} minWidth={400}
        rows={quantities.map((q) => [<Mono key="f">{q.file}</Mono>, <Mono key="k">{q.key}</Mono>,
          `${q.written} ${q.unit}`, `${fixed(q.si)} ${q.siUnit}`])} />
      <OriginMark of="page"
        arithmetic="x_SI = f_u x with the factor of the unit word (bar: 100 000 Pa; kmol/h: 1/3600 kmol/s); the entries are read from the files" />
    </Example>
  );

  // ---- section 3: order of assembly --------------------------------------------
  const assemblyCard = (
    <Box data-lesson-panel="moves of the assembly" px="sm" py="sm" style={CARD}>
      <Text size="xs" c="dimmed" fw={700} mb={4}>Moves between runCase and the files of a run</Text>
      <Box mb={8}><OriginMark of="page" arithmetic="the moves are listed in the order of the engine's source, each with the function that performs it" /></Box>
      <Stack gap={6}>
        {ASSEMBLY.map((m, i) => (
          <Group key={i} gap={8} wrap="nowrap" align="flex-start">
            <Text size="xs" ff="monospace" c="dimmed" w={18} style={{ flexShrink: 0 }}>{i + 1}</Text>
            <Box style={{ minWidth: 0 }}>
              <Text size="sm"><Prose text={m.what} /></Text>
              <Box>
                {m.reads && (
                  <UnstyledButton onClick={() => pick(m.reads!)}
                    aria-label={`file ${m.reads}`}
                    style={{ display: "inline", marginRight: 10 }}>
                    <Mono c="accent">{m.reads}</Mono>
                  </UnstyledButton>
                )}
                <Mono c="dimmed">{citeText(CITES[m.cite])}</Mono>
              </Box>
            </Box>
          </Group>
        ))}
      </Stack>
    </Box>
  );
  const example3 = (
    <Example n={3} title="Lines the engine printed about its own assembly">
      {authored.busy && (
        <Group gap={6}><Loader size="xs" />
          <Text size="xs" c="dimmed">flash01 is running</Text></Group>
      )}
      {!authored.busy && authored.err && (
        <Alert color="red" title="The run did not finish"><Text size="sm">{authored.err}</Text></Alert>
      )}
      {narration.length === 0 && !authored.busy && !authored.err ? pending : (
        <Stack gap={8}>
          {narration.map(({ mark, line }) => (
            <Box key={mark.id}>
              <Mono>{line}</Mono>
              <Text size="xs" c="dimmed">
                <Prose text={mark.means} />
                {mark.answers ? <>{": "}<Mono c="dimmed">{mark.answers}</Mono></> : null}
              </Text>
            </Box>
          ))}
        </Stack>
      )}
      <OriginMark of="engine" run={authoredEngine} />
    </Example>
  );

  // ---- section 4: topology and state -------------------------------------------
  const names = raw ? streamsOf(raw) : [];
  const nC = raw ? componentsOf(raw).length : 0;
  const nDeclared = raw ? declaredNumbers(raw["0/feed"] ?? "") : 0;
  const example4 = (
    <Example n={4} title="Streams of the topology against the files of 0/, and the numbers of the feed">
      <Grid head={["stream named by the flowsheetDict", "file in 0/", "numbers declared"]} minWidth={380}
        rows={names.map((n) => [<Mono key="n">{n}</Mono>, raw && raw[`0/${n}`] !== undefined ? "present" : "absent",
          raw && raw[`0/${n}`] !== undefined ? declaredNumbers(raw[`0/${n}`]!) : "-"])} />
      <Text size="sm">
        N<sub>c</sub> = {nC} components are listed, so n<sub>spec</sub> = N<sub>c</sub> + 2 = {nC + 2}; the
        feed declares {nDeclared} numbers.  The two outlet files hold starting values the flash replaces.
      </Text>
      <OriginMark of="page"
        arithmetic="the streams, the components and the declared numbers are read from the text of the files; n_spec = N_c + 2" />
    </Example>
  );

  // ---- section 5: precedence of records ----------------------------------------
  const sources = raw ? recordSources(raw) : [];
  const precedenceCard = (
    <Box data-lesson-panel="tiers of a record" px="sm" py="sm" style={CARD}>
      <Text size="xs" c="dimmed" fw={700} mb={4}>Tiers read for a component record, highest precedence first</Text>
      <Box mb={8}><OriginMark of="page" arithmetic="the order is that of Database::componentDict" /></Box>
      <Grid head={["tier", "path", "role"]} minWidth={420} rows={[
        ["case", <Mono key="a">constant/components/&lt;name&gt;.dat</Mono>, "used first: a delta over the base (overlayOf), or a full record read alone (variationOf, distinctFrom)"],
        ["standards", <Mono key="b">data/standards/components/&lt;name&gt;.dat</Mono>, "base; frozen catalogue"],
        ["local", <Mono key="c">data/local/components/&lt;name&gt;.dat</Mono>, "unverified proposals, lowest precedence"],
      ]} />
      <Mono c="dimmed">{citeText(CITES.componentStandards)}</Mono>
    </Box>
  );
  const example5 = (
    <Example n={5} title="Tier from which each component of flash01 is read">
      <Grid head={["component", "case file in constant/components/", "tier read", "pinned by the manifest"]} minWidth={460}
        rows={sources.map((r) => [<Mono key="n">{r.name}</Mono>,
          r.tier === "case" ? "present" : "absent", r.tier, r.pinned ? "yes" : "no"])} />
      <OriginMark of="page"
        arithmetic="the tier follows the precedence: a case file present is read over the catalogue, else the catalogue record; the pins are read from constant/propertyManifest" />
    </Example>
  );

  // ---- section 6: files written by a run ---------------------------------------
  const example6 = (
    <Example n={6} title="Files returned by the run of flash01">
      {authored.result ? (
        <>
          <Group gap="xs" wrap="wrap">
            <Badge variant="light" color="teal" tt="none">converged</Badge>
            {typeof vOverF === "number" && (
              <Badge variant="light" tt="none">flash01: V/F = {vOverF.toFixed(4)}</Badge>
            )}
          </Group>
          <Grid head={["folder", "files"]} minWidth={300}
            rows={written.map((g) => [g.folder === "." ? "case root" : `${g.folder}/`,
              <Mono key="f">{g.files.map((f) => (g.folder === "." ? f : f.slice(g.folder.length + 1))).join(", ")}</Mono>])} />
          {!written.some((g) => g.folder === "design") && (
            <PanelNote>
              No design/ is returned: flash01 declares no system/postDict, so no sizing pass runs and the
              engine writes no specification sheet.
            </PanelNote>
          )}
          <PanelNote>
            The browser returns converged/ and the CSV reports.  A run from a terminal leaves the same
            files on disk, with the spreadsheet the controlDict asks for (reports/report.ods) and the log
            runCase saves (log.choupoSolve).
          </PanelNote>
          <Box>
            <Button size="xs" variant="default" onClick={() => setShowLog((v) => !v)}>
              {showLog ? "Hide" : "Show"} the log of this run
            </Button>
            {showLog && (
              <Box mt={6}><FileText text={authored.result?.log ?? authored.log ?? ""} /></Box>
            )}
          </Box>
          <OriginMark of="engine" run={authoredEngine} />
        </>
      ) : pending}
    </Example>
  );

  // ---- section 7: damaged copies -------------------------------------------------
  const breakCard = (
    <Box data-lesson-panel="damaged copies" px="sm" py="sm" style={CARD}>
      <Text size="xs" c="dimmed" fw={700} mb={4}>Damaged copy of flash01</Text>
      <Box mb={8}>
        <OriginMark of="engine" run={brokenEngine} />
      </Box>
      <Group gap="xs" wrap="wrap">
        {BREAKS.map((b) => (
          <Button key={b.id} size="xs" variant={b.id === brk.id ? "filled" : "default"}
            color={b.id === brk.id ? "red" : undefined}
            onClick={() => setBreakId(b.id)}>
            {b.label}
          </Button>
        ))}
      </Group>
      <PanelNote>The copy lives in the memory of the page; the case itself is never changed.</PanelNote>
    </Box>
  );
  const example7 = (
    <Example n={7} title="Message of the engine on the selected copy">
      <BreakView brk={brk} busy={broken.busy} refusal={refusal}
        ran={broken.result !== null} err={broken.err} />
      <OriginMark of="engine" run={brokenEngine} />
    </Example>
  );

  // ---- the chapter: one section per subject --------------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => CASE_ASSEMBLY_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "layout", title: titleOf(1), pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    section("grammar", 2, bench(example2)),
    section("order-of-assembly", 3, bench(assemblyCard),
      bench(<ReadingOrderFigure mark={<OriginMark of="page" arithmetic="each file is set against the moves that open it, and each damaged copy against the move whose function throws its message" />} />),
      bench(example3)),
    section("topology-and-state", 4, bench(example4)),
    section("precedence-of-records", 5, bench(precedenceCard),
      bench(<RecordFigure mark={<OriginMark of="page" arithmetic="the entries of the case file and of the catalogue record are listed and compared; the file each one is taken from follows the declaration of the case file" />} />),
      bench(example5)),
    section("files-written", 6, bench(example6)),
    section("damaged-copies", 7, bench(breakCard), bench(example7)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Assembly of a case from its dictionaries",
    question: CASE_ASSEMBLY_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {raw
            ? <>The bundled flash01 holds {Object.keys(raw).length} files in {FOLDERS.length} folders; its
              feed declares {nDeclared} numbers for {nC} components.</>
            : <>The witness case is absent from this build.</>}
        </Text>
        <OriginMark of="page" arithmetic="the files of the bundled case are counted; the numbers of 0/feed are read from its text" />
      </Group>
    ),
    steps: CASE_ASSEMBLY_STEPS, quiz: CASE_ASSEMBLY_QUIZ, limits: CASE_ASSEMBLY_LIMITS,
    blocks,
  };
  return <LessonDocument tool="case-assembly" doc={doc} />;
}

function BreakView({ brk, busy, refusal, ran, err }: {
  brk: CaseBreak; busy: boolean; refusal: string | null; ran: boolean;
  err: string | null;
}): JSX.Element {
  const d = breakDiff(brk);
  return (
    <Stack gap={10}>
      <Box px="sm" py={6} style={CARD}>
        <Text size="xs" c="dimmed" fw={700} mb={4}>
          Edit in the copy of <Mono c="dimmed">{d.file}</Mono>
        </Text>
        {d.kept.map((l) => (
          <Box key={` ${l}`}><Mono c="dimmed">{"  "}{l}</Mono></Box>
        ))}
        {d.removed.map((l) => (
          <Box key={`-${l}`}><Mono c="red">- {l}</Mono></Box>
        ))}
        {d.added.map((l) => (
          <Box key={`+${l}`}><Mono c="teal">+ {l}</Mono></Box>
        ))}
      </Box>
      <Text size="sm">
        <Text span fw={600}>Rule: </Text><Prose text={brk.rule} />
      </Text>
      <Text size="sm">
        <Text span fw={600}>Stop: </Text>{brk.stopsAt}, at{" "}
        <Mono>{citeText(CITES[brk.site])}</Mono>.
      </Text>
      {busy && (
        <Group gap={6}><Loader size="xs" />
          <Text size="xs" c="dimmed">the damaged copy is running</Text></Group>
      )}
      {!busy && refusal && (
        <Alert color="red" title="Message of the engine on the damaged case">
          <Text size="xs" ff="monospace"
            style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {refusal}
          </Text>
        </Alert>
      )}
      {!busy && !refusal && ran && (
        <Alert color="yellow" title="The engine ran this copy to the end">
          <Text size="sm">
            The damaged case ran to the end, which contradicts the rule stated above; the chapter is
            then in error and the case is to be reported.
          </Text>
        </Alert>
      )}
      {!busy && !refusal && !ran && err && (
        <Alert color="orange" title="The run did not finish">
          <Text size="sm">{err}</Text>
        </Alert>
      )}
    </Stack>
  );
}
