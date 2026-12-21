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
  The jets outside the exit of the Laval chapter (C673): the figure draws the
  over-expanded jet (oblique shocks) and the under-expanded jet (expansion
  fans) as SCHEMATICS, and the kind drawn follows the regimes the chapter's own
  `backLimits` and `nozzleState` decide.  Nothing is computed here: the test
  sweeps the back pressure across the three boundaries of the text.

  HAND CHECK (air, k = 1.4, exit area 2.5 times the throat, the chapter's
  Problem 4): the area ratio 2.5 is met at Ma_e = 2.443 (Ma_e^2 = 5.969), so
  p_b3/p_0 = (1 + 0.2 x 5.969)^(-3.5) = 2.1938^(-3.5) = 0.0640 and
  p_b2/p_b3 = 1 + (2.8/2.4) x (5.969 - 1) = 6.797, p_b2/p_0 = 0.4349;
  r in (0.0640, 0.4349] is over-expanded, r < 0.0640 under-expanded.
\*---------------------------------------------------------------------------*/

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { backLimits, nozzleState } from "../src/ui/methods/lavalNozzle.js";
import { JET_SCHEMATIC } from "../src/ui/methods/lavalNozzleLesson.js";
import { NozzleFigure } from "../src/ui/methods/LavalNozzleTool.js";

const k = 1.4, AR = 2.5, lim = backLimits(AR, k);
const figure = (r: number): string => {
  const st = nozzleState(AR, k, r);
  return renderToStaticMarkup(createElement(NozzleFigure, { exitRatio: AR, shockX: st.shockX, regime: st.regime }));
};

describe("the jets outside the exit are drawn at the text's own boundaries", () => {
  it("the boundaries are the hand-calculated ones", () => {
    expect(lim.r3).toBeCloseTo(0.0640, 3);
    expect(lim.r2).toBeCloseTo(0.4349, 3);
  });

  it("oblique shocks between p_b3 and p_b2, fans below p_b3, none above p_b2", () => {
    const eps = 1e-3;
    const rows: [number, string][] = [
      [0.9 * lim.r3, "expansionFans"], [0.5 * lim.r3, "expansionFans"],
      [lim.r3, "parallel"],
      [lim.r3 * (1 + 5 * eps), "obliqueShocks"], [0.5 * (lim.r2 + lim.r3), "obliqueShocks"], [lim.r2 * (1 - eps), "obliqueShocks"],
      [lim.r2 * (1 + eps), "none"], [0.5 * (lim.r1 + lim.r2), "none"], [lim.r1 * 1.2 > 1 ? 0.99 : lim.r1 * 1.2, "none"],
    ];
    for (const [r, kind] of rows) {
      const html = figure(r);
      expect(html, `r = ${r}`).toContain(`data-jet="${kind}"`);
      if (kind === "none") expect(html).not.toContain("data-jet-schematic");
      else expect(html).toContain(`data-jet-schematic="${kind}"`);
    }
  });

  it("the drawn kind is the table's kind of the regime the text names, over a sweep", () => {
    for (let i = 1; i < 200; i++) {
      const r = i / 200, st = nozzleState(AR, k, r);
      expect(figure(r)).toContain(`data-nozzle-regime="${st.regime}"`);
      expect(figure(r)).toContain(`data-jet="${JET_SCHEMATIC[st.regime].kind}"`);
      // the same boundaries as the text: over-expanded exactly between p_b3 and p_b2
      const over = r > lim.r3 * 1.001 && r <= lim.r2;
      expect(st.regime === "overexpanded").toBe(over);
    }
  });

  it("the figure says it is a schematic and each regime has a sentence", () => {
    expect(figure(0.2)).toContain("schematic");
    for (const reg of Object.keys(JET_SCHEMATIC) as (keyof typeof JET_SCHEMATIC)[])
      expect(JET_SCHEMATIC[reg].sentence.length).toBeGreaterThan(40);
  });
});
