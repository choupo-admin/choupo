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

/*---------------------------------------------------------------------------*\
  WelcomeScreen -- the blank-boot landing INSIDE the app (no case open).

  The first thing a student sees.  The bare "No flowsheet" void read as
  intimidating; this replaces it with a calm, inviting on-ramp: the mark + a
  one-line "what is this", big clickable actions (Create a case with AI / Open a case .zip / Browse tutorials /
  Open case folder / Open case .zip / Reopen last), and a few "start here"
  tutorial cards that open with one click.  It does NOT add editing -- it is
  navigation, the door into the runner/visualiser.

  Modal-backed actions (New case / browse tutorials / open .zip) are owned by
  MenuBar; we fire a CustomEvent it listens for (the same decoupling as
  `choupo:run`).

  THIS SCREEN IS THE HUB, AND THE HUB STAYS OPEN (2026-08-17,
  docs/design/one-tab-one-thing.md, Vítor: "este tab tem que ficar sempre
  aberto e pode-se voltar cá sempre que quisermos!  Quando se abre um
  flowsheet, abre um tab novo.  E idem para o Explore e para os EduTools.").

  So every affordance here that OPENS something opens a NEW TAB, through the
  one home for that (ui/openInTab.ts) — the tutorial cards, the recent case,
  and the two modes.  They used to call `loadTutorial` / `setActiveWorkspace`
  and replace this screen with the thing they opened, which is precisely what
  stops the hub being a hub.  Consistency is the requirement, not a
  preference: record §4 warns that a mixture — some navigating in place, some
  opening a tab — is worse than either, and the landing shipped that defect
  once already (`target="choupo-app"` ate a student's converged run).

  ONE GAP, STATED RATHER THAN PAPERED OVER.  A case has an address only when
  it is a bundled TUTORIAL (`?case=<id>`, read by store.bootCase).  A case on
  the student's own disk is `local:<dir>` and there is no boot path for it, so
  "Create a case with AI" (route 2) and "Open case" still land in THIS tab, and so does
  "Reopen recent" when the recent case is a local one.  Giving those a tab
  needs a `?localCase=<dir>` boot — an async fetch through the bridge, with an
  honest refusal when the bridge is down — which is a store change and is NOT
  in this slice.  The three that cannot open a tab are the three that write to
  disk first; every read-only open is a tab.
\*---------------------------------------------------------------------------*/

import { useEffect, useState } from "react";
import { Box, Button, Group, Modal, Paper, SimpleGrid, Stack, Text } from "@mantine/core";
import {
  IconArrowRight,
  IconBook2,
  IconChartLine,
  IconClipboardCopy,
  IconFilePlus,
  IconRobot,
  IconFileZip,
  IconFolderOpen,
  IconHistory,
} from "@tabler/icons-react";

import { bridgeUp } from "../cases/workspace.js";
import {
  reopenLastCase, lastCaseLabel, lastCaseTutorialName,
} from "../state/store.js";
import { MODE_TABS } from "./workspaces.js";
import { caseTabSearch, openAppTab } from "./openInTab.js";
import { popOutPrompts } from "./promptsPopOut.js";

// A few tutorials that span the experience -- the student's first clicks.
// Exported for tests/firstPath.test.ts: every card must name a `tier tutorial;`
// case, so the hand-picked entrance can never point outside the first path.
export const SUGGESTED: { id: string; title: string; desc: string }[] = [
  { id: "steady/flash/adiabaticFlash01_benzene_toluene",
    title: "A first flash (adiabatic)",
    desc: "A real flash drum: no heat added (Q=0) — the outlet T is the answer the energy balance gives." },
  { id: "props/curation/curate02_vle_heldout_ethanol_water",
    title: "Properties: fit a binary pair",
    desc: "Fit a two-parameter NRTL pair to measured ethanol-water bubble points, then score it on four it never saw." },
  { id: "steady/flowsheets/process01_reactor_flash",
    title: "A first flowsheet",
    desc: "Reactor → flash: two units wired by their streams." },
  { id: "props/estimate/estimate_acetone",
    title: "Properties: estimate a component",
    desc: "Build a component from groups (Joback) — see its error against reference data." },
];

const LOGO2MARK = `${import.meta.env.BASE_URL}logo2-mark.png`;

function fire(name: string): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(name));
}

export function WelcomeScreen() {
  const reopen = lastCaseLabel();
  // A tutorial has an address, so it opens as a TAB; a case on the student's
  // own disk does not (see the header's stated gap), so it reopens here.
  const reopenTutorial = lastCaseTutorialName();
  // Capability-aware CTAs: creating a case on disk (and the folder chooser)
  // need the local bridge; a hosted browser session gets tutorials, Explore
  // and ZIP -- never a primary action that dead-ends in a terminal order.
  const [hasBridge, setHasBridge] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  useEffect(() => { void bridgeUp().then(setHasBridge); }, []);

  return (
    <Box
      style={{
        width: "100%", height: "100%", overflow: "auto",
        display: "flex", flexDirection: "column", alignItems: "center",
        minWidth: 0,
        padding: "clamp(12px, 4vw, 32px)",
        background: "light-dark(var(--mantine-color-gray-0), var(--mantine-color-dark-8))",
      }}
    >
      {/* margin:auto centres vertically WHEN it fits, but collapses to 0 on
          overflow so the top (logo) is never clipped + stays scrollable. */}
      <Stack gap="lg" align="center" style={{ maxWidth: 780, width: "100%", minWidth: 0, margin: "auto 0" }}>
        {/* Mark + what-is-this */}
        <Stack gap={6} align="center">
          {/* Horizontal lockup: leaf mark left + CHOUPO wordmark right -- compact
              (keeps the CTAs high on a laptop screen). */}
          <Group gap="md" align="center" justify="center" wrap="wrap" style={{ minWidth: 0 }}>
            <img src={LOGO2MARK} alt=""
              style={{ height: "clamp(52px, 14vw, 80px)", display: "block", flexShrink: 0 }} />
            {/* On a phone the lockup wraps and the words stand under the mark: centred there, beside it from xs up. */}
            <Stack gap={3} style={{ minWidth: 0 }}>
              <Text fw={800} ta={{ base: "center", xs: "left" }} style={{ fontSize: "clamp(30px, 9vw, 40px)", letterSpacing: 1, lineHeight: 1 }}>
                <span style={{ color: "light-dark(var(--mantine-color-accent-7), var(--mantine-color-accent-4))" }}>C</span>HOUPO<sup style={{ fontSize: "0.38em", fontWeight: 600, verticalAlign: "super", letterSpacing: 0 }}>®</sup>
              </Text>
              <Text c="dimmed" size="sm" ta={{ base: "center", xs: "left" }} style={{ lineHeight: 1.15 }}>Open-source, glass-box chemical process simulator</Text>
            </Stack>
          </Group>
          <Stack gap={4} align="center">
            <Text c="var(--mantine-color-text)" size="md" fw={600} ta="center" maw={640}>
              A cleaner chemical industry begins with models an engineer can read.
            </Text>
            <Text c="dimmed" size="sm" ta="center" maw={620}>
              Describe the process — the assistant authors transparent case
              dictionaries; Choupo validates them, calculates, and shows every
              balance and model choice. Free software under the
              GPL-3.0-or-later, running in the browser.
            </Text>
          </Stack>
        </Stack>

        {/* Primary action = run a tutorial (the right first step: see Newton
            converge, grasp the philosophy, THEN author a case).  New case is
            secondary. */}
        {/* First decision, kept small: run a tutorial (primary), create with
            the assistant (only when the bridge can actually create on disk),
            explore properties, and the TWO ways to open your own case --
            a folder or a .zip -- both always shown, as in the File menu
            (DEV.md 4c C107: choosing one by bridge presence hid the .zip
            from a student whose browser could open the folder, and the
            folder from one holding a classmate's .zip). */}
        <Group gap="sm" justify="center" style={{ minWidth: 0 }}>
          {/* FIRST ACTION (DEV.md 4c C257): the student describes the process to
              their own assistant.  It opens the prompt pop-out of Help -- the
              same generated text as the landing -- so no new panel. */}
          <Button leftSection={<IconRobot size={16} />} color="accent"
            title="Prepare a Choupo case with an AI assistant"
            onClick={() => setAiOpen(true)}>
            Create a case with AI
          </Button>
          <Button leftSection={<IconFileZip size={16} />} variant="default"
            title="Open a case packed as one .zip file (a folder compressed by Windows or macOS works)"
            onClick={() => fire("choupo:welcome:open-zip")}>
            Open a case (.zip)
          </Button>
          <Button leftSection={<IconClipboardCopy size={16} />} variant="default"
            title="Paste the reply of an AI assistant and open it as a case"
            onClick={() => fire("choupo:welcome:open-answer")}>
            Open from AI answer
          </Button>
          <Button leftSection={<IconBook2 size={16} />} color="accent" variant="light"
            onClick={() => fire("choupo:welcome:open-tutorial")}>
            Browse tutorials
          </Button>
          {/* THE MODES, each its own tab.  Rendered from MODE_TABS rather than
              written out here: the labels and the addresses have ONE home
              (workspaces.ts), and this screen is now the only place in the app
              that offers them — a hand-typed `?workspace=…` here would be a
              second spelling of the contract with nothing checking it. */}
          {MODE_TABS.map((m) => (
            <Button key={m.label} leftSection={<IconChartLine size={16} />}
              variant="default" title={`${m.blurb} (opens in a new tab)`}
              onClick={() => openAppTab(m.search)}>
              {m.label}<Text span size="xs" c="dimmed" ml={6} aria-hidden>{"\u2197"} new tab</Text>
            </Button>
          ))}
          <Button leftSection={<IconFolderOpen size={16} />} variant="default"
            title="Open a case folder from the computer's disk"
            onClick={() => fire("choupo:welcome:open-folder")}>
            Open case folder
          </Button>
          {reopen && (
            <Button leftSection={<IconHistory size={16} />} variant="subtle"
              onClick={() => {
                if (reopenTutorial) openAppTab(caseTabSearch(reopenTutorial));
                else void reopenLastCase();
              }}
              title={reopenTutorial
                ? `Open ${reopen} in a new tab`
                : `Reopen ${reopen} here (a case on the local disk has no tab address yet)`}>
              Reopen recent
              <Text span size="xs" c="dimmed" ml={6}>{reopen}</Text>
            </Button>
          )}
        </Group>

        <Modal opened={aiOpen} onClose={() => setAiOpen(false)} title="Create a case with AI" centered size="sm">
          <Stack gap="sm">
            <Button leftSection={<IconRobot size={16} />} color="accent" variant="light"
              onClick={() => { setAiOpen(false); popOutPrompts(); }}>
              Use an external AI assistant
            </Button>
            <Text size="xs" c="dimmed">Copy the prompt that teaches an assistant how to prepare a Choupo case.</Text>
            {hasBridge ? (
              <Button leftSection={<IconFilePlus size={16} />} color="accent"
                onClick={() => { setAiOpen(false); fire("choupo:welcome:new-case"); }}>
                Use the assistant in this app
              </Button>
            ) : (
              <Text size="xs" c="dimmed">The assistant in this app needs Choupo running locally.</Text>
            )}
          </Stack>
        </Modal>

        {/* Start-here cards */}
        <Stack gap={8} style={{ width: "100%" }}>
          <Text size="xs" tt="uppercase" c="dimmed" fw={700} style={{ letterSpacing: 1 }}>
            First cases
          </Text>
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
            {SUGGESTED.map((t) => (
              <Paper key={t.id} withBorder p="md" radius="md"
                role="button"
                tabIndex={0}
                aria-label={`Open tutorial: ${t.title}`}
                style={{
                  cursor: "pointer",
                  minWidth: 0,
                  background: "light-dark(var(--mantine-color-white), var(--mantine-color-dark-6))",
                  transition: "background 120ms, border-color 120ms, transform 120ms",
                }}
                onClick={() => openAppTab(caseTabSearch(t.id, { intro: true }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openAppTab(caseTabSearch(t.id, { intro: true }));
                  }
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.borderColor = "var(--mantine-color-accent-5)";
                  el.style.background = "light-dark(var(--mantine-color-gray-1), var(--mantine-color-dark-5))";
                  el.style.transform = "translateY(-1px)";
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLElement;
                  el.style.borderColor = "";
                  el.style.background = "light-dark(var(--mantine-color-white), var(--mantine-color-dark-6))";
                  el.style.transform = "";
                }}>
                <Group justify="space-between" wrap="nowrap" gap="sm">
                  <div>
                    <Text size="sm" fw={700} c="var(--mantine-color-text)">{t.title}</Text>
                    <Text size="xs" c="dimmed" mt={2}>{t.desc}</Text>
                  </div>
                  <IconArrowRight size={18} stroke={2.2} style={{ flexShrink: 0, color: "light-dark(var(--mantine-color-accent-6), var(--mantine-color-accent-4))" }} />
                </Group>
              </Paper>
            ))}
          </SimpleGrid>
        </Stack>

        <Text size="xs" c="dimmed" ta="center" maw={620}>
          Cases are plain-text dicts on disk — the GUI runs and visualises them.
          Author with a text editor or the in-app assistant; the dicts stay the
          source of truth.
        </Text>
        <Text size="xs" c="dimmed" ta="center" maw={620}>
          Bug reports and proposals (a model, a tutorial, a validation dataset,
          a unit operation) are welcome; development remains maintainer-led.
        </Text>
        <Text size="xs" c="dimmed" ta="center">
          Created and maintained by{" "}
          <a href="https://www.linkedin.com/in/vítor-geraldes-4625b8a" target="_blank" rel="noopener"
             style={{ color: "var(--mantine-color-accent-5)", textDecoration: "none" }}>
            Vítor Geraldes
          </a>{" "}
          · GPL-3.0-or-later · Independent open-source project
        </Text>
        <Text size="xs" c="dimmed" ta="center">
          CHOUPO® is a registered trademark of TalentGround Lda.
        </Text>
      </Stack>
    </Box>
  );
}
