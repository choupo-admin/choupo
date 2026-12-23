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

/*---------------------------------------------------------------------------*\
  UsedIn -- the line "Used in: ..." at the end of a section that explains a
  concept (C1032).  The concept index is loaded as the card loads it, by a
  dynamic import; until it is there, and for a concept no chapter links,
  nothing is drawn.
\*---------------------------------------------------------------------------*/

import { Fragment, useEffect, useState } from "react";
import { Anchor, Text } from "@mantine/core";

import { conceptHref, isIsolatedPage, jumpWithReturn } from "./ConceptLink.js";
import type { Usage } from "./conceptUsage.js";

export const USED_IN_SHOWN = 8;

type Loader = (ids: readonly string[]) => Usage[];
let loaded: Loader | null = null;

/** Load the index once; a test awaits it before a static render. */
export async function loadUsedIn(): Promise<Loader> {
  if (!loaded) {
    const [ix, usage] = await Promise.all([import("./conceptIndex.js"), import("./conceptUsage.js")]);
    loaded = (ids) => usage.usedIn(ix.conceptIndex(), ids);
  }
  return loaded;
}

export function UsedInLine({ items }: { items: readonly Usage[] }): JSX.Element | null {
  const [all, setAll] = useState(false);
  if (items.length === 0) return null;
  const shown = all ? items : items.slice(0, USED_IN_SHOWN);
  const rest = items.length - shown.length;
  return (
    <Text size="xs" c="dimmed" mt={8} data-used-in="">
      Used in:{" "}
      {shown.map((u, i) => (
        <Fragment key={u.tool}>
          {i > 0 && " · "}
          <Anchor href={conceptHref(u)} size="xs" data-used-in-link={u.tool}
            {...(isIsolatedPage() ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            onClick={(e) => {
              // A plain click stays in the application; a modified one is the browser's.
              if (isIsolatedPage() || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              jumpWithReturn(e.currentTarget, u.tool, u.key);
            }}>
            {u.label}
          </Anchor>
        </Fragment>
      ))}
      {rest > 0 && (
        <>
          {" · "}
          <Anchor component="button" type="button" size="xs" data-used-in-more="" onClick={() => setAll(true)}>
            and {rest} more
          </Anchor>
        </>
      )}
    </Text>
  );
}

export function UsedIn({ ids }: { ids: readonly string[] }): JSX.Element | null {
  const key = ids.join(" ");
  const [items, setItems] = useState<readonly Usage[]>(() => loaded?.(ids) ?? []);
  useEffect(() => {
    let live = true;
    void loadUsedIn().then((f) => { if (live) setItems(f(key.split(" "))); });
    return () => { live = false; };
  }, [key]);
  return <UsedInLine key={key} items={items} />;
}
