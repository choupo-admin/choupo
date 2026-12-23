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
  ConceptLink -- a word of lesson prose that is explained in another chapter
  (C719 S2; docs/design/c719-concept-links.md, decision D3).

  C719 S5 (decision of the architect, 2026-12-15, external review adopted): under
  "Explained in ..." the card shows the first sentence of the home section's body
  that NAMES the concept, extracted at run time from the very text the section
  prints (`definingSentenceOf`),
  never a text written apart: one explanation, one home.  The footer carries
  "How these links work", which opens the EduTools Guide at its section.

  The link is a button with a dotted underline (dotted = "explained in another
  chapter"; solid = leaves the application).  A tap opens a CARD, never the
  jump: the card names the concept, says "explained in <chapter> > <section>"
  and offers "Open the section".  Its only definition is that sentence,
  read from the section itself.  Enter opens the card,
  Escape closes it; the card traps focus so a second Enter opens the section.

  The jump pushes the origin (tool, chapter in view, scroll offsets) on the
  return stack of registry.ts; the line `ReturnLine` under the tool's header
  pops it, reopens the origin and restores the scroll.  The browser's Back
  button is not wired (slice S6).

  The concept index imports every lesson module, so it is loaded on the first
  tap, never with the page.  In a pop-out tab or an embedded frame there is no
  other chapter to open: the action is a plain anchor to the full address.
\*---------------------------------------------------------------------------*/

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Anchor, Box, Button, Group, Popover, Text } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";

import { CHAPTER_SELECTOR, chapterOf } from "./chapters.js";
import type { ConceptEntry } from "./conceptIndex.js";
import {
  METHOD_TOOLS, getActiveMethodTool, openMethodToolAt, openMethodToolWithReturn, popMethodReturn,
  useMethodReturn, requestConceptBack, setConceptBackHook, type MethodReturn, type MethodToolId,
} from "./registry.js";
import { useNarrowViewport } from "./methodsChrome.js";
import { definingSentenceOf } from "./lessonTex.js";
import { TexText } from "./lessonStep.js";
import { guideUrl, openGuide } from "../../help/guideLinks.js";

/** The one place a "How these links work" link points: the section of the
 *  EduTools Guide that explains the links (`\label{sec:edu-concept-links}`). */
export const CONCEPT_GUIDE_ANCHOR = "sec:edu-concept-links";

/** The footer link of the card and of the home's "Concepts" list. */
export function ConceptGuideLink(): JSX.Element {
  return (
    <Anchor component="button" type="button" size="xs" data-concept-guide=""
      onClick={() => openGuide(guideUrl("eduToolsGuide", CONCEPT_GUIDE_ANCHOR))}>
      How these links work
    </Anchor>
  );
}

// ---- Scroll offsets (pure, testable on plain objects) ----------------------

/** What the scroll helpers need of an element: a tree and a scroll offset. */
export interface ScrollNode {
  scrollTop: number;
  readonly parentElement: ScrollNode | null;
  readonly children: ArrayLike<ScrollNode>;
}

const indexIn = (parent: ScrollNode, child: ScrollNode): number =>
  Array.prototype.indexOf.call(parent.children, child);

/** The nearest ancestor of `el`, up to `root`, for which `isScroller` holds,
 *  as the child indices that lead to it from `root`; null when none. */
export function scrollerPathOf(
  root: ScrollNode, el: ScrollNode, isScroller: (n: ScrollNode) => boolean,
): { path: number[]; scrollTop: number } | null {
  for (let n: ScrollNode | null = el.parentElement; n; n = n.parentElement) {
    if (isScroller(n)) {
      const path: number[] = [];
      for (let c: ScrollNode = n; c !== root; c = c.parentElement!) {
        if (!c.parentElement) return null;
        path.unshift(indexIn(c.parentElement, c));
      }
      return { path, scrollTop: n.scrollTop };
    }
    if (n === root) break;
  }
  return null;
}

/** Walk `path` from `root`; the element it reaches, or null. */
export function nodeAtPath(root: ScrollNode, path: readonly number[]): ScrollNode | null {
  let n: ScrollNode = root;
  for (const i of path) {
    const next = n.children[i];
    if (!next) return null;
    n = next;
  }
  return n;
}

/** Put the scroll offset back.  True when the scroller was found. */
export function restoreScrollAt(root: ScrollNode, r: Pick<MethodReturn, "scrollerPath" | "scrollTop">): boolean {
  const n = nodeAtPath(root, r.scrollerPath);
  if (!n) return false;
  n.scrollTop = r.scrollTop;
  return true;
}

const domIsScroller = (n: ScrollNode): boolean => {
  const e = n as unknown as HTMLElement;
  if (!(e.scrollHeight > e.clientHeight + 1)) return false;
  return /(auto|scroll)/.test(getComputedStyle(e).overflowY);
};

/** Where the reader is: tool, the last chapter heading above `el`, the scroller. */
export function captureOrigin(el: HTMLElement): MethodReturn | null {
  const tool = getActiveMethodTool();
  const root = el.closest<HTMLElement>("[data-method-tool]");
  if (!tool || !root) return null;
  const top = el.getBoundingClientRect().top;
  let at: ReturnType<typeof chapterOf> = null;
  for (const h of root.querySelectorAll(CHAPTER_SELECTOR)) {
    if (h.getBoundingClientRect().top <= top + 1) at = chapterOf(h) ?? at;
  }
  const label = METHOD_TOOLS.find((t) => t.id === tool)?.label ?? tool;
  const sc = scrollerPathOf(root as unknown as ScrollNode, el as unknown as ScrollNode, domIsScroller);
  return {
    tool, toolLabel: label, key: at ? at.key : null, title: at ? at.title : label,
    scrollTop: sc?.scrollTop ?? 0, scrollerPath: sc?.path ?? [],
  };
}

/** Restore the scroll of an origin once its page exists (a lazy tool arrives late). */
function restoreWhenReady(r: MethodReturn): void {
  if (typeof document === "undefined") return;
  let done = false;
  for (const ms of [0, 60, 200, 500, 1200, 2500]) {
    setTimeout(() => {
      if (done && ms > 0) { /* settle: a late image or plot may have moved it */ }
      const root = document.querySelector(`[data-method-tool="${r.tool}"]`);
      if (root && restoreScrollAt(root as unknown as ScrollNode, r)) done = true;
    }, ms);
  }
}

/** One "Back to ..." tap: pop the origin, reopen it, restore the scroll. */
export function goBack(): void {
  // With a browser entry outstanding, go back THROUGH the history: the popstate
  // handler then calls `popOrigin`, so the line and the Back button consume the
  // same entry.  Without one (isolated page, blocked history) pop directly.
  if (requestConceptBack()) return;
  popOrigin();
}

function popOrigin(): void {
  const r = popMethodReturn();
  if (r) restoreWhenReady(r);
}

setConceptBackHook(popOrigin);

/** Jump to a section of another chapter, remembering where the reader was. */
export function jumpWithReturn(from: HTMLElement | null, tool: MethodToolId, key: string | null): void {
  const origin = from ? captureOrigin(from) : null;
  // No page to return to (rendered outside a tool page): a plain jump.
  if (origin) openMethodToolWithReturn(origin, tool, key);
  else openMethodToolAt(tool, key);
}

// ---- The link and the card -------------------------------------------------

export const isIsolatedPage = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return new URLSearchParams(window.location.search).has("key") || window.self !== window.top;
  } catch { return true; }
};

/** The full address of a concept's section, for an isolated page. */
export const conceptHref = (e: Pick<ConceptEntry, "tool" | "key">): string => {
  const q = new URLSearchParams({ workspace: "methods", tool: e.tool });
  if (e.key) q.set("step", e.key);
  return `?${q.toString()}`;
};

type Resolved = ConceptEntry | "unknown" | null;

/** The body of the card: the concept, where it is explained, the one action. */
export function ConceptCardBody({ entry, onOpen, isolated }: {
  entry: ConceptEntry; onOpen: () => void; isolated: boolean;
}): JSX.Element {
  const sentence = definingSentenceOf(entry.body, [entry.name, ...entry.terms]);
  return (
    <Box data-concept-card={entry.id}>
      <Text size="sm" fw={700}>{entry.name}</Text>
      <Text size="xs" c="dimmed" mt={2}>
        Explained in {entry.toolLabel} &gt; {entry.title}
      </Text>
      {sentence !== "" && (
        <Text size="sm" mt={6} data-concept-definition="">
          <TexText text={sentence} />
        </Text>
      )}
      {isolated ? (
        <Button component="a" href={conceptHref(entry)} target="_blank" rel="noopener noreferrer"
          size="xs" mt={8} fullWidth data-concept-open="">
          Open the section
        </Button>
      ) : (
        <Button size="xs" mt={8} fullWidth onClick={onOpen} data-concept-open="">
          Open the section
        </Button>
      )}
      <Box mt={8} style={{ textAlign: "right" }}><ConceptGuideLink /></Box>
    </Box>
  );
}

export function ConceptLink({ id, children }: { id: string; children?: ReactNode }): JSX.Element {
  const [opened, setOpened] = useState(false);
  const [entry, setEntry] = useState<Resolved>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const shown = children ?? id.replace(/-/g, " ");

  useEffect(() => {
    if (!opened || entry) return;
    let live = true;
    void import("./conceptIndex.js").then((m) => {
      if (live) setEntry(m.conceptIndex().byId.get(id) ?? "unknown");
    });
    return () => { live = false; };
  }, [opened, entry, id]);

  // Esc closes the card and nothing else: the application's own Esc (close the
  // workspace, AppShell) listens on the window, so the card takes the key first.
  useEffect(() => {
    if (!opened) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.stopPropagation();
      setOpened(false);
      ref.current?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [opened]);

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-start" withArrow shadow="md"
      width="min(320px, calc(100vw - 32px))" withinPortal trapFocus closeOnEscape returnFocus>
      <Popover.Target>
        {/* inline-block: one or two words stay in one box (a link broken across two lines is tapped through at its centre; checkGui 2026-12-05) */}
        <button ref={ref} type="button" data-concept-link={id}
          aria-haspopup="dialog" aria-expanded={opened}
          onClick={() => setOpened((o) => !o)}
          style={{
            display: "inline-block", font: "inherit", color: "inherit", background: "none",
            border: 0, padding: 0, margin: 0, cursor: "pointer", textAlign: "inherit",
            textDecoration: "underline dotted", textDecorationColor: "var(--mantine-color-accent-5)",
            textUnderlineOffset: 3, textDecorationThickness: 1.5,
          }}>
          {shown}
        </button>
      </Popover.Target>
      <Popover.Dropdown p="sm" role="dialog" data-concept-dialog="" aria-label="where this concept is explained">
        {entry === null && <Text size="xs" c="dimmed">…</Text>}
        {entry === "unknown" && <Text size="xs" c="red">No section explains this concept.</Text>}
        {entry && entry !== "unknown" && (
          <ConceptCardBody entry={entry} isolated={isIsolatedPage()}
            onOpen={() => { setOpened(false); jumpWithReturn(ref.current, entry.tool, entry.key); }} />
        )}
      </Popover.Dropdown>
    </Popover>
  );
}

// ---- The return line -------------------------------------------------------

/** "Back to <chapter> > <section>", drawn under the tool's header while the
 *  return stack is not empty.  At least 44 px high, wraps on a phone. */
export function ReturnLine(): JSX.Element | null {
  const r = useMethodReturn();
  const narrow = useNarrowViewport();
  if (!r) return null;
  const where = r.title && r.title !== r.toolLabel ? `${r.toolLabel} > ${r.title}` : r.toolLabel;
  return (
    <Group px="md" py={4} data-return-line="" wrap="nowrap"
      style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}>
      <Anchor component="button" type="button" onClick={goBack} size="sm" data-return-back=""
        style={{ display: "flex", alignItems: "center", gap: 6, textAlign: "left",
          minHeight: narrow ? 44 : 32, whiteSpace: "normal" }}>
        <IconArrowLeft size={14} style={{ flexShrink: 0 }} />
        <span>Back to {where}</span>
      </Anchor>
    </Group>
  );
}
