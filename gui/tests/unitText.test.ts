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
  unitText -- how a glossary unit reads on the page (C722, rule N9).

  The lesson modules carry the engine's ASCII unit spelling; the page typesets
  it.  The defect this holds off: after the spelling pass a reader would have
  seen `[m3/s]` and `[-]` where the page showed `[m³/s]` and
  `[dimensionless]` before.  Presentation only: the characters of the unit
  are kept, an exponent is raised, nothing is converted.
\*---------------------------------------------------------------------------*/

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { unitText } from "../src/ui/methods/lessonStep.js";

const html = (u: string): string => { const t = unitText(u); return typeof t === "string" ? t : renderToStaticMarkup(t); };

describe("a glossary unit on the page", () => {
  it("raises the digit that follows a unit letter", () => {
    expect(html("m3/s")).toBe("m<sup>3</sup>/s");
    expect(html("kg/m3")).toBe("kg/m<sup>3</sup>");
    expect(html("Pa m6/mol2")).toBe("Pa m<sup>6</sup>/mol<sup>2</sup>");
    expect(html("kg0.5/mol0.5")).toBe("kg<sup>0.5</sup>/mol<sup>0.5</sup>");
  });
  it("leaves a unit with no exponent as written", () => {
    for (const u of ["J/(mol K)", "kW", "K", "mol/kg", "- (0 to 1)", "EUR/kg"]) expect(html(u)).toBe(u);
  });
  it("writes the bare dash as the word", () => {
    expect(html("-")).toBe("dimensionless");
  });
  it("does not read a number inside a word or a decimal as an exponent", () => {
    expect(html("W/(m2 K)")).toBe("W/(m<sup>2</sup> K)");
    expect(html("1e5 Pa")).toBe("1e5 Pa");
  });
});
