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
  RunLogTool -- the run log, as a handbook chapter (C535; first version
  DEV.md 4c C54).

  One viewer carries it: a log viewer over a REAL run of one of eight
  witnesses, made by the browser engine on an in-memory copy
  (methodRun.useCaseFilesRun).  Every line is coloured by the kind
  runLog.classifyLog gives it, from the markers the engine prints and
  nothing else; a selection describes the line and names the engine
  function that printed it.  Above the log, the quantities read at the end
  of a run are lifted out of the same log.

  The worked examples (Examples 1-4) are read from further runs of
  witnesses, made by the engine on mount; no engine number is typed in the
  chapter.  The buttons under each section load the run that section
  describes and select the line it means.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert, Badge, Box, Button, Group, Loader, SegmentedControl, Stack, Table,
  Text, Title, UnstyledButton,
} from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc } from "./lessonDocument.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { PanelNote } from "./knobPanel.js";
import {
  CITES, EXIT_MEANING, KINDS, KIND_ORDER, RUNS, VERBOSITY, VERBOSITY_LEVELS,
  blockLines, citeText, classifyLog, exitCodeOf, fiveNumbersOf, kindCounts,
  newtonRows, refusalOf, witnessRaw, type LogKind, type LogLine, type RunId, type Verbosity,
} from "./runLog.js";
import {
  RUN_LOG_LIMITS, RUN_LOG_OPENING, RUN_LOG_QUIZ, RUN_LOG_STEPS,
} from "./runLogLesson.js";
import { PassesFigure, StripFigure } from "./RunLogFigures.js";
import { useCaseFilesRun } from "../../case/methodRun.js";
import { filesToCaseFiles } from "../../cases/tutorials.js";
import { OriginMark } from "./origin.js";

const GRID = "var(--mantine-color-default-border)";
const ACCENT = "var(--mantine-color-accent-5)";
const SELECTED = "light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-5))";

type Kind = LogKind | "unclassified";

const colorOf = (k: Kind): string =>
  k === "unclassified" ? "var(--mantine-color-pink-6)"
    : `var(--mantine-color-${KINDS[k].color}-6)`;
const labelOf = (k: Kind): string =>
  k === "unclassified" ? "unclassified" : KINDS[k].label;

/** Monospace text that wraps rather than widening the page at 390 px. */
function Mono({ children, c }: { children: React.ReactNode; c?: string }):
  JSX.Element {
  return (
    <Text span ff="monospace" size="xs" c={c}
      style={{ overflowWrap: "anywhere", lineHeight: 1.45 }}>{children}</Text>
  );
}

/** Prose in which a `backticked` span is something the log or a file says. */
function Prose({ text }: { text: string }): JSX.Element {
  return (
    <>
      {text.split("`").map((part, i) => (i % 2 === 1
        ? <Text key={i} span ff="monospace" fz="0.92em">{part}</Text>
        : <span key={i}>{part}</span>))}
    </>
  );
}

/** The line as the Log tab shows it: the engine's stderr keeps the
 *  worker's prefix, because that is what the reader sees there. */
const shown = (l: LogLine): string =>
  l.stream === "err" ? `[stderr] ${l.text}` : l.text;

// ---- One line, and the card that explains it ---------------------------------

function LineRow({ line, selected, onPick }: {
  line: LogLine; selected: boolean; onPick: (n: number) => void;
}): JSX.Element {
  if (line.blank) return <Box style={{ height: "0.7em" }} />;
  const k = line.kind as Kind;
  return (
    <UnstyledButton data-line={line.n} onClick={() => onPick(line.n)}
      aria-pressed={selected}
      aria-label={`line ${line.n}, ${labelOf(k)}`}
      style={{ display: "flex", width: "100%", gap: 6, padding: "0 6px 0 4px",
        borderLeft: `4px solid ${colorOf(k)}`,
        background: selected ? SELECTED : undefined,
        outline: selected ? `1px solid ${ACCENT}` : undefined }}>
      <Text span ff="monospace" c="dimmed" ta="right"
        style={{ fontSize: 10.5, lineHeight: 1.5, minWidth: 26, flexShrink: 0 }}>
        {line.n}
      </Text>
      <Text span ff="monospace"
        c={line.stream === "app" ? "dimmed" : undefined}
        style={{ fontSize: "var(--run-log-font, 11px)", lineHeight: 1.5,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere", minWidth: 0, flex: 1 }}>
        {shown(line)}
      </Text>
    </UnstyledButton>
  );
}

function KindBadge({ k }: { k: Kind }): JSX.Element {
  return (
    <Badge size="sm" variant="light"
      color={k === "unclassified" ? "pink" : KINDS[k].color}>
      {labelOf(k)}
    </Badge>
  );
}

function LineCard({ line, lines, onPick }: {
  line: LogLine | null; lines: readonly LogLine[]; onPick: (n: number) => void;
}): JSX.Element {
  if (!line)
    return (
      <Text size="sm" c="dimmed">
        A line selected in the log is described here: its kind, the basis of
        the classification, its meaning and the engine function that printed
        it.
      </Text>
    );
  const k = line.kind as Kind;
  const m = line.marker;
  const from = line.from !== null ? lines.find((l) => l.n === line.from) : null;
  return (
    <Stack gap={8} style={{ minWidth: 0 }}>
      <Group gap={8} wrap="wrap">
        <Text size="sm" fw={600}>Line {line.n}</Text>
        <KindBadge k={k} />
        <Badge size="sm" variant="outline" color="gray">
          {line.stream === "err" ? "standard error"
            : line.stream === "app" ? "this app" : "standard output"}
        </Badge>
      </Group>
      <Box px="sm" py={4} style={{ border: `1px solid ${GRID}`, borderRadius: 4 }}>
        <Mono>{shown(line)}</Mono>
      </Box>
      <Box>
        <Text size="xs" c="dimmed" fw={700} tt="uppercase">basis of the classification</Text>
        <Text size="sm" mt={2}>
          {line.via === "marker" && m && (
            <>Marker: the line opens with{" "}
              <Mono>{m.startsWith ?? m.looksLike}</Mono>, printed by the
              {line.stream === "app" ? " app" : " engine"} at{" "}
              <Mono>{citeText(CITES[m.cite])}</Mono>.</>
          )}
          {line.via === "block" && m && from && (
            <>Block member: the line lies inside the block opened at{" "}
              <UnstyledButton onClick={() => onPick(from.n)}
                style={{ display: "inline" }}>
                <Mono c="accent">line {from.n}</Mono></UnstyledButton>{" "}
              (<Mono>{from.text.trim()}</Mono>), whose opener is printed at{" "}
              <Mono>{citeText(CITES[m.cite])}</Mono>.</>
          )}
          {line.via === "rule" && m && line.from !== null && (
            <>Rule line: it introduces the block that starts at{" "}
              <UnstyledButton onClick={() => onPick(line.from!)}
                style={{ display: "inline" }}>
                <Mono c="accent">line {line.from}</Mono></UnstyledButton>,
              printed with it at <Mono>{citeText(CITES[m.cite])}</Mono>.</>
          )}
          {line.via === "continuation" && m && from && (
            <>Continuation of the standard-error line{" "}
              <UnstyledButton onClick={() => onPick(from.n)}
                style={{ display: "inline" }}>
                <Mono c="accent">{from.n}</Mono></UnstyledButton>{" "}
              above it, printed at <Mono>{citeText(CITES[m.cite])}</Mono>.</>
          )}
          {k === "unclassified" && (
            <>The line carries no known marker and lies in no block that a
              marker opens.  It is left unclassified; a kind is not inferred
              from its words.</>
          )}
        </Text>
      </Box>
      {m && (
        <Box>
          <Text size="xs" c="dimmed" fw={700} tt="uppercase">meaning</Text>
          <Text size="sm" mt={2}><Prose text={m.means} /></Text>
        </Box>
      )}
      {k !== "unclassified" && (
        <Text size="xs" c="dimmed">
          <Text span fw={600}>{labelOf(k)}: </Text>{KINDS[k].says}.
        </Text>
      )}
      {m?.act && (
        <Alert color={m.failure || k === "refusal" ? "red"
          : k === "divergence" ? "grape" : "orange"}
          title="Handling" p="xs">
          <Text size="sm"><Prose text={m.act} /></Text>
        </Alert>
      )}
    </Stack>
  );
}

// ---- Read the end first -------------------------------------------------------

function EndFirst({ lines, log, onPick, narrow }: {
  lines: readonly LogLine[]; log: string; onPick: (n: number) => void;
  narrow: boolean;
}): JSX.Element {
  const rc = exitCodeOf(log);
  const meaning = rc !== null ? EXIT_MEANING[rc] : undefined;
  const first = (id: string): LogLine | undefined =>
    lines.find((l) => l.via === "marker" && l.marker?.id === id);
  const div = first("divergenceBlock") ?? first("divergenceNone");
  const divBody = div && div.marker?.id === "divergenceBlock"
    ? blockLines(lines, "divergenceBlock").filter((l) =>
      /^\s*(-|requested:|solved:|reason:)/.test(l.text)) : [];
  const cav = first("caveatsBlock") ?? first("caveatsNone");
  const cavItems = cav && cav.marker?.id === "caveatsBlock"
    ? blockLines(lines, "caveatsBlock").filter((l) => /^\s+- /.test(l.text)).length
    : 0;
  const failed = lines.find((l) => l.marker?.failure && l.via === "marker");
  const errLine = first("error");
  const refusal = refusalOf(log);

  const Row = ({ q, children }: { q: string; children: React.ReactNode }) => (
    <Box style={{ display: "grid",
      gridTemplateColumns: narrow ? "1fr" : "minmax(0, 11em) 1fr",
      gap: narrow ? 2 : 10, alignItems: "baseline" }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase">{q}</Text>
      <Box style={{ minWidth: 0 }}>{children}</Box>
    </Box>
  );
  const Jump = ({ l }: { l: LogLine }) => (
    <UnstyledButton onClick={() => onPick(l.n)}
      style={{ display: "inline", textAlign: "left" }}>
      <Mono c="accent">{l.text.trim()}</Mono>
    </UnstyledButton>
  );

  return (
    <Stack gap={6} px="sm" py={8}
      style={{ border: `1px solid ${GRID}`, borderRadius: 4 }}>
      <Text size="xs" c="dimmed" fw={700} tt="uppercase">
        quantities read at the end of this run
      </Text>
      <Row q="exit code">
        {rc === null ? <Text size="sm" c="dimmed">not reported</Text> : (
          <Group gap={8} wrap="wrap">
            <Badge color={rc === 0 ? "teal" : rc === 1 ? "orange" : "red"}>
              {rc}</Badge>
            <Text size="sm">{meaning?.says ?? "not a code the engine documents"}</Text>
            {meaning && <Mono c="dimmed">{citeText(CITES[meaning.cite])}</Mono>}
          </Group>
        )}
      </Row>
      {errLine && (
        <Row q="refusal">
          <UnstyledButton onClick={() => onPick(errLine.n)}
            style={{ display: "block", textAlign: "left" }}>
            <Text size="xs" ff="monospace" c="red"
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
              {refusal}
            </Text>
          </UnstyledButton>
        </Row>
      )}
      {failed && <Row q="convergence failure"><Jump l={failed} /></Row>}
      <Row q="problem solved">
        {div ? (
          <Stack gap={2}>
            <Jump l={div} />
            {divBody.map((l) => <Mono key={l.n}>{l.text.trim()}</Mono>)}
          </Stack>
        ) : <Text size="sm" c="dimmed">not printed: the run stopped before
          the end, so no answer exists to qualify</Text>}
      </Row>
      <Row q="qualification">
        {cav ? (
          <Stack gap={2}>
            <Jump l={cav} />
            {cav.marker?.id === "caveatsBlock" && (
              <Text size="xs" c="dimmed">{cavItems} item(s) in the block</Text>
            )}
          </Stack>
        ) : <Text size="sm" c="dimmed">not printed at verbosity 0, or the
          run stopped before the end</Text>}
      </Row>
    </Stack>
  );
}

// ---- Worked examples: further runs, read live -------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)",
  borderRadius: 6 } as const;

/** A worked example, headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
    </Box>
  );
}

function Rows({ head, rows }: {
  head: readonly string[]; rows: readonly (readonly string[])[];
}): JSX.Element {
  return (
    <Box style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
        <thead>
          <tr>{head.map((h) => (
            <th key={h} style={{ textAlign: "right", padding: "2px 10px",
              fontWeight: 600 }}>{h}</th>))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => (
              <td key={j} style={{ textAlign: j === 0 ? "left" : "right",
                padding: "2px 10px", fontVariantNumeric: "tabular-nums",
                overflowWrap: "anywhere" }}>{c}</td>))}
            </tr>))}
        </tbody>
      </table>
    </Box>
  );
}

/** One more run of a witness at verbosity 3, classified.  Called at a FIXED
 *  count, so the order of the hooks never changes. */
function useWitness(id: RunId) {
  const run = RUNS.find((r) => r.id === id) ?? RUNS[0]!;
  const state = useCaseFilesRun(
    () => filesToCaseFiles(run.case, witnessRaw(run, 3)), `example:${run.id}`,
    "choupoSolve", run.exit !== 0 ? { failure: `the ${run.id} run exits ${run.exit}` } : undefined);
  const log = state.result?.log ?? state.log ?? "";
  const lines = useMemo(() => (log ? classifyLog(log) : []), [log]);
  return { run, state, log, lines };
}
type Witness = ReturnType<typeof useWitness>;

const Waiting = ({ w }: { w: Witness }): JSX.Element | null =>
  w.state.busy ? (
    <Group gap={6}><Loader size="xs" />
      <Text size="xs" c="dimmed">running {w.run.label}…</Text></Group>
  ) : null;

const sci = (v: number, d = 4): string => v.toExponential(d);

// ---- The chapter -------------------------------------------------------------------

/** The buttons under a section: a run, and the marker whose line to select. */
interface Show { readonly run: RunId; readonly marker: string;
  readonly label: string }

const SHOWS: { readonly [step: number]: readonly Show[] } = {
  2: [{ run: "flash", marker: "banner", label: "flash01 header" },
    { run: "recycle", marker: "plan", label: "a [plan] line" }],
  3: [{ run: "flash", marker: "rrNewton", label: "flash01 Newton table" },
    { run: "flash", marker: "flashResult", label: "flash01 verdict" }],
  4: [{ run: "verdict", marker: "fiveNumbers", label: "flash13 five numbers" }],
  5: [{ run: "recycle", marker: "recycleLoop", label: "recycle loop" },
    { run: "recycle", marker: "finalPass", label: "final pass" },
    { run: "capped", marker: "recycleFailed", label: "exit-1 run" }],
  6: [{ run: "flash", marker: "reportMass", label: "flash01 balances" },
    { run: "divergence", marker: "divergenceBlock", label: "a divergence block" },
    { run: "quiet", marker: "caveatsNone", label: "\"none raised\"" }],
  7: [{ run: "flash", marker: "psat", label: "an advisory" },
    { run: "divergence", marker: "divergenceBlock", label: "a divergence" },
    { run: "refused", marker: "error", label: "a refusal" },
    { run: "capped", marker: "recycleFailed", label: "exit 1" }],
};

export function RunLogTool(): JSX.Element {
  const narrow = useNarrowViewport();

  const [runId, setRunId] = useState<RunId>("flash");
  const [verbosity, setVerbosity] = useState<Verbosity>(3);
  const run = RUNS.find((r) => r.id === runId) ?? RUNS[0]!;

  const [buildErr, setBuildErr] = useState<string | null>(null);
  const state = useCaseFilesRun(() => {
    try {
      const f = filesToCaseFiles(run.case, witnessRaw(run, verbosity));
      setBuildErr(null);
      return f;
    } catch (e) {
      setBuildErr(e instanceof Error ? e.message : String(e));
      throw e;
    }
  }, `${run.id}@${verbosity}`, "choupoSolve",
    run.exit !== 0 ? { failure: `the ${run.id} run exits ${run.exit}` } : undefined);

  const log = state.result?.log ?? state.log ?? "";
  const lines = useMemo(() => (log ? classifyLog(log) : []), [log]);
  const counts = useMemo(() => kindCounts(lines), [lines]);

  //  The runs of the worked examples (fixed count, fixed order).
  const exFlash = useWitness("flash");
  const exVerdict = useWitness("verdict");
  const exRecycle = useWitness("recycle");
  const exDivergence = useWitness("divergence");
  const exCapped = useWitness("capped");
  const exRefused = useWitness("refused");

  const [filter, setFilter] = useState<Kind | null>(null);
  //  This app's own lines ([adapter], [worker]) open every browser log and
  //  belong to the app, not to the engine: hidden until asked for, counted
  //  on their chip, and shown again whenever one is selected.
  const [showApp, setShowApp] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  //  A button asks for a line of a run that may not be loaded yet.  The
  //  request waits for THAT run: it is armed when the run starts (busy) and
  //  served when it ends, never answered from the previous run's lines,
  //  which stay on screen during the hook's debounce.
  const [focus, setFocus] = useState<{ marker: string; armed: boolean } | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setSelected(null); setFilter(null); }, [runId, verbosity]);
  useEffect(() => {
    if (!focus) return;
    if (state.busy) {
      if (!focus.armed) setFocus({ ...focus, armed: true });
      return;
    }
    if (!focus.armed || lines.length === 0) return;
    const l = lines.find((x) => x.via === "marker" && x.marker?.id === focus.marker);
    setFocus(null);
    if (l) pickLine(l.n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, state.busy, lines]);

  const scrollToLine = (n: number): void => {
    const box = boxRef.current;
    const el = box?.querySelector(`[data-line="${n}"]`) as HTMLElement | null;
    //  The box is `position: relative`, so a row's offsetTop is measured
    //  from the box itself.
    if (box && el) box.scrollTop = Math.max(0, el.offsetTop - 60);
  };
  const pickLine = (n: number): void => {
    setSelected(n);
    setFilter(null);
    if (lines.find((l) => l.n === n)?.stream === "app") setShowApp(true);
    requestAnimationFrame(() => {
      scrollToLine(n);
      if (narrow) cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  };
  const show = (s: Show): void => {
    if (s.run === runId && verbosity === 3 && !state.busy && lines.length) {
      const l = lines.find((x) => x.via === "marker" && x.marker?.id === s.marker);
      if (l) pickLine(l.n);
    } else {
      setRunId(s.run);
      setVerbosity(3);
      setFocus({ marker: s.marker, armed: false });
    }
    viewerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const visible = filter ? lines.filter((l) => l.kind === filter)
    : lines.filter((l) => showApp || l.stream !== "app");
  const sel = selected !== null ? lines.find((l) => l.n === selected) ?? null : null;
  const engineLines = lines.filter((l) => !l.blank && l.stream !== "app").length;

  const showsFor = (n: number): JSX.Element | null => {
    const list = SHOWS[n];
    if (!list) return null;
    return (
      <Group gap={6} wrap="wrap">
        <Text size="xs" c="dimmed">Lines in the viewer:</Text>
        {list.map((s) => (
          <Button key={`${s.run}-${s.marker}`} size="compact-xs" variant="light"
            onClick={() => show(s)}>{s.label}</Button>
        ))}
      </Group>
    );
  };

  // ---- The figure: the viewer ----------------------------------------------------

  const viewer = (
    <Stack gap="md">
      <Box ref={viewerRef} id="run-log-viewer"
        style={{ borderLeft: `3px solid ${ACCENT}`, paddingLeft: 12,
          scrollMarginTop: 8 }}>
        <Title order={5}>Log of a bundled case, classified line by line</Title>
        <Text size="sm" mt={4}>
          Each run is made on a copy of the case held in memory; the case
          itself is unchanged.  A selection of the run and of the verbosity
          starts a new run.
        </Text>
      </Box>

      <Stack gap={8}>
        <OriginMark of={["engine", "page"]} note="every line is the engine's log of a run in this browser; the kind each line is filed under, and the counts, are this chapter's classification" />
        <Group gap={6} wrap="wrap">
          {RUNS.map((r) => (
            <Button key={r.id} size="compact-sm"
              variant={r.id === runId ? "filled" : "default"}
              color={r.exit === 2 ? "red" : r.exit === 1 ? "orange" : undefined}
              onClick={() => setRunId(r.id)}>
              {r.label}
            </Button>
          ))}
        </Group>
        <Group gap={8} wrap="nowrap" align="center">
          <Text size="xs" c="dimmed">verbosity</Text>
          <SegmentedControl size="xs" value={String(verbosity)}
            onChange={(v) => setVerbosity(Number(v) as Verbosity)}
            data={VERBOSITY_LEVELS.map((v) => ({ value: String(v),
              label: String(v) }))} />
        </Group>
        <Text size="xs" c="dimmed">
          <Mono c="dimmed">tutorials/{run.case}</Mono>: {run.shows}.
        </Text>
      </Stack>

      {buildErr && (
        <Alert color="red" title="The witness case could not be prepared">
          <Text size="sm">{buildErr}</Text>
        </Alert>
      )}
      {state.busy && (
        <Group gap={6}><Loader size="xs" />
          <Text size="xs" c="dimmed">running {run.label}…</Text></Group>
      )}
      {!state.busy && state.err && !log && (
        <Alert color="red" title="The run could not be made">
          <Text size="sm">{state.err}</Text>
        </Alert>
      )}

      {!state.busy && lines.length > 0 && (
        <>
          <EndFirst lines={lines} log={log} onPick={pickLine} narrow={narrow} />

          <Group gap={6} wrap="wrap">
            <Button size="compact-xs" variant={filter === null ? "filled" : "default"}
              onClick={() => setFilter(null)}>engine {engineLines}</Button>
            {([...KIND_ORDER, "unclassified"] as Kind[])
              .filter((k) => k !== "app" && (counts[k] ?? 0) > 0).map((k) => (
                <Button key={k} size="compact-xs"
                  variant={filter === k ? "filled" : "light"}
                  color={k === "unclassified" ? "pink" : KINDS[k].color}
                  onClick={() => setFilter(filter === k ? null : k)}>
                  {labelOf(k)} {counts[k]}
                </Button>
              ))}
            {(counts.app ?? 0) > 0 && (
              <Button size="compact-xs" variant="subtle" color="gray"
                onClick={() => { setFilter(null); setShowApp((v) => !v); }}>
                {showApp ? "hide" : "show"} this app&apos;s {counts.app} lines
              </Button>
            )}
          </Group>

          <Box style={{ display: "grid", gap: 14,
            gridTemplateColumns: narrow ? "1fr" : "minmax(0, 1.8fr) minmax(0, 1fr)" }}>
            <Box ref={boxRef}
              style={{ border: `1px solid ${GRID}`, borderRadius: 4,
                ["--run-log-font" as string]: narrow ? "10px" : "11px",
                maxHeight: narrow ? 460 : 620, overflowY: "auto",
                overflowX: "hidden", position: "relative", padding: "4px 0" }}>
              {visible.map((l) => (
                <LineRow key={l.n} line={l} selected={l.n === selected}
                  onPick={pickLine} />
              ))}
            </Box>
            <Box ref={cardRef} style={{ minWidth: 0, alignSelf: "start",
              position: narrow ? undefined : "sticky", top: 8 }}>
              <LineCard line={sel} lines={lines} onPick={pickLine} />
            </Box>
          </Box>
        </>
      )}
    </Stack>
  );

  const verbosityTable = (
    <Box>
      <OriginMark of="engine" note="line counts measured on runs of flash01, quoted" />
      <Text size="xs" c="dimmed" fw={700} tt="uppercase" mb={4}>
        Lines added by each verbosity level, measured on flash01
      </Text>
      <Table withTableBorder={false} verticalSpacing={4}
        style={{ tableLayout: "fixed", width: "100%" }}>
        <Table.Tbody>
          {VERBOSITY.map((v) => (
            <Table.Tr key={v.level}
              style={{ background: v.level === verbosity ? SELECTED : undefined }}>
              <Table.Td style={{ width: "2.4em", verticalAlign: "top" }}>
                <Text ff="monospace" fw={700} size="sm"
                  c={v.level === verbosity ? "accent" : undefined}>
                  {v.level}</Text>
              </Table.Td>
              <Table.Td style={{ verticalAlign: "top" }}>
                <Text size="sm">{v.level === 0 ? "" : "adds "}{v.adds}</Text>
                {v.cite && <Mono c="dimmed">{citeText(CITES[v.cite])}</Mono>}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <PanelNote>
        On flash01 the standard-error announcements ([psat], [cp], [unmarked])
        are the same at every level, since the verbosity does not govern them.
        The caveat block that repeats them is printed from level 1 up.
      </PanelNote>
    </Box>
  );

  // ---- Worked examples ---------------------------------------------------------

  const rows = newtonRows(exFlash.lines);
  const orders = rows.slice(0, -1).map((r, i) => {
    const a = Math.abs(r.g), b = Math.abs(rows[i + 1]!.g);
    return a > 0 && a !== 1 && b > 0 ? Math.log(b) / Math.log(a) : null;
  });
  const exNewton = (
    <Example n={1} title="Newton iterations of the flash in flash01">
      <OriginMark of={["engine", "page"]} note="the table is the engine's own Rachford-Rice table of the run; the step and the exponents are this chapter's arithmetic on its rows" />
      <Waiting w={exFlash} />
      {rows.length > 0 ? (
        <>
          <Rows head={["row", "V", "g(V)", "g'(V)", "step", "V - g/g'", "ln|g_next| / ln|g|"]}
            rows={rows.map((r, i) => [
              String(r.iter), r.V.toFixed(8), sci(r.g, 5),
              r.dg === null ? "-" : sci(r.dg, 5),
              r.step === null ? "-" : sci(r.step, 5),
              r.dg === null || r.dg === 0 ? "-" : (r.V - r.g / r.dg).toFixed(8),
              orders[i] === null || orders[i] === undefined ? "-" : (orders[i] as number).toFixed(2),
            ])} />
          <Text size="sm">
            The sixth column recomputes the Newton step from the printed g and g&apos;
            of each row; it reproduces the V of the next row, which is the update
            V_(k+1) = V_k - g/g&apos; of this section.  The last column, the ratio of the
            logarithms of successive residuals, estimates the exponent p of
            e_(k+1) = C e_k^p; values near 2 are the quadratic convergence of
            Newton&apos;s method, and the table ends when g(V) is below the flash&apos;s
            tolerance.
          </Text>
        </>
      ) : !exFlash.state.busy && (
        <Text size="sm" c="dimmed">The run printed no Newton table.</Text>
      )}
    </Example>
  );

  const five = fiveNumbersOf(exVerdict.lines);
  const exVerdictCard = (
    <Example n={2} title="Convergence verdict of the reactive flash in flash13">
      <OriginMark of={["engine", "page"]} note="the five numbers and the criterion are printed by the engine in this run; the quotient is this chapter's arithmetic" />
      <Waiting w={exVerdict} />
      {five ? (
        <>
          <Rows head={["quantity", "initial", "final"]}
            rows={[
              ["raw residual |r|1", sci(five.rawInitial), sci(five.rawFinal)],
              ["normalized residual", sci(five.normInitial), sci(five.normFinal)],
            ]} />
          <Text size="sm">
            Printed reduction normFinal / normInitial = {sci(five.reduction)}; the
            quotient of the two normalized values above is{" "}
            {sci(five.normFinal / five.normInitial)}.  The block names the criterion
            that decided: <Mono>{five.criterion}</Mono>.  The raw residual of the
            reactive flash is a sum in mixed units and is not compared with the
            tolerance; the normalized residual is.
          </Text>
        </>
      ) : !exVerdict.state.busy && (
        <Text size="sm" c="dimmed">The run printed no five-number verdict.</Text>
      )}
    </Example>
  );

  const evt = (w: Witness, id: string, nth = 0) =>
    w.lines.filter((l) => l.via === "marker" && l.marker?.id === id)[nth];
  const planL = evt(exRecycle, "plan");
  const loopL = evt(exRecycle, "recycleLoop");
  const convL = evt(exRecycle, "recycleConverged");
  const passL = evt(exRecycle, "finalPass");
  const unitBanners = exRecycle.lines.filter(
    (l) => l.via === "marker" && l.marker?.id === "unitBanner");
  const before = passL ? unitBanners.filter((l) => l.n < passL.n).length : 0;
  const after = passL ? unitBanners.filter((l) => l.n > passL.n).length : 0;
  const events: [string, typeof planL][] = [
    ["plan", planL], ["recycle loop opens", loopL],
    ["recycle verdict", convL], ["final pass opens", passL]];
  const exRecycleCard = (
    <Example n={3} title="Order of the log of the recycle in process03">
      <OriginMark of={["engine", "page"]} note="the lines and their numbers are the engine's log of this run; the counts of unit banners are this chapter's classification" />
      <Waiting w={exRecycle} />
      {exRecycle.lines.length > 0 && (
        <>
          <Rows head={["event", "line", "text"]}
            rows={events.map(([name, l]) => [name, l ? String(l.n) : "-",
              l ? l.text.trim().slice(0, 160) : "not printed"])} />
          <Text size="sm">
            The recycle verdict stands at line {convL?.n ?? "-"}, before the final pass at
            line {passL?.n ?? "-"}.  Unit banners printed before the final pass: {before};
            after it: {after}.  During the loop the units run quietly, and the unit
            blocks of the log belong to the pass at the converged tear.
          </Text>
        </>
      )}
    </Example>
  );

  const divBody = exDivergence.lines.length
    ? blockLines(exDivergence.lines, "divergenceBlock")
      .filter((l) => /^\s*(-|requested:|solved:|reason:)/.test(l.text)) : [];
  const failLine = exCapped.lines.find((l) => l.via === "marker" && l.marker?.failure);
  const outcomes: [string, Witness, string][] = [
    ["flash01", exFlash, "answer printed"],
    ["process03, one iteration", exCapped,
      failLine ? failLine.text.trim().slice(0, 110) : "-"],
    ["flash01, misspelt model", exRefused,
      exRefused.log ? (refusalOf(exRefused.log) ?? "-").split("\n")[0]!.slice(0, 110) : "-"],
  ];
  const exExit = (
    <Example n={4} title="Exit code and message of three runs">
      <OriginMark of="engine" note="exit codes are the worker's own rc line of each run; the lines are the engine's" />
      <Waiting w={exCapped} /><Waiting w={exRefused} />
      <Rows head={["run", "rc", "meaning", "line"]}
        rows={outcomes.map(([name, w, text]) => {
          const rc = exitCodeOf(w.log);
          return [name, rc === null ? "-" : String(rc),
            rc === null ? "-" : (EXIT_MEANING[rc]?.says ?? "-").split(":")[0]!,
            text];
        })} />
      {divBody.length > 0 && (
        <>
          <Text size="sm">
            The divergence block of shortcut01 (exit {exitCodeOf(exDivergence.log) ?? "-"}):
          </Text>
          <Stack gap={0}>
            {divBody.map((l) => <Mono key={l.n}>{l.text.trim()}</Mono>)}
          </Stack>
        </>
      )}
    </Example>
  );

  const passes = <PassesFigure lines={exRecycle.lines} mark={<OriginMark of={["engine", "page"]} note="the passes and the residuals are the engine's sequence lines of this run; the counts are this chapter's" />} />;
  const strips = (
    <StripFigure runs={[
      { label: "flash01, as shipped", exit: exitCodeOf(exFlash.log), lines: exFlash.lines },
      { label: "process03, as shipped", exit: exitCodeOf(exRecycle.log), lines: exRecycle.lines },
      { label: "process03, one iteration", exit: exitCodeOf(exCapped.log), lines: exCapped.lines },
      { label: "flash01, misspelt model", exit: exitCodeOf(exRefused.log), lines: exRefused.lines },
    ]} mark={<OriginMark of={["engine", "page"]} note="the lines are the engine's logs of the four runs; the kind each line is filed under is this chapter's classification" />} />
  );

  const blocks: LessonBlock[] = [
    { id: "log", title: RUN_LOG_STEPS[0]!.title,
      pieces: [{ kind: "bench", node: viewer }, { kind: "step", n: 1 },
        { kind: "bench", node: verbosityTable }] },
    { id: "header", title: RUN_LOG_STEPS[1]!.title,
      pieces: [{ kind: "step", n: 2 }, { kind: "bench", node: showsFor(2) }] },
    { id: "newton", title: RUN_LOG_STEPS[2]!.title,
      pieces: [{ kind: "step", n: 3 }, { kind: "bench", node: showsFor(3) },
        { kind: "bench", node: exNewton }] },
    { id: "verdict", title: RUN_LOG_STEPS[3]!.title,
      pieces: [{ kind: "step", n: 4 }, { kind: "bench", node: showsFor(4) },
        { kind: "bench", node: exVerdictCard }] },
    { id: "recycle", title: RUN_LOG_STEPS[4]!.title,
      pieces: [{ kind: "step", n: 5 }, { kind: "bench", node: showsFor(5) },
        { kind: "bench", node: passes }, { kind: "bench", node: exRecycleCard }] },
    { id: "end", title: RUN_LOG_STEPS[5]!.title,
      pieces: [{ kind: "step", n: 6 }, { kind: "bench", node: showsFor(6) }] },
    { id: "messages", title: RUN_LOG_STEPS[6]!.title,
      pieces: [{ kind: "step", n: 7 }, { kind: "bench", node: showsFor(7) },
        { kind: "bench", node: strips }, { kind: "bench", node: exExit }] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "The run log",
    question: RUN_LOG_OPENING,
    steps: RUN_LOG_STEPS,
    quiz: RUN_LOG_QUIZ,
    limits: RUN_LOG_LIMITS,
    blocks,
  };
  return <LessonDocument tool="run-log" doc={doc} />;
}
