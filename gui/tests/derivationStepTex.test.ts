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
  derivationStepTex -- the text of a derivation line is typeset like a body.

  The defect it would have caught (seen on a headless render, 2026-12-12):
  the "where it comes from" box printed each line's text as plain text, so
  an inline formula such as \(\nu_A\) reached the reader as raw LaTeX on
  sixteen lesson pages (reactor-balances among them), while the step body
  and note beside it were typeset.
\*---------------------------------------------------------------------------*/

import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";

import { LessonStepView } from "../src/ui/methods/lessonStep.js";
import { REACTOR_STEPS } from "../src/ui/methods/reactorBalancesLesson.js";

describe("derivation lines typeset their inline formulas", () => {
  it("no derivation line of the reactor chapter reaches the page as raw LaTeX", () => {
    const withMath = REACTOR_STEPS.filter((s) => (s.derivation ?? []).some((d) => d.step.includes("\\(")));
    expect(withMath.length).toBeGreaterThan(0);
    for (const step of withMath) {
      const html = renderToStaticMarkup(createElement(MantineProvider, null, createElement(LessonStepView, { step })));
      expect(html, `step ${step.n}`).not.toContain("\\(");
      expect(html, `step ${step.n}`).toContain("katex");
    }
  });
});
