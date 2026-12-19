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
  ChapterRefs -- a cross-reference to another EduTool chapter, resolved BY
  TOOL ID from the registry (C774, external review 2026-12-18 s. 4.3).

  A table that says "the chapter that treats this case" carries the tool's id,
  never its title or a sentence saying it is not written.  Title and link come
  from the registry; written or to-write comes from the tool's status.  A
  destination that is published later becomes a link with no edit to the
  table, and a table cannot go on saying "not yet written" about a live tool.
\*---------------------------------------------------------------------------*/

import { Anchor, Text } from "@mantine/core";
import { Fragment } from "react";

import { METHOD_TOOLS, openMethodToolAt, type MethodToolId } from "./registry.js";

/** A reference: a tool id, and the title to print while the tool is not live. */
export interface ChapterRefSpec { id: string; title?: string }

export type ResolvedChapterRef =
  | { state: "live"; id: MethodToolId; label: string; href: string }
  | { state: "to-write"; id: string; label: string };

/** Resolve one reference against the registry.  Pure. */
export function resolveChapterRef(spec: ChapterRefSpec): ResolvedChapterRef {
  const t = METHOD_TOOLS.find((m) => m.id === spec.id);
  if (t && t.status === "live") {
    const q = new URLSearchParams({ workspace: "methods", tool: t.id });
    return { state: "live", id: t.id, label: t.label, href: `?${q.toString()}` };
  }
  return { state: "to-write", id: spec.id, label: spec.title ?? t?.label ?? spec.id };
}

/** The cell: live references as links, the others as "Not yet written: <title>". */
export function ChapterRefs({ refs, otherwise }: {
  refs: readonly ChapterRefSpec[]; otherwise?: string;
}): JSX.Element {
  if (refs.length === 0) return <>{otherwise ?? ""}</>;
  return (
    <>
      {refs.map((r, i) => {
        const x = resolveChapterRef(r);
        return (
          <Fragment key={r.id}>
            {i > 0 ? ", " : ""}
            {x.state === "live" ? (
              <Anchor href={x.href} data-chapter-ref={x.id}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
                  e.preventDefault();
                  openMethodToolAt(x.id, null);
                }}>{x.label}</Anchor>
            ) : (
              <Text span data-chapter-ref={x.id} data-state="to-write">Not yet written: {x.label}</Text>
            )}
          </Fragment>
        );
      })}
    </>
  );
}
