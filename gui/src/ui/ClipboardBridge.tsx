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
  ClipboardBridge -- "copy this case for your assistant": the UNIVERSAL path to
  the student's OWN AI assistant via the clipboard.  No install, any OS, no
  backend, the same on every host.  Knowledge ships in the tool (docs/ai is
  bundled and travels in the copied context), so the assistant is "born taught".

  COPY: assemble {role + the rules + docs/ai guide + the open case's files + the
  request + a strict return format} -> clipboard -> paste into the assistant.
  The way BACK is not here: File > "Open Case from AI answer..."
  (OpenFromAnswerDialog.tsx), C617 slice S1.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Alert, Button, Group, Modal, Stack, Text, Textarea } from "@mantine/core";
import { IconClipboardCopy, IconCheck } from "@tabler/icons-react";

import { useStore } from "../state/store.js";
import { buildGuideContext, buildRequestContext } from "../agent/clipboardContext.js";
import { EV_OPEN_ANSWER } from "./OpenFromAnswerDialog.js";

export function ClipboardBridge({ opened, onClose }: { opened: boolean; onClose: () => void }) {
  const caseFiles = useStore((s) => s.caseFiles);
  const tutorialName = useStore((s) => s.tutorialName);

  const [question, setQuestion] = useState("");
  const [copied, setCopied] = useState(false);
  const [guideCopied, setGuideCopied] = useState(false);

  const copyRequest = async () => {
    const ctx = buildRequestContext(caseFiles, tutorialName, question);
    try { await navigator.clipboard.writeText(ctx); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { /* clipboard blocked */ }
  };
  const copyGuide = async () => {
    try { await navigator.clipboard.writeText(buildGuideContext()); setGuideCopied(true); setTimeout(() => setGuideCopied(false), 2500); }
    catch { /* */ }
  };

  return (
    <Modal opened={opened} onClose={onClose} size="xl" title={
      <Group gap={6}><IconClipboardCopy size={17} /><Text fw={600}>Copy this case for an assistant</Text></Group>
    }>
      <Stack gap="xs">
        <Alert color="cyan" variant="light" p="xs">
          <Text size="xs">
            <strong>One-time setup:</strong> create a Project in an external AI assistant,
            and paste the Choupo guide into its knowledge ONCE.  After that, every
            request below is just this case + the request (small).
          </Text>
          <Button mt={6} size="xs" variant="default"
            leftSection={guideCopied ? <IconCheck size={14} /> : <IconClipboardCopy size={14} />}
            onClick={copyGuide}>
            {guideCopied ? "Guide copied — paste into a Project (once)" : "Copy the Choupo guide (one-time, ~97 KB)"}
          </Button>
        </Alert>

        <Text size="sm" c="dimmed">
          Then: type the request, copy <strong>request + case</strong> (small — just
          <code> {tutorialName}</code>'s files + the request), paste it in the Project, and
          bring the answer back with <strong>File → Open Case from AI answer…</strong>.
          The user decides; the assistant enacts.
        </Text>
        <Textarea
          label="Request"
          placeholder='e.g. "Use NRTL in the flash" · "Promote the order-2 Arrhenius fit (Ea in kJ/mol) into the reactor"'
          autosize minRows={2} maxRows={6}
          value={question} onChange={(e) => setQuestion(e.currentTarget.value)}
        />
        <Group>
          <Button leftSection={copied ? <IconCheck size={16} /> : <IconClipboardCopy size={16} />}
            color={copied ? "teal" : "accent"} onClick={copyRequest}>
            {copied ? "Copied — paste into the Project" : "Copy request + case"}
          </Button>
          <Button variant="default"
            onClick={() => { onClose(); window.dispatchEvent(new CustomEvent(EV_OPEN_ANSWER)); }}>
            I have the answer already
          </Button>
          <Text size="xs" c="dimmed">no install · any OS · uses an external assistant</Text>
        </Group>
      </Stack>
    </Modal>
  );
}
