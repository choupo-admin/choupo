/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
/**
 * ColumnPartLink -- the CONDENSER / REBOILER label on the flowsheet as the way
 * into the column page (ui/ColumnPage.tsx), opened with that part marked.  It is
 * a LINK in the card (one click); the rest of the card still selects, and a
 * double click on the card opens the same page (FlowCanvas).  Inside a focus tab
 * the unit is the tab's own subject, so the label is plain text there.
 */
import type { ReactNode } from "react";
import { UnstyledButton } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useStore } from "../state/store.js";
import { popOutUnitInternals } from "./unitFocus.js";

export function ColumnPartLink({ unit, part, children }: { unit: string; part: "condenser" | "reboiler"; children: ReactNode }) {
  const inFocus = useStore((s) => s.tutorialName.startsWith("focus:"));
  if (inFocus) return <>{children}</>;
  return (
    <UnstyledButton className="nodrag nopan" fz="inherit" lh="inherit" data-testid={`open-${part}-${unit}`}
      title={`Open the column page at the ${part}`}
      onClick={(e) => { e.stopPropagation(); if (e.detail < 2) popOutUnitInternals(unit, part); }}
      onDoubleClick={(e) => e.stopPropagation()}
      style={{ display: "inline-flex", alignItems: "center", gap: 3, color: "inherit", font: "inherit" }}>
      {children}<IconExternalLink size={11} aria-hidden="true" />
    </UnstyledButton>
  );
}
