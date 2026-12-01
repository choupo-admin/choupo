// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  Types for `setValue.mjs` (the bridge's engine-written "Save to case", C590;
  behaviour pinned by tests/setValue.test.ts).
\*---------------------------------------------------------------------------*/
export function isBundledTutorial(dir: string, projectRoot: string): boolean;
export function targetFile(target: string): string;
export function saveValue(
  req: { dir: string; target: string; value: string; dryRun?: boolean },
  projectRoot: string,
): { status: number; body: Record<string, unknown> };
