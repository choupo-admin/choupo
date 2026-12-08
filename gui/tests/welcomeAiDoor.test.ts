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

// The home screen offers ONE AI door; its dialog shows the in-app assistant
// route only when the local bridge is up (no DOM environment: source-level).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const src = readFileSync("src/ui/WelcomeScreen.tsx", "utf8");

describe("WelcomeScreen AI door", () => {
  it("has exactly one AI button and no old labels", () => {
    expect(src.match(/>\s*Create a case with AI\s*</g)?.length).toBe(1);
    expect(src).not.toMatch(/>\s*Create a case with your AI\s*</);
    expect(src).not.toMatch(/>\s*Create with Assistant\s*</);
  });
  it("dialog route 1 opens the prompts; route 2 only with the bridge", () => {
    expect(src).toMatch(/Use an external AI assistant/);
    const i = src.indexOf("{hasBridge ? (");
    expect(i).toBeGreaterThan(0);
    const branch = src.slice(i, src.indexOf(")}", i));
    expect(branch).toMatch(/choupo:welcome:new-case/);
    expect(branch).toMatch(/Use the assistant in this app/);
    expect(branch).toMatch(/needs Choupo running locally/);
  });
});
