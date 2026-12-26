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
  EduToolsHome -- what the EduTools workspace shows when no tool is open
  (DEV.md 4c C251; C674 S2, 2026-12-12: the home is the curricular tree).

  The ARRANGEMENT is the tree (curriculumTree.ts, the one home), one level at
  a time: the INDEX shows the branches of the synthesis in order (a card each:
  number and title, its line, the count of chapters, the families inside),
  "How Choupo works" beside them and the reference shelf last; opening a
  branch shows a NODE: the breadcrumb, its title and line, then its children
  -- a family (title, intro, its FIGURE when it has one (C535 D3: a recorded
  engine run of one of its chapters, FamilyFigure.tsx), its chapters in
  teaching order, the entry chapter
  first and WITHOUT a "Start:" door: C535 D1 stands, HOME_START is null), a
  single chapter, or a node to open.  Each chapter card carries its level.
  A node with one published chapter shows that chapter under its parent (no
  family card); a node with one published child node and no chapter of its own
  is skipped in navigation.

  SEARCH is the main access and stays what it was (the Find's own index and
  matcher, filtering as you type): typing replaces the page by the hits,
  grouped by the node that holds them with the path printed once above each
  group, best-first.  The discipline (an older cut of the same chapters) no
  longer arranges anything; it is a FILTER of the search, offered only while
  a query is typed.
\*---------------------------------------------------------------------------*/

import { Box, Select, SimpleGrid, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconSearch } from "@tabler/icons-react";
import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useCoarsePointer } from "./methodsChrome.js";
import { ConceptGuideLink } from "./ConceptLink.js";
import type { ConceptEntry } from "./conceptIndex.js";
import { accentCss } from "./sectionAccents.js";
import { FamilyFigure } from "./FamilyFigure.js";
import { groupHits, rankByScore, type HomeMatch } from "./homeFilter.js";
import { isChapterRef, isTreeNode, type ChapterRef, type TreeNode } from "./curriculumTree.js";
import {
  METHOD_DISCIPLINES, METHOD_LEVEL_LABEL, METHOD_TOOLS, type MethodDiscipline, type MethodToolId,
  goToEduToolsNode, openMethodToolAt, openToolFromHome, treeIndex, useEduToolsHomeNode,
} from "./registry.js";

type IndexModule = typeof import("./eduToolsIndex.js");

/** One card of a node's view: exactly one level below the node (the two
 *  compression rules aside). */
export type NodeItem =
  | { kind: "chapter"; chapter: ChapterRef; under?: string }
  | { kind: "family"; node: TreeNode; chapters: ChapterRef[]; nested: TreeNode[] }
  | { kind: "node"; node: TreeNode; count: number; titles: string[] };

export interface NodeView { node: TreeNode; path: TreeNode[]; items: NodeItem[] }

/** Where opening a node really goes: a node with one published child node and
 *  no chapter of its own is skipped (Operations with solids shows the filter
 *  press's node's content). */
export function descend(node: TreeNode): TreeNode {
  const ix = treeIndex();
  let n = node;
  for (;;) {
    const kids = n.children.filter((c): c is TreeNode => isTreeNode(c) && ix.published(c));
    const own = n.children.some((c) => isChapterRef(c) && ix.homeOf.get(c.tool) === n);
    if (kids.length === 1 && !own) n = kids[0]!; else return n;
  }
}

/** Published children titles of a node (plain text on an index card). */
const publishedKids = (node: TreeNode): TreeNode[] =>
  node.children.filter((c): c is TreeNode => isTreeNode(c) && treeIndex().published(c));

/** The pure function the page draws from: the path (root excluded) and the
 *  children of the node, one level, after compression.  Null for an unknown
 *  or unpublished id. */
export function nodeView(id: string): NodeView | null {
  const ix = treeIndex();
  const rec = ix.byId.get(id);
  if (!rec || !ix.published(rec.node)) return null;
  const items: NodeItem[] = [];
  for (const c of rec.node.children) {
    if (isChapterRef(c)) {
      if (ix.homeOf.get(c.tool) === rec.node) items.push({ kind: "chapter", chapter: c });
    } else if (isTreeNode(c) && ix.published(c)) {
      const chs = ix.chaptersUnder(c);
      const fam = ix.families.find((f) => f.id === c.id);
      //  A family's card numbers ITS chapters, the ones its chapter bar holds (family.steps); the
      //  chapters of a nested family are reached through that node (C704 review 2026-12-14).
      if (fam) items.push({
        kind: "family", node: c, chapters: chs.filter((x) => fam.steps.some((st) => st.tool === x.tool)),
        nested: publishedKids(c).filter((k) => ix.families.some((f) => f.id === k.id)),
      });
      else if (chs.length === 1) items.push({ kind: "chapter", chapter: chs[0]!, under: c.title });
      else items.push({ kind: "node", node: c, count: chs.length, titles: publishedKids(c).map((k) => k.title) });
    }
  }
  return { node: rec.node, path: rec.path.slice(1), items };
}

/** The branches of the index: the root's published children, the aside and
 *  the shelf apart. */
export function indexBranches(): { branches: TreeNode[]; aside: TreeNode | null; shelf: TreeNode | null } {
  const kids = publishedKids(treeIndex().nodes[0]!.node);
  return {
    branches: kids.filter((k) => !k.lookup && k.id !== "how-choupo-works"),
    aside: kids.find((k) => k.id === "how-choupo-works") ?? null,
    shelf: kids.find((k) => k.lookup) ?? null,
  };
}

const TOOL = new Map(METHOD_TOOLS.map((m) => [m.id as string, m]));
const accentOf = (path: TreeNode[]): MethodDiscipline | undefined => path.find((n) => n.accent)?.accent;

function ChapterCard({ chapter, number, under, match, coarse }: {
  chapter: ChapterRef; number?: number; under?: string; match: HomeMatch; coarse: boolean;
}): JSX.Element | null {
  const m = TOOL.get(chapter.tool);
  if (!m) return null;
  const ch = match.chapter.get(m.id as MethodToolId);
  return (
    <Box data-method-home-tool={m.id} className="choupo-edu-card" style={{ borderRadius: 4, minWidth: 0 }}>
      <UnstyledButton onClick={() => openToolFromHome(m.id as MethodToolId)}
        style={{ display: "block", width: "100%", textAlign: "left", padding: coarse ? "10px 12px" : "6px 10px" }}>
        {under && <Text size="xs" c="dimmed">{under}</Text>}
        <Box style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <Text size="sm" fw={600} style={{ flex: 1, minWidth: 0 }}>
            {number !== undefined && <Text span c="dimmed" fw={400} data-method-home-number="">{number}. </Text>}
            {m.label}
          </Text>
          {/* The registry's level (C548), the same field the site's catalogue
              labels and filters by: seen on every card. */}
          <Text span c="dimmed" fw={600} tt="uppercase" data-method-home-level={m.level}
            style={{ flex: "none", fontSize: 10, letterSpacing: "0.04em" }}>
            {METHOD_LEVEL_LABEL[m.level]}
          </Text>
        </Box>
        <Text size="xs" c="dimmed">{m.blurb}</Text>
      </UnstyledButton>
      {ch && (
        <UnstyledButton data-method-home-chapter={m.id}
          onClick={() => openMethodToolAt(m.id as MethodToolId, ch.key)}
          style={{ display: "block", width: "100%", textAlign: "left", padding: coarse ? "4px 12px 10px" : "0 10px 6px" }}>
          <Text size="xs">→ {ch.title}</Text>
        </UnstyledButton>
      )}
    </Box>
  );
}

const GRID = { base: 1, sm: 2, lg: 3 } as const;

function Breadcrumb({ path }: { path: TreeNode[] }): JSX.Element {
  return (
    <nav aria-label="position in the EduTools tree" data-method-breadcrumb=""
      style={{ display: "flex", flexWrap: "nowrap", alignItems: "baseline", gap: 6, overflowX: "auto",
        whiteSpace: "nowrap", maxWidth: "100%" }}>
      <UnstyledButton data-method-crumb="" onClick={() => goToEduToolsNode(null)}>
        <Text size="sm" td="underline">EduTools</Text>
      </UnstyledButton>
      {path.map((n, i) => (
        <Fragment key={n.id}>
          <Text size="sm" c="dimmed" aria-hidden>&gt;</Text>
          {i < path.length - 1
            ? (
              <UnstyledButton data-method-crumb={n.id} onClick={() => goToEduToolsNode(n.id)}>
                <Text size="sm" td="underline">{n.title}</Text>
              </UnstyledButton>
            )
            : <Text size="sm" fw={600} data-method-crumb-here={n.id}>{n.title}</Text>}
        </Fragment>
      ))}
    </nav>
  );
}

function NodePage({ view, coarse }: { view: NodeView; coarse: boolean }): JSX.Element {
  const none: HomeMatch = useMemo(() => groupHits([], ""), []);
  const { node, path, items } = view;
  const accent = accentOf(path);
  // A node that IS a family is read in teaching order: its chapters are numbered.
  const ordered = treeIndex().families.some((f) => f.id === node.id);
  let k = 0;
  return (
    <Stack gap="md" data-method-node={node.id}
      style={{ "--sec": accent ? accentCss(accent) : undefined } as CSSProperties}>
      <Breadcrumb path={path} />
      <Box>
        <Text fw={600} size="lg" className="choupo-edu-heading">{node.title}</Text>
        {node.line && <Text size="sm" c="dimmed">{node.line}</Text>}
      </Box>
      {/* A family opened as a node shows its figure under its title (C535 D3). */}
      {ordered && <FamilyFigure family={node.id} />}
      {items.map((it) => {
        if (it.kind === "chapter")
          return (
            <SimpleGrid key={it.chapter.tool} cols={GRID} spacing="xs">
              <ChapterCard chapter={it.chapter} under={it.under} number={ordered ? ++k : undefined}
                match={none} coarse={coarse} />
            </SimpleGrid>
          );
        if (it.kind === "family")
          return (
            <Box key={it.node.id} component="section" data-method-family={it.node.id}>
              <Text fw={600} size="md">{it.node.title}</Text>
              {it.node.intro && <Text size="sm" c="dimmed" mb={8}>{it.node.intro}</Text>}
              {/* C535 D3: a recorded engine run of one of the family's chapters, when
                  the family has one; a family with no honest figure shows none. */}
              <FamilyFigure family={it.node.id} />
              <SimpleGrid cols={GRID} spacing="xs">
                {it.chapters.map((c, i) => (
                  <ChapterCard key={c.tool} chapter={c} number={i + 1} match={none} coarse={coarse} />
                ))}
              </SimpleGrid>
              {it.nested.map((k) => (
                <UnstyledButton key={k.id} data-method-nested={k.id} onClick={() => goToEduToolsNode(k.id)}
                  style={{ display: "block", textAlign: "left", padding: "8px 10px", marginTop: 8,
                    border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 }}>
                  <Text size="sm" fw={600}>{k.title}</Text>
                  <Text size="xs" c="dimmed">{treeIndex().chaptersUnder(k).length} chapters</Text>
                </UnstyledButton>
              ))}
            </Box>
          );
        const target = descend(it.node);
        return (
          <Box key={it.node.id} className="choupo-edu-card" data-method-subnode={it.node.id}
            style={{ borderRadius: 4, minWidth: 0 }}>
            <UnstyledButton onClick={() => goToEduToolsNode(target.id)}
              style={{ display: "block", width: "100%", textAlign: "left", padding: coarse ? "10px 12px" : "8px 10px" }}>
              <Text size="sm" fw={600}>{it.node.title}</Text>
              {it.node.line && <Text size="xs" c="dimmed">{it.node.line}</Text>}
              <Text size="xs" c="dimmed">
                {it.count} chapters{it.titles.length > 0 ? `: ${it.titles.join(", ")}` : ""}
              </Text>
            </UnstyledButton>
          </Box>
        );
      })}
    </Stack>
  );
}

function BranchCard({ node, coarse }: { node: TreeNode; coarse: boolean }): JSX.Element {
  const n = treeIndex().chaptersUnder(node).length;
  const kids = publishedKids(node).map((k) => k.title);
  return (
    <Box className="choupo-edu-card" data-method-branch={node.id}
      style={{ borderRadius: 4, minWidth: 0, "--sec": node.accent ? accentCss(node.accent) : undefined } as CSSProperties}>
      <UnstyledButton onClick={() => goToEduToolsNode(descend(node).id)}
        style={{ display: "block", width: "100%", textAlign: "left", padding: coarse ? "12px 14px" : "10px 12px" }}>
        <Text size="sm" fw={600}>{node.title}</Text>
        {node.line && <Text size="xs" c="dimmed">{node.line}</Text>}
        <Text size="xs" mt={4} data-method-branch-count="">{n} chapter{n === 1 ? "" : "s"}</Text>
        {kids.length > 0 && <Text size="xs" c="dimmed">{kids.join(", ")}</Text>}
      </UnstyledButton>
    </Box>
  );
}

/** C719 S5: the concepts the lessons declare, each with the one section that
 *  explains it (chapter > section), a tap opens that section as the Find does.
 *  Generated at run time from the concept index (nothing listed by hand); the
 *  index imports every lesson, so it loads after the page, like the Find's. */
export const sortedConcepts = (all: readonly ConceptEntry[]): ConceptEntry[] =>
  [...all].sort((a, b) => a.name.localeCompare(b.name));

export function ConceptsList({ coarse }: { coarse: boolean }): JSX.Element | null {
  const [entries, setEntries] = useState<readonly ConceptEntry[] | null>(null);
  useEffect(() => {
    let live = true;
    import("./conceptIndex.js").then((m) => {
      if (live) setEntries(sortedConcepts(m.conceptIndex().all));
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!entries || entries.length === 0) return null;
  return (
    <Box component="section" data-method-concepts="">
      <Box style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: 12 }}>
        <Text fw={600} size="md">Concepts</Text>
        <Text size="xs" c="dimmed" data-method-concepts-count="">{entries.length} concepts, one section each</Text>
        <ConceptGuideLink />
      </Box>
      <Text size="sm" c="dimmed" mb={8}>
        A word that another chapter uses is explained in one section; a tap opens it.
      </Text>
      <SimpleGrid cols={GRID} spacing="xs">
        {entries.map((c) => (
          <Box key={c.id} className="choupo-edu-card" data-method-concept={c.id} style={{ borderRadius: 4, minWidth: 0 }}>
            <UnstyledButton onClick={() => openMethodToolAt(c.tool, c.key)}
              style={{ display: "block", width: "100%", textAlign: "left", padding: coarse ? "10px 12px" : "8px 12px" }}>
              <Text size="sm" fw={600}>{c.name}</Text>
              <Text size="xs" c="dimmed">{c.toolLabel} &gt; {c.title}</Text>
            </UnstyledButton>
          </Box>
        ))}
      </SimpleGrid>
    </Box>
  );
}

function Index({ coarse }: { coarse: boolean }): JSX.Element {
  const { branches, aside, shelf } = indexBranches();
  const none: HomeMatch = useMemo(() => groupHits([], ""), []);
  return (
    <Stack gap="md" data-method-index="">
      <SimpleGrid cols={{ base: 1, sm: 2, lg: 3 }} spacing="xs" data-method-branches="">
        {branches.map((b) => <BranchCard key={b.id} node={b} coarse={coarse} />)}
      </SimpleGrid>
      {aside && (
        <Box component="section" data-method-aside={aside.id}>
          <Text fw={600} size="md">{aside.title}</Text>
          {aside.line && <Text size="sm" c="dimmed" mb={8}>{aside.line}</Text>}
          <SimpleGrid cols={GRID} spacing="xs">
            {treeIndex().chaptersUnder(aside).map((c) => (
              <ChapterCard key={c.tool} chapter={c} match={none} coarse={coarse} />
            ))}
          </SimpleGrid>
        </Box>
      )}
      {shelf && (
        <Box component="section" data-method-shelf={shelf.id}>
          <Text fw={600} size="md">{shelf.title}</Text>
          {shelf.line && <Text size="sm" c="dimmed" mb={8}>{shelf.line}</Text>}
          {/* Look-up only: no teaching order, so no numbers and no chapter bar. */}
          <SimpleGrid cols={GRID} spacing="xs">
            {treeIndex().chaptersUnder(shelf).map((c) => (
              <ChapterCard key={c.tool} chapter={c} match={none} coarse={coarse} />
            ))}
          </SimpleGrid>
        </Box>
      )}
      <ConceptsList coarse={coarse} />
    </Stack>
  );
}

export interface EduToolsHomeProps { initialNode?: string | null }
export function EduToolsHome({ initialNode }: EduToolsHomeProps): JSX.Element {
  const coarse = useCoarsePointer();
  const stored = useEduToolsHomeNode();
  const nodeId = initialNode !== undefined ? initialNode : stored;
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<string | null>(null);
  const [mod, setMod] = useState<IndexModule | null>(null);
  const field = useRef<HTMLInputElement>(null);

  // The index is the Find's own, loaded lazily (its lesson text is a chunk).
  useEffect(() => {
    let live = true;
    import("./eduToolsIndex.js").then((m) => { if (live) setMod(m); }).catch(() => {});
    return () => { live = false; };
  }, []);
  // Focus on arrival, unless something already holds focus (a deep link).
  useEffect(() => {
    const a = document.activeElement;
    if (!a || a === document.body) field.current?.focus();
  }, []);

  const match: HomeMatch = useMemo(() => {
    if (query.trim() === "" || !mod) return groupHits([], "");
    return groupHits(mod.searchEduTools(mod.eduToolsIndex(), query, 100000), query);
  }, [mod, query]);

  const live = METHOD_TOOLS.filter((m) => m.status === "live");
  const searching = query.trim() !== "";
  // Until the index has loaded, a typed query cannot filter.
  const filtering = searching && mod !== null;
  const keptTool = (m: { id: string; discipline: string }) =>
    (!filtering || (match.tools !== null && match.tools.has(m.id as never)))
    && (!searching || section === null || m.discipline === section);
  const kept = live.filter(keptTool);
  const groups = useMemo(() => {
    if (!filtering) return [];
    const ix = treeIndex();
    const by = new Map<string, typeof kept>();
    for (const m of kept) {
      const h = ix.homeOf.get(m.id)?.id ?? "";
      by.set(h, [...(by.get(h) ?? []), m]);
    }
    return [...by.entries()].map(([h, tools]) => {
      const ranked = rankByScore(tools, (m) => m.id as MethodToolId, match.score);
      const best = Math.max(0, ...tools.map((m) => match.score.get(m.id as MethodToolId) ?? 0));
      return { h, ranked, best, path: (ix.byId.get(h)?.path ?? []).slice(1) };
    }).sort((a, b) => b.best - a.best);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtering, match, section, query]);

  const view = !searching && nodeId ? nodeView(nodeId) : null;

  return (
    <Box data-method-home="" style={{ flex: 1, minHeight: 0, minWidth: 0,
      overflowY: "auto", overflowX: "hidden", padding: "12px 16px 24px" }}>
      <Stack gap="md" maw={1200} mx="auto">
        <Box>
          <Text fw={600} size="lg">EduTools</Text>
          <Text size="sm" c="dimmed">
            An EduTool is a method built in front of the student, step by
            step, and run on the same engine as the cases.
          </Text>
        </Box>

        <TextInput ref={field} data-method-home-search="" size={coarse ? "lg" : "xl"}
          value={query} onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}
          placeholder="Find a method, a symbol, an equation…"
          aria-label="find in EduTools: every tool and chapter"
          leftSection={<IconSearch size={18} />} />

        <Box style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <Text size="xs" c="dimmed" aria-live="polite" data-method-home-count="">
            {filtering ? `${kept.length} of ${live.length} chapters`
              : searching ? "Reading the lessons…" : `${live.length} chapters`}
          </Text>
          {/* The discipline no longer arranges the page; it narrows a search. */}
          {searching && (
            <Select data-method-home-discipline="" size="xs" clearable aria-label="narrow the search to one discipline"
              placeholder="Any discipline" data={[...METHOD_DISCIPLINES]} value={section}
              onChange={setSection} comboboxProps={{ withinPortal: true }} style={{ minWidth: 0, flex: "0 1 260px" }} />
          )}
        </Box>

        {filtering && kept.length === 0 && (
          <Text size="sm">Nothing matches every word. Try fewer words, or a method, a model or a quantity.</Text>
        )}

        {filtering ? (
          <Stack gap="md" data-method-home-results="">
            {groups.map((g) => (
              <Box key={g.h} component="section" data-method-result-group={g.h}
                style={{ "--sec": accentOf(g.path) ? accentCss(accentOf(g.path)!) : undefined } as CSSProperties}>
                <Text size="sm" fw={600} mb={6} className="choupo-edu-heading" data-method-result-path="">
                  {g.path.map((n) => n.title).join(" > ")}
                </Text>
                <SimpleGrid cols={GRID} spacing="xs">
                  {g.ranked.map((m) => (
                    <ChapterCard key={m.id} chapter={{ tool: m.id as MethodToolId, label: m.label, why: "" }}
                      match={match} coarse={coarse} />
                  ))}
                </SimpleGrid>
              </Box>
            ))}
          </Stack>
        ) : view ? <NodePage view={view} coarse={coarse} /> : <Index coarse={coarse} />}
      </Stack>
    </Box>
  );
}
