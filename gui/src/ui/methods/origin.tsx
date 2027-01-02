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
  origin -- the ORIGIN MARK every EduTool result panel carries, and the one
  legend the tool frame draws above every tool (DEV.md 4c C112, points 15
  and 18; the five words and their meanings live in originKinds.ts).

  A mark is a small row at the head of a result panel: the word "origin", one
  dotted badge per origin the panel's numbers have, and an optional short
  note (which witness ran, which source was read).  It is a WORD and a
  colour, never a colour alone.  Its meaning is printed in the legend, so
  the tooltip on a badge repeats what is already visible -- hover is never
  load-bearing (gui-credo §9).

  WHY A PANEL AND NOT EVERY VALUE.  The commander's ruling: a mark per value,
  or per panel where every value shares one, and no per-value provenance
  sheet.  Most panels on these pages are homogeneous -- a plot the engine
  drew, a table of the page's closed form -- so one mark covers them; where a
  panel mixes origins (an engine star on a closed-form fan), the mark names
  both and the legend of the plot says which trace is which.

  `data-origin` carries the kinds as a space-separated list, for the browser
  harness and for anyone auditing the page from its DOM.
\*---------------------------------------------------------------------------*/

import { createContext, useContext, useEffect, useState } from "react";
import { Badge, Box, Group, Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import { useNarrowViewport } from "./methodsChrome.js";

import {
  ORIGIN_COLOR, ORIGIN_KINDS, ORIGIN_MEANING, ORIGIN_WORDS,
  type EngineRun, type OriginKind, type OriginWordsMode,
} from "./originKinds.js";

export { ORIGIN_KINDS, type OriginKind } from "./originKinds.js";
export type { EngineRun, OriginWordsMode } from "./originKinds.js";

/** Which words the marks speak (C535 S3).  The default, "kinds", is today's
 *  rendering byte for byte; MethodsWorkspace provides "words" for the
 *  families on STUDENT_WORDS_FAMILIES. */
const OriginWordsContext = createContext<OriginWordsMode>("kinds");
export const OriginWordsProvider = OriginWordsContext.Provider;
export const useOriginWords = (): OriginWordsMode => useContext(OriginWordsContext);

function asList(of: OriginKind | readonly OriginKind[]): readonly OriginKind[] {
  return typeof of === "string" ? [of] : of;
}

function OriginBadge({ kind, text }: { kind: OriginKind; text?: string }): JSX.Element {
  return (
    <Tooltip withArrow multiline w={300} label={`${kind}: ${ORIGIN_MEANING[kind]}`}>
      <Badge size="xs" variant="dot" color={ORIGIN_COLOR[kind]} tt="none"
        style={{ flexShrink: 0 }} aria-label={`origin: ${kind}`}>
        {text ?? kind}
      </Badge>
    </Tooltip>
  );
}

/** The mark at the head of a result panel.  `of` names the origin(s) of the
 *  numbers in that panel; `note` says which witness, which source, which
 *  declared value -- short, it wraps, it is never elided.
 *
 *  The optional props below speak only in "words" mode (a pilot family, see
 *  STUDENT_WORDS_FAMILIES); in "kinds" mode they are ignored and the mark is
 *  today's.  `of` stays the FIRST prop and none is named `origin`
 *  (tests/methodOrigins.test.ts parses `<OriginMark of=`).
 *    run         the engine run: live (a control updates it) or recorded.
 *    arithmetic  the page's arithmetic, written out; opens in place.
 *    assumed     what was assumed ("an efficiency of 75 %").
 *    set         the controls the reader set that this panel responds to. */
export function OriginMark({ of, note, run, arithmetic, assumed, set }: {
  of: OriginKind | readonly OriginKind[];
  note?: React.ReactNode;
  run?: EngineRun;
  arithmetic?: React.ReactNode;
  assumed?: React.ReactNode;
  set?: readonly string[];
}): JSX.Element {
  const kinds = asList(of);
  const words = useOriginWords() === "words";
  const [open, setOpen] = useState(false);
  const [fresh, setFresh] = useState(false);
  const liveKey = run?.mode === "live" ? run.runKey : undefined;
  useEffect(() => {
    if (!words || liveKey === undefined) return undefined;
    setFresh(true);
    const t = setTimeout(() => setFresh(false), 1500);
    return () => clearTimeout(t);
  }, [words, liveKey]);

  const label = (k: OriginKind): string | undefined => {
    if (!words) return undefined;
    const fromSet = kinds.includes("assumption") && (set?.length ?? 0) > 0;
    switch (k) {
      case "engine":
        if (run?.mode === "live") return fromSet ? "computed now by Choupo from the controls" : "computed now by Choupo";
        if (run?.mode === "recorded") return "stored result of case";
        return ORIGIN_WORDS.engine;
      case "page": return arithmetic ? `${ORIGIN_WORDS.page} ${open ? "\u25BE" : "\u25B8"}` : ORIGIN_WORDS.page;
      case "reference": return ORIGIN_WORDS.reference;
      case "assumption":
        if (assumed) return "assumed:";
        if (set && set.length > 0) return "set by the controls:";
        return ORIGIN_WORDS.assumption;
      case "simulation": return ORIGIN_WORDS.simulation;
    }
  };

  const detail: string[] = [];
  if (words && kinds.includes("engine") && run) {
    if (run.mode === "live") {
      detail.push(`case ${run.case}, run in the browser`);
      if (run.responds && run.responds.length > 0) detail.push(`changes with: ${run.responds.join(", ")}`);
      if (run.busy) detail.push("updating\u2026");
    } else {
      //  a stored result of the case itself has no commit of its own to name
      detail.push(!/^[0-9a-f]{7,}/.test(run.commit) ? run.case : `${run.case} (engine ${run.commit})`);
      detail.push(run.chosenBy ?? "does not change with the controls on this page");
    }
  }
  const setText = words && set && set.length > 0 && !kinds.includes("engine") ? set.join(", ") : null;
  const fromSet = words && kinds.includes("engine") && kinds.includes("assumption") && (set?.length ?? 0) > 0
    ? `(${set!.join(", ")})` : null;

  return (
    <Group gap={4} wrap="wrap" align="center" data-origin={kinds.join(" ")}
      data-origin-words={words ? "" : undefined}
      data-origin-fresh={words && fresh ? "" : undefined}
      style={{ minWidth: 0,
        ...(words && fresh ? { outline: "2px solid var(--mantine-color-teal-5)", outlineOffset: 2,
          borderRadius: 4 } : {}) }}>
      <Text size="xs" c="dimmed" tt="uppercase"
        style={{ letterSpacing: 0.5, fontWeight: 600, fontSize: 10 }}>
        origin
      </Text>
      {kinds.map((k) => {
        const t = label(k);
        if (k === "page" && words && arithmetic) {
          return (
            <UnstyledButton key={k} onClick={() => setOpen((o) => !o)} aria-expanded={open}
              data-origin-arithmetic-toggle="">
              <OriginBadge kind={k} text={t} />
            </UnstyledButton>
          );
        }
        if (k === "engine" && fromSet) {
          return (
            <Group key={k} gap={4} wrap="wrap" align="center">
              <OriginBadge kind={k} text={t} />
              <Text size="xs" c="dimmed">{fromSet}</Text>
            </Group>
          );
        }
        if (k === "assumption" && words && (assumed || setText)) {
          return (
            <Group key={k} gap={4} wrap="wrap" align="center">
              <OriginBadge kind={k} text={t} />
              <Text size="xs" style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>
                {assumed ?? setText}
              </Text>
            </Group>
          );
        }
        return <OriginBadge key={k} kind={k} text={t} />;
      })}
      {detail.length > 0 && (
        <Text size="xs" c="dimmed" data-origin-run={run?.mode}
          style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.3, minWidth: 0, flexBasis: "100%" }}>
          {detail.join(" \u00B7 ")}
        </Text>
      )}
      {note && (
        <Text size="xs" c="dimmed"
          style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.3,
            minWidth: 0, flex: "1 1 260px" }}>
          {note}
        </Text>
      )}
      {words && arithmetic && open && (
        <Box data-origin-arithmetic="" style={{ flexBasis: "100%", minWidth: 0 }}>
          <Text size="xs" style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{arithmetic}</Text>
        </Box>
      )}
    </Group>
  );
}

/** The legend, drawn ONCE by the tool frame (MethodsWorkspace) above every
 *  tool: which origins THIS page's numbers have (from its registry entry),
 *  and -- one click away, in visible text -- what each of the five words
 *  means.  Folded by default so it costs one thin row. */
export function OriginLegend({ origins }: {
  origins: readonly OriginKind[];
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const narrow = useNarrowViewport();
  const words = useOriginWords() === "words";
  const wordOf = (k: OriginKind): string | undefined => {
    if (!words) return undefined;
    return k === "engine" ? "computed by Choupo" : ORIGIN_WORDS[k];
  };
  return (
    <Box px={12} pb={4} style={{ flexShrink: 0 }} data-origin-legend="">
      <Group gap={4} wrap="wrap" align="center">
        {narrow ? null : origins.length > 0 ? (
          <>
            <Text size="xs" c="dimmed">
              {words ? "On this page:" : "The numbers on this page come from:"}
            </Text>
            {origins.map((k) => <OriginBadge key={k} kind={k} text={wordOf(k)} />)}
          </>
        ) : (
          <Text size="xs" c="dimmed">
            This page computes and quotes no result: its symbols and
            constants are definitions, cited where they are made.
          </Text>
        )}
        <UnstyledButton onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          style={{ fontSize: "var(--mantine-font-size-xs)",
            color: "var(--mantine-color-anchor)", textDecoration: "underline" }}>
          {open ? "hide what the origins mean" : "what the origins mean"}
        </UnstyledButton>
      </Group>
      {open && (
        <Stack gap={2} mt={4}>
          {ORIGIN_KINDS.map((k) => (
            <Group key={k} gap={6} wrap="nowrap" align="flex-start">
              <Box style={{ flexShrink: 0, width: words ? 150 : 88 }}><OriginBadge kind={k} text={wordOf(k)} /></Box>
              <Text size="xs" style={{ whiteSpace: "normal", overflowWrap: "anywhere",
                lineHeight: 1.3, minWidth: 0 }}>
                {ORIGIN_MEANING[k]}.
              </Text>
            </Group>
          ))}
          <Text size="xs" c="dimmed" style={{ lineHeight: 1.3 }}>
            Each result panel carries its own mark.  A number quoted inside a
            derivation's prose names its source in the sentence that quotes it.
          </Text>
        </Stack>
      )}
    </Box>
  );
}
