// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*---------------------------------------------------------------------------*\
  Which files of a case folder are its SOURCE -- the one rule the bridge reads
  a case from disk by (GET /api/case, the live reload) and materialises an
  opened .zip / folder by (POST /api/cases/import).

  Skipped: generated output (reports/, logs, built code, the CSVs a run
  writes at the case root and under postProcessing/).

  KEPT: a `.csv` under constant/.  That is case INPUT -- a propsDict
  `references` entry (constant/reference/*.csv), measured data
  (constant/experimental/*.csv).  Found 2026-12-01 (E22): the rule dropped
  EVERY .csv, so a props case opened from a .zip landed in the workspace
  without the files its declared views read; the run stopped at
  "views, reference '<name>': cannot read 'constant/reference/<file>.csv'"
  and the Studies screen said "No figure published."

  A separate module (as caseSlug.mjs) so the test can import the rule
  without starting the bridge's server.
\*---------------------------------------------------------------------------*/

export function isCaseSourceFile(rel) {
  if (/(^|\/)reports\//.test(rel)) return false;
  if (/(^|\/)code\/\.build\//.test(rel)) return false;
  if (/(^|\/)log\.[^/]*$/.test(rel) || rel.endsWith(".log")) return false;
  if (rel.endsWith(".csv")) return /(^|\/)constant\//.test(rel);
  return true;
}
