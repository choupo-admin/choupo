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
  LessonPredict -- the prediction gate of a chapter (C535 S1).

  The student picks an option and commits; only then is the piece's content
  drawn.  The chapter reads the same commit with `usePredictionCommit(id)` and
  passes `null` as the witness to `useMethodRun` until it is set, so no engine
  result exists before the guess.  After the run the gate shows "You said ...
  / The engine shows ...", where `observed` is an ORDERING of engine numbers
  the chapter fills, never physics.  The commit lives in a small module store
  (so the chapter and the gate share it) and, as a convenience only, in
  localStorage, every access wrapped in try/catch.
\*---------------------------------------------------------------------------*/

import { useCallback, useState, useSyncExternalStore, type ReactNode } from "react";
import { Box, Button, Paper, Radio, Stack, Text } from "@mantine/core";

export interface Prediction {
  id: string;
  q: string;
  options: readonly string[];
  /** Which option the engine's numbers support; null while the run is pending. */
  observed?: number | null;
  /** The engine's own message when the run behind `observed` failed or was refused;
   *  with `observed` null it replaces "The engine is running ...". */
  failed?: string | null;
  /** Drawn beside "You said / The engine shows". */
  why?: string;
  /** Who answers when it is NOT the engine, e.g. "The books' tree gives" (C535: the origin of a
   *  number is said in the student's words; a rule of the page is not the engine).  Omitted:
   *  "The engine shows". */
  answeredBy?: string;
}

const KEY = (id: string): string => `choupo.lessonPredict.${id}`;
const store = new Map<string, number>();
const listeners = new Set<() => void>();
const looked = new Set<string>();

function readSaved(id: string): void {
  if (looked.has(id)) return;
  looked.add(id);
  try {
    const v = globalThis.localStorage?.getItem(KEY(id));
    if (v !== null && v !== undefined && /^\d+$/.test(v)) store.set(id, Number(v));
  } catch { /* storage blocked: the page works without it */ }
}

/** Test hook: forget every commit (the in-memory store; storage is not touched). */
export function resetPredictions(): void {
  store.clear();
  looked.clear();
  listeners.forEach((l) => l());
}

/** Commit a choice outside React (tests, a chapter's own button). */
export function commitPrediction(id: string, choice: number): void {
  store.set(id, choice);
  try { globalThis.localStorage?.setItem(KEY(id), String(choice)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

/** The committed option index of prediction `id`, or null before the commit. */
export function usePredictionCommit(id: string): number | null {
  const sub = useCallback((l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; }, []);
  const snap = (): number | null => { readSaved(id); return store.get(id) ?? null; };
  // The app is client-rendered (no hydration), so one snapshot serves both.
  return useSyncExternalStore(sub, snap, snap);
}


export function LessonPredict({ prediction, children }: { prediction: Prediction; children?: ReactNode }): JSX.Element {
  const committed = usePredictionCommit(prediction.id);
  const [pick, setPick] = useState<string | null>(null);
  const done = committed !== null;
  const observed = prediction.observed ?? null;
  return (
    <Stack gap="xs" data-lesson-predict={prediction.id} data-committed={done ? "true" : "false"}>
      <Paper withBorder p="sm" radius="sm">
        <Text size="sm" fw={600}>{prediction.q}</Text>
        <Radio.Group value={done ? String(committed) : pick} onChange={setPick} mt="xs">
          <Stack gap={4}>
            {prediction.options.map((o, i) => (
              <Radio key={i} value={String(i)} label={o} size="xs" disabled={done} />
            ))}
          </Stack>
        </Radio.Group>
        {!done && (
          <Box mt="xs">
            <Button size="xs" disabled={pick === null}
              onClick={() => { if (pick !== null) commitPrediction(prediction.id, Number(pick)); }}>
              Commit my prediction
            </Button>
            <Text size="xs" c="dimmed" mt={4}>{prediction.answeredBy ? "The answer waits for your prediction." : "The engine's answer waits for your prediction."}</Text>
          </Box>
        )}
        {done && (
          <Box mt="xs" data-lesson-predict-result="">
            <Text size="sm">
              You said: <b>{prediction.options[committed!]}</b>
              {observed !== null
                ? <> · {prediction.answeredBy ?? "The engine shows"}: <b>{prediction.options[observed]}</b></>
                : prediction.failed
                  ? <> · <span data-lesson-predict-failed="">The engine's run did not finish: {prediction.failed}</span></>
                  : <> · The engine is running ...</>}
            </Text>
            {observed !== null && prediction.why && <Text size="xs" c="dimmed" mt={2}>{prediction.why}</Text>}
          </Box>
        )}
      </Paper>
      {done && children}
    </Stack>
  );
}
