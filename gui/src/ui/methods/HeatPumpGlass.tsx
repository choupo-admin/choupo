// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The glass heat pump inside the chapter "How a heat pump works" (C1010): the
 *  scene of experiments/heatPump3d on the SAME run object the chapter's cards
 *  read, beside the second view of the chapter's knob panel (one state, one
 *  engine run).  The scene loads when its step is on screen; the flat
 *  schematic is the fallback without WebGL2 and stays under the scene.
 */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Stack, Text } from "@mantine/core";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { OriginMark } from "./origin.js";
import { HP_BANNER, badgeRows, organCard, sceneState, HP_GRIPS, type Organ } from "./experiments/heatPump3d/heatPumpScene.js";
import { HEATPUMP_WITNESS, type KnobSpec, type KnobValues } from "./heatPumpCycleFacts.js";

const HeatPump3D = lazy(() => import("./experiments/heatPump3d/HeatPump3D.js"));

export function HeatPumpGlass({ cycle, dome, knobs, schematic, busy, values, onCommit, err }: {
  cycle: RunResult | null; dome: RunResult | null; knobs: ReactNode; schematic: ReactNode; busy: boolean;
  values: KnobValues; onCommit: (id: KnobSpec["id"], v: number) => void; err: string | null;
}): JSX.Element {
  const [organ, setOrgan] = useState<Organ>("compressor");
  const [seen, setSeen] = useState(false);
  const host = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = host.current;
    if (seen || !el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);
  const s = sceneState(cycle, dome);
  return (
    <Stack gap="xs" data-glass-heatpump="">
      <Box ref={host}>
        <OriginMark of={["engine", "page"]} run={{ mode: "live", case: HEATPUMP_WITNESS, busy, runKey: "cycle" }}
          note="the cycle run's rows; the condenser's zone split, the liquid share after the valve and both coefficients of performance are the page's arithmetic on them" />
        {s && seen ? (
          <Suspense fallback={<Text size="xs" c="dimmed">loading the glass view</Text>}>
            <HeatPump3D state={s} title={`Picked: ${organ}`} card={[...badgeRows(cycle), ...organCard(cycle, dome, organ)]} onPick={setOrgan}
              grips={{ specs: HP_GRIPS, values, onCommit: (id, v) => onCommit(id as KnobSpec["id"], v) }} fallback={schematic} />
          </Suspense>
        ) : (
          <Text size="xs" c="dimmed" data-glass-banner="">{HP_BANNER}</Text>
        )}
      </Box>
      <Text size="xs" c="dimmed" data-glass-solving="">{busy ? "solving the cycle" : "Drag an orange part and release it: the engine solves the cycle again."}</Text>
      {/* the same five values by number; it opens by itself when the engine answers with an error, so that its sentence is read */}
      <details key={err ? "error" : "ok"} open={!!err} data-knobs-by-number="">
        <summary><Text span size="sm">Set the same five values by number</Text></summary>
        {knobs}
      </details>
    </Stack>
  );
}
