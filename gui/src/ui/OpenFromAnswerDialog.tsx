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
  OpenFromAnswerDialog -- File > "Open Case from AI answer…".

  The student asked their OWN assistant for a case (the prompt on
  www.choupo.org) and got ONE text reply back: `=== FILE: <path> ===` blocks
  (docs/ai/brief.md section 2).  This is the paste box for that reply: NOT an
  editor.  The text is parsed once (agent/clipboardContext.ts parseAiAnswer),
  listed, and either
    * opened as a complete case (it holds system/controlDict) through the SAME
      funnel as a .zip (the owner's `onOpenCase`: openConverging), or
    * applied as changes to the open case of the student's, or
    * refused by name, with a message that can be pasted back to the assistant.
  It checks GRAMMAR only; the engine checks the rest when Run is pressed.
  C617 slice S1.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import type { MouseEvent } from "react";
import { Alert, Badge, Button, Group, Modal, Stack, Text, Textarea, TextInput } from "@mantine/core";
import { IconAlertTriangle, IconCheck, IconClipboardCheck } from "@tabler/icons-react";

import { useStore } from "../state/store.js";
import {
  parseAiAnswer, answerMode, answerCaseName, answerFileGrammar, applyEdits,
  type AnswerFile,
} from "../agent/clipboardContext.js";
import { openedCaseFromAnswer, type OpenedCase } from "../cases/loadCase.js";
import { localCaseDir } from "../case/caseName.js";
import { writeCaseFile } from "../cases/workspace.js";
import { probablyMissingZero } from "../case/completeZero.js";
import { EV_AUTO_COMPLETE_ZERO, EV_OFFER_COMPLETE_ZERO } from "./CompleteZeroDialog.js";

/** Window events: the dialog is opened from the File menu, the Welcome
 *  screen and the top bar's icon; its owner (MenuBar) listens. */
export const EV_OPEN_ANSWER = "choupo:welcome:open-answer";
/** The File-menu label.  docs/ai/prompts.md quotes it; a vitest holds the two equal. */
export const OPEN_ANSWER_LABEL = "Open Case from AI answer…";
/** The dialog's link to "copy the open case for my assistant". */
export const EV_OPEN_CLIPBOARD = "choupo:open-clipboard-bridge";

const NO_CASE_OPEN =
  "These are changes to a case (no `system/controlDict`), and no case of yours is open.  "
  + "Open the case first (its .zip, or the assistant's first full answer), then paste this.";

type FileMark = "ok" | "grammar" | "cut";

export function OpenFromAnswerDialog({ opened, onClose, onOpenCase }: {
  opened: boolean;
  onClose: () => void;
  onOpenCase: (picked: OpenedCase) => void;
}) {
  const tutorialName = useStore((s) => s.tutorialName);
  const caseFiles = useStore((s) => s.caseFiles);
  const applyCaseFiles = useStore((s) => s.applyCaseFiles);

  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [zeroHint, setZeroHint] = useState<string[]>([]);
  const [applied, setApplied] = useState<string[] | null>(null);

  const shownCaseName = tutorialName.replace(/^(external|local):/, "").split("/").pop() ?? "";

  const read = useMemo(() => {
    if (!text.trim()) return null;
    const a = parseAiAnswer(text);
    const marks = a.files.map((f): { f: AnswerFile; mark: FileMark; msg?: string } => {
      if (!f.closed) return { f, mark: "cut" };
      const g = answerFileGrammar(f);
      return g ? { f, mark: "grammar", msg: g } : { f, mark: "ok" };
    });
    const mode = answerMode(a, tutorialName);
    const refusal = a.refusal ?? (mode === "refused" ? NO_CASE_OPEN : null);
    const grammar = marks.filter((m) => m.mark === "grammar");
    return { a, marks, mode, refusal, grammar, proposed: answerCaseName(a) };
  }, [text, tutorialName]);

  const close = () => {
    setText(""); setName(""); setError(null); setApplied(null); setZeroHint([]); onClose();
  };
  const fire = (ev: string) => { close(); window.dispatchEvent(new CustomEvent(ev)); };

  const canAct = !!read && read.mode !== "refused" && read.grammar.length === 0;

  const doOpen = () => {
    try {
      onOpenCase(openedCaseFromAnswer(text, name));
      close();
    } catch (e) { setError((e as Error).message); }
  };

  const doApply = async () => {
    if (!read) return;
    const { next, changed, errors } = applyEdits(caseFiles, read.a.files);
    if (errors.length > 0) { setError(errors.join("\n")); return; }
    applyCaseFiles(next);
    const dir = localCaseDir(tutorialName);
    if (dir) {
      try { for (const p of changed) await writeCaseFile({ dir }, p, next.rawFiles![p]!); }
      catch (e) { setError(`Applied here, but not saved on disk: ${(e as Error).message}`); }
    }
    setApplied(changed);
    const hint = probablyMissingZero(next);
    setZeroHint(hint);
    //  Outlets and interior streams are estimated by the engine's -init0 and
    //  announced; no dialog.  (A missing feed is refused by name by -init0:
    //  the yellow alert below then stays as the offer.)
    if (hint.length > 0)
      window.dispatchEvent(new CustomEvent(EV_AUTO_COMPLETE_ZERO, { detail: { runAfter: false } }));
  };

  const copyErrors = () => {
    if (!read) return;
    const lines = read.grammar.map((m) => `${m.f.path}: ${m.msg}`);
    void navigator.clipboard?.writeText(lines.join("\n"));
  };

  const link = (label: string, ev: string) => (
    <Text size="xs" c="dimmed" component="a" href="#"
      onClick={(e: MouseEvent) => { e.preventDefault(); fire(ev); }}>
      {label}
    </Text>
  );

  return (
    <Modal opened={opened} onClose={close} size="lg" centered
      title={<Text fw={600}>Open Case from AI answer</Text>}>
      <Stack gap="xs">
        <Text size="sm">Paste your assistant's whole reply.</Text>
        <Textarea
          placeholder="=== FILE: system/controlDict ===  …  === END FILE ==="
          autosize minRows={6} maxRows={14} data-autofocus
          value={text}
          onChange={(e) => { setText(e.currentTarget.value); setError(null); setApplied(null); }}
          styles={{ input: { fontFamily: "monospace", fontSize: 12 } }}
        />
        <Group gap="md">
          {link("I have a .zip instead", "choupo:welcome:open-zip")}
          {link("Copy the open case for my assistant", EV_OPEN_CLIPBOARD)}
        </Group>

        {read && (
          <Stack gap={4}>
            {read.marks.map(({ f, mark, msg }) => (
              <Group key={f.path} gap={6} wrap="nowrap" align="flex-start">
                <Badge size="sm" variant="light" color={mark === "ok" ? "teal" : "red"}
                  styles={{ root: { textTransform: "none" } }}>
                  {mark === "ok" ? "ok" : mark === "cut" ? "cut off" : "grammar"}
                </Badge>
                <Text size="xs" ff="monospace">{f.path}</Text>
                {msg && <Text size="xs" c="red">{msg}</Text>}
              </Group>
            ))}
            {read.a.fenceFiles > 0 && (
              <Text size="xs" c="dimmed">
                Removed code-fence lines from {read.a.fenceFiles} file(s).
              </Text>
            )}
            {read.mode === "case" && (
              <Text size="sm" fw={600}>A complete case: {read.a.files.length} files</Text>
            )}
            {read.mode === "changes" && (
              <Text size="sm" fw={600}>
                Changes to {shownCaseName}: {read.a.files.length} files
                ({read.a.files.map((f) => f.path).join(", ")})
              </Text>
            )}
          </Stack>
        )}

        {read?.refusal && (
          <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />} p="xs"
            title="Not opened">
            <Text size="xs" style={{ whiteSpace: "pre-wrap" }}>{read.refusal}</Text>
          </Alert>
        )}
        {read && read.grammar.length > 0 && (
          <Button size="xs" variant="default" onClick={copyErrors}>
            Copy the errors for your assistant
          </Button>
        )}
        {error && (
          <Alert color="red" variant="light" icon={<IconAlertTriangle size={16} />} p="xs">
            <Text size="xs" style={{ whiteSpace: "pre-wrap" }}>{error}</Text>
          </Alert>
        )}
        {applied && (
          <Alert color="teal" variant="light" icon={<IconCheck size={16} />} p="xs"
            title={`Applied ${applied.length} file(s)`}>
            <Text size="xs">
              {tutorialName.startsWith("local:")
                ? "Saved in the case on disk."
                : "Changed in this session only; File, Download case (.zip) keeps it."}
            </Text>
          </Alert>
        )}
        {zeroHint.length > 0 && (
          <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={16} />} p="xs"
            title="0/ looks incomplete">
            <Text size="xs">
              No state file in 0/ for: {zeroHint.join(", ")}.  The engine completes it when you press Run.
            </Text>
            <Button mt={6} size="xs" variant="default" data-complete-zero-offer
              onClick={() => window.dispatchEvent(new CustomEvent(EV_OFFER_COMPLETE_ZERO,
                { detail: { hint: zeroHint } }))}>
              Complete 0/…
            </Button>
          </Alert>
        )}

        {read?.mode === "case" && (
          <TextInput size="xs" label="Case name" value={name} placeholder={read.proposed}
            onChange={(e) => setName(e.currentTarget.value)} />
        )}
        <Text size="xs" c="dimmed">The engine checks the rest when you press Run.</Text>
        <Group justify="flex-end">
          {read?.mode === "changes" ? (
            <Button leftSection={<IconClipboardCheck size={16} />} disabled={!canAct}
              onClick={() => void doApply()}>
              Apply to {shownCaseName}
            </Button>
          ) : (
            <Button leftSection={<IconClipboardCheck size={16} />}
              disabled={!canAct || read?.mode !== "case"} onClick={doOpen}>
              Open case
            </Button>
          )}
        </Group>
      </Stack>
    </Modal>
  );
}
