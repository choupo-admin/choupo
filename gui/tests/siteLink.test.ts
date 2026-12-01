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

/*  THE WAY BACK TO THE SITE (2026-12-01, visual review section 4): measured on
 *  the live app, the page held 0 links to www.choupo.org.  Pinned here: the top
 *  bar carries one text link to the site at the right end of its icon cluster,
 *  the lockup still goes to the app's OWN welcome screen, the one-line header
 *  puts the lockup before the menus, and Help ends with the same destination.  */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SITE_URL, SITE_LINK_LABEL } from "../src/ui/TopBar.js";

const read = (p: string) => readFileSync(resolve(__dirname, "..", p), "utf8");

describe("a way back to www.choupo.org from the app", () => {
  const topBar = read("src/ui/TopBar.tsx");
  const menuBar = read("src/ui/MenuBar.tsx");
  const shell = read("src/ui/AppShell.tsx");

  it("the top bar links to https://www.choupo.org/ by text, in the same tab", () => {
    expect(SITE_URL).toBe("https://www.choupo.org/");
    expect(SITE_LINK_LABEL).toBe("choupo.org ↗");
    const link = topBar.slice(topBar.indexOf("<Anchor href={SITE_URL}"));
    expect(topBar.indexOf("<Anchor href={SITE_URL}")).toBeGreaterThan(0);
    expect(link.length).toBeLessThan(topBar.length);
    expect(link.slice(0, link.indexOf("</Anchor>"))).not.toContain("target=");
  });

  it("the link is the LAST control of the icon cluster (right end of the bar)", () => {
    const icons = topBar.slice(topBar.indexOf("<Group ref={iconsRef}"));
    const end = icons.indexOf("</Group>\n    </Group>");
    expect(end).toBeGreaterThan(0);
    const cluster = icons.slice(0, end);
    expect(cluster.lastIndexOf("<SiteLink />")).toBeGreaterThan(cluster.lastIndexOf("<ActionIcon"));
  });

  it("stacked on a narrow screen, the link moves to the menu line, level with Help", () => {
    expect(shell).toMatch(/siteLinkHere=\{!narrowHeader\}/);
    const narrow = shell.slice(shell.indexOf("{narrowHeader && ("));
    expect(narrow.slice(0, narrow.indexOf("<TopBar")).indexOf("<SiteLink />")).toBeGreaterThan(0);
  });

  it("the lockup still opens the app's welcome screen, not the site", () => {
    expect(topBar).toMatch(/onClick=\{goHome\} title="Home \(welcome\)"/);
  });

  it("on one line the menus ride after the lockup; stacked, they keep their own line", () => {
    expect(topBar).toMatch(/\{menu && \(/);
    expect(topBar.indexOf("{menu && (")).toBeGreaterThan(topBar.indexOf('title="Home (welcome)"'));
    expect(shell).toMatch(/menu=\{narrowHeader \? undefined/);
    const stacked = shell.slice(shell.indexOf("{narrowHeader && ("), shell.indexOf("<TopBar onMinWidth"));
    expect(stacked).toContain("<MenuBar availableWidthPx");
  });

  it("Help ends with the same destination", () => {
    const help = menuBar.slice(menuBar.indexOf('<TopMenu label="Help"'));
    const body = help.slice(0, help.indexOf("</TopMenu>"));
    const last = body.lastIndexOf("<Menu.Item");
    expect(body.slice(last)).toContain("href={SITE_URL}");
    expect(body.slice(last)).toContain("Choupo website (choupo.org)");
  });
});
