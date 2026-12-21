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

/**
 * RunReplay -- after a run, the sequence the ENGINE recorded, played slower
 * (C568).  A small control in the run-summary strip: play/pause, a scrubber
 * over the recorded events, a speed.  The unit at the cursor lights on the
 * canvas (SolvingHalo reads the same store cursor); beside it, the engine's
 * own pass, phase, milliseconds, and the tear residual of the latest recycle
 * iteration -- all read from the log by case/runProgress.ts `replayAt`.
 * Nothing here is invented: no event is added, reordered or timed by us; the
 * speed only sets how long each recorded event is held on screen.
 * Runner, not editor (docs/ai/gui-credo.md): a read-only control, no tree.
 */
import { useEffect, useState } from "react";
import { ActionIcon, Group, SegmentedControl, Slider, Text } from "@mantine/core";

import { useStore } from "../state/store.js";
import { replayAt } from "../case/runProgress.js";

const HOLD_MS = { "1x": 600, "2x": 300, "4x": 150 } as const;

export function RunReplay() {
  const replay = useStore((s) => s.runReplay);
  const cursor = useStore((s) => s.replayCursor);
  const setCursor = useStore((s) => s.setReplayCursor);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<keyof typeof HOLD_MS>("1x");
  const n = replay?.sequence.length ?? 0;

  useEffect(() => {
    if (!playing || !replay) return;
    const t = setTimeout(() => {
      const next = (cursor ?? -1) + 1;
      if (next >= n) { setPlaying(false); return; }
      setCursor(next);
    }, HOLD_MS[speed]);
    return () => clearTimeout(t);
  }, [playing, cursor, speed, n, replay, setCursor]);
  //  leaving the page (new run, reset) must not leave a unit lit
  useEffect(() => () => setCursor(null), [setCursor]);

  if (!replay || n === 0) return null;
  const at = cursor !== null ? replayAt(replay, cursor) : null;
  const e = at?.event ?? null;

  return (
    <Group data-run-replay="" gap={8} wrap="nowrap" style={{ flex: "0 1 auto", minWidth: 0 }}>
      <ActionIcon size="sm" variant="light" aria-label={playing ? "Pause the replay" : "Replay the engine's sequence"}
        onClick={() => {
          if (playing) { setPlaying(false); return; }
          if (cursor === null || cursor >= n - 1) setCursor(0);
          setPlaying(true);
        }}>
        <Text size="xs">{playing ? "||" : "▶"}</Text>
      </ActionIcon>
      <Slider size="xs" w={140} min={0} max={n - 1} step={1} value={cursor ?? 0}
        label={null} aria-label="Replay position"
        onChange={(v) => { setPlaying(false); setCursor(v); }} />
      <SegmentedControl size="xs" style={{ flexShrink: 0 }} value={speed} data={["1x", "2x", "4x"]}
        onChange={(v) => setSpeed(v as keyof typeof HOLD_MS)} />
      <Text size="xs" ff="monospace" data-replay-readout="" truncate>
        {e
          ? `${cursor! + 1}/${n} ${e.name} (${e.type}) ${e.phase} sweep ${e.pass}` +
            (e.ms !== null ? `, ${e.ms.toFixed(1)} ms (engine)` : "") +
            (at!.tear ? ` · tear residual ${at!.tear.residual.toExponential(2)} at iteration ${at!.tear.iter}` : "") +
            (at!.probes > 0 ? ` · ${at!.probes} Newton probe sweeps so far` : "")
          : `Replay the ${n} unit runs the engine recorded, slower`}
      </Text>
    </Group>
  );
}
