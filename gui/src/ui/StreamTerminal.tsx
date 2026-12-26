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
  Stream terminal node (feed source / product sink).
\*---------------------------------------------------------------------------*/

import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Group, Stack, Text, Tooltip, useComputedColorScheme } from "@mantine/core";
import { IconBolt } from "@tabler/icons-react";

import type { StreamSpec } from "../case/types.js";
import { dutyUtilityLabel, type DutyAllocationFacts } from "../case/dutyUtility.js";
import { DUTY_TIER_COLOUR } from "../case/dutySign.js";
import { scalarToSI } from "../dict/scalarSI.js";
import { useStore } from "../state/store.js";
import { dutyText } from "../case/resultUnits.js";
import { inkFor, phaseColor as phaseColorFor } from "./plotting/palette.js";
import { ink } from "../theme/inks.js";
import { ColumnPartLink } from "./ColumnPartLink.js";

/** One home for the stub card background (duty and energy stubs share it). */
const STUB_BACKGROUND = "light-dark(var(--mantine-color-white), rgba(0,0,0,0.35))";
import { terminalCardStyle, TERMINAL_BORDER } from "./nodeCard.js";
import {
  formatFlow,
  formatTemperature,
  formatPressure,
  temperatureLabel,
  pressureLabel,
  flowBasis,
  type FlowUnit,
  type TemperatureUnit,
  type PressureUnit,
} from "../state/displayUnits.js";

interface StreamTerminalData {
  name: string;
  role: "feed" | "product";
  stream: StreamSpec | null;
  /** Phase colour from the latest run, if any.  Drives the border so the
   *  eye traces a stream end-to-end (terminal border + edge stroke). */
  phaseColor?: string;
  /** Phase label ("liquid", "vapour", "slurry",...) -- shown as a
   *  small chip when present. */
  phaseLabel?: string;
  /** Compact phase GLYPH (L / V / 2φ / S+L / S) shown coloured on the chip
   *  header, with the full word on hover -- less verbose than the word, never
   *  colour-alone (accessibility). */
  phaseGlyph?: string;
  /** Utility category from the latest run (e.g. "steamLP", "coolingWater").
   *  Non-undefined means this terminal is a plant utility, not a process
   *  feed/product -- shown with a bolt icon + the category name. */
  utilityCategory?: string;
  /** Resolved conditions from the latest converged run (F kmol/s, F_mass
   *  kg/s, T K, P Pa).  Preferred over the dict spec so a utility stream
   *  whose T comes from the catalogue reads its real value, not 0. */
  resolved?: { F: number; F_mass?: number; F_solid_mass?: number; T: number; P: number; vf?: number };
  /** Deterministic PFD stream number (GUI-derived) + whether the SHOW toggle
   *  wants it rendered.  A small badge before the name; the same number keys
   *  the Streams table. */
  streamNumber?: number;
  showNumbers?: boolean;
  /** For a renamed boundary outlet: the child-qualified origin
   *  (e.g. "DRYING/ExhaustClean") shown as a subordinate "from ..." line so
   *  the rename is visible, never silent. */
  streamOrigin?: string;
  /** A dynamic feed whose T_in is actuated by a controller, scrubbed to an
   *  instant the engine has NOT yet given a live `.feed` face: the shown
   *  conditions are the NOMINAL inlet{} the disturbance drives -- tag it
   *  honestly (no silent crutch) so the student knows the value is driven. */
  feedDrivenTag?: boolean;
  /** Distillation duty stub: "reboiler" (heating, docks at the column's
   *  base) or "condenser" (cooling, top).  dutyKW is filled post-run from
   *  the column's Q_reboiler_kW / Q_condenser_kW KPI. */
  dutyPort?: "reboiler" | "condenser" | "Q" | "power" | "jacket" | (string & {});
  /** The unit the stub is docked to. */
  ownerUnit?: string;
  /** "unknown": a single duty whose sign the declaration does not fix --
   *  drawn neutral until the run says (case/dutySign.ts). */
  tier?: "heating" | "cooling" | "power" | "unknown";
  /** The side of its unit the stub docks on (toGraph `dutyQSide`): its
   *  handle faces the unit from there, whatever sign the run later shows. */
  dockSide?: "above" | "below";
  dutyKW?: number;
  /** A NAMED duty (dutyTypes.ts `namedDuties`): the kpi that carries it. */
  dutyKpi?: string;
  /** Utility the case DECLARES for this duty: on a column port
   *  (operation.<port>.utility) or, for a single-duty unit, `utility <name>;`
   *  beside its `type` (C52).  When absent the allocation picks one by
   *  temperature level -- never a credit, which only a declaration earns. */
  utilityName?: string;
  /** The latest run's allocation FACTS for this duty (the solver's
   *  utilityAllocation row) --- authoritative; shown in preference to the
   *  declared utilityName once a run exists.  The row is passed whole and
   *  `case/dutyUtility.ts` decides what the card says, from the TYPED
   *  `allocated`/`carried` flags.  It used to be the rendered `utility`
   *  string, which is a NAME field the engine also fills with PROSE when
   *  there is no name -- so the card drew
   *  `(carried: its own process streams (heatExchanger))` in a slot sized
   *  for `steamLP`. */
  dutyAlloc?: DutyAllocationFacts;
  dutyEurH?: number;
  /** An UNPAIRED energy port of ownerUnit (an energyOutputs entry no unit
   *  consumes, or an energyInputs entry with no producer unit): drawn as a stub
   *  on an energy wire.  `energyKW` is the run's own kpi, never computed. */
  energyStub?: { dir: "out" | "in"; kind: "work" | "heat"; quantity?: string };
  energyKW?: number;
  /** Before a run, a PRODUCT terminal's values are its 0/ file -- the
   *  solver's SEED for a stream a unit produces, not a result -- and are
   *  marked as such (DEV.md 4c C168). */
  seed?: boolean;
  [key: string]: unknown;
}

export function StreamTerminal({ data, selected }: NodeProps) {
  const { name, role, stream, phaseColor, phaseLabel, phaseGlyph, utilityCategory, resolved,
          streamNumber, showNumbers, streamOrigin, feedDrivenTag,
          dutyPort, dutyKpi, ownerUnit, tier, dockSide, dutyKW, utilityName, dutyAlloc, dutyEurH, seed,
          energyStub, energyKW } =
    data as StreamTerminalData;
  const prefs = useStore((s) => s.displayPrefs);
  const ui = useComputedColorScheme("light");

  //  An unpaired energy port: work/heat that crosses the boundary with no
  //  partner unit.  Dashed like the energy wire it sits on; the value is the
  //  run's own kpi (the same number the unit report prints).
  if (energyStub) {
    const isWork = energyStub.kind === "work";
    const color = isWork ? ink("work") : ink("heat");   // semantic tokens, per mode
    const word = `${isWork ? "WORK" : "HEAT"} ${energyStub.dir}`;
    const sym = energyStub.quantity ? (isWork && energyStub.quantity === "W_shaft" ? "W" : energyStub.quantity) : (isWork ? "W" : "Q");
    return (
      <div
        data-testid="energy-stub"
        style={{
          background: STUB_BACKGROUND,
          border: `1.5px dashed ${color}`, borderRadius: 8, padding: "5px 9px", minWidth: 96,
          fontFamily: "Inter, sans-serif",
          boxShadow: selected ? `0 0 0 2px ${color}` : "none",
        }}
      >
        {energyStub.dir === "out"
          ? <Handle type="target" position={Position.Top} style={{ background: color, width: 8, height: 8 }} />
          : <Handle type="source" position={Position.Top} style={{ background: color, width: 8, height: 8 }} />}
        <Group gap={5} wrap="nowrap">
          <Text size="13px" data-legible-primary="" aria-label={word}>{isWork ? "⚡" : "♨"}</Text>
          <Text size="11px" fw={700} ff="monospace" tt="uppercase"
                style={{ color, letterSpacing: 0.4 }}>{word}</Text>
          <Text size="11px" fw={600} ff="monospace" c="dimmed">{name}</Text>
        </Group>
        <Text size="xs" c="dimmed" ff="monospace">
          {energyKW !== undefined && Number.isFinite(energyKW)
            ? `${sym} = ${energyKW > 0 ? "+" : ""}${dutyText(energyKW, 1, prefs)}`
            : "value after run"}
        </Text>
      </div>
    );
  }

  // Distillation duty stub (reboiler / condenser): a compact tier-coloured
  // marker docked to the column's base / top, with its source handle
  // pointing at the column.  Conveys "heat at the base, cold at the top".
  if (dutyPort) {
    const isPower = tier === "power";
    const heating = tier === "heating";
    const unknown = tier === "unknown";
    //  the scheme's own ink (palette.ts `inkFor`): the dark-canvas hues
    //  measured 1.9-2.3:1 on the light canvas (C168 audit)
    const color = inkFor(isPower ? "#9775fa" : DUTY_TIER_COLOUR[heating ? "heating" : unknown ? "unknown" : "cooling"], ui);
    const icon = isPower ? "⚡" : heating ? "♨" : unknown ? "±" : "❄";
    // Stub docks below the unit for heating + power + an unknown sign
    // (handle points up), above for cooling -- or wherever toGraph docked
    // it (`dockSide`), so a sign the run reveals never turns the handle
    // away from the unit.  W (shaft work) for the power tier, Q otherwise.
    const handleTop = dockSide !== undefined ? dockSide === "below" : heating || isPower || unknown;
    const valLabel = isPower ? "W" : "Q";
    const service = dutyUtilityLabel(dutyAlloc, utilityName);
    return (
      <div
        style={{
          //  its OWN surface (an indicator over the canvas carries one,
          //  gui-credo): a dark tint on the dark canvas, white on the light
          background: STUB_BACKGROUND,
          border: `1.5px dashed ${color}`,
          borderRadius: 8,
          padding: "5px 9px",
          minWidth: 96,
          fontFamily: "Inter, sans-serif",
          boxShadow: selected ? `0 0 0 2px ${color}` : "none",
        }}
      >
        <Handle type="source"
          position={handleTop ? Position.Top : Position.Bottom}
          style={{ background: color, width: 8, height: 8 }} />
        <Group gap={5} wrap="nowrap">
          {/* PRIMARY for the legibility floor: the icon is the duty's SIGN
              (heating, cooling, power) said without colour, so the overview
              keeps it (C168 slice 2) */}
          <Text size="13px" data-legible-primary="" aria-label={isPower ? "power" : heating ? "heating" : unknown ? "sign after run" : "cooling"}>{icon}</Text>
          <Text size="11px" fw={700} ff="monospace" tt="uppercase"
                style={{ color, letterSpacing: 0.4 }}>
            {(dutyPort === "condenser" || dutyPort === "reboiler") && ownerUnit
              ? <ColumnPartLink unit={ownerUnit} part={dutyPort as "condenser" | "reboiler"}>{dutyPort}</ColumnPartLink>
              //  a single duty says its KIND once its sign is known (C716)
              : dutyPort === "Q" ? (heating ? "heating" : unknown ? "duty" : "cooling") : dutyPort?.replace(/([a-z])([A-Z])/g, "$1 $2")}
          </Text>
          {/*  ONE WORD, and the sentence in the tooltip.  The run's typed
               facts win over the declared name; where the engine has prose
               to add ("its own process streams (heatExchanger)"), it is the
               TITLE, never the label -- the same rule D13 gave the case
               description.  */}
          {/*  a named duty's own name fills the line; its utility is in the tooltip  */}
          {service && dutyKpi === undefined && (
            <Text size="11px" fw={600} ff="monospace" c="dimmed"
                  title={service.detail ?? undefined}
                  style={service.detail ? { cursor: "help",
                          textDecoration: "underline dotted",
                          textUnderlineOffset: 2 } : undefined}>
              {service.word}
            </Text>
          )}
        </Group>
        <Text size="xs" c="dimmed" ff="monospace"
              title={dutyKpi !== undefined && service ? service.detail ?? service.word : undefined}>
          {dutyKW !== undefined && Number.isFinite(dutyKW)
            ? `${valLabel} = ${dutyKW > 0 ? "+" : ""}${dutyText(dutyKW, 1, prefs)}`
            : isPower ? "electricity" : heating ? "heating" : unknown ? "sign after run" : "cooling"}
          {dutyKpi === undefined && dutyEurH !== undefined && Number.isFinite(dutyEurH) && dutyEurH !== 0
            ? `  ·  ${dutyEurH.toFixed(1)} €/h`
            : ""}
        </Text>
      </div>
    );
  }

  const isFeed = role === "feed";
  const isUtility = utilityCategory !== undefined && utilityCategory !== "";

  // The phase palette hues are tuned for a DARK canvas; on a white (light-mode)
  // chip the bright cyan/orange wash out.  onChip darkens a phase colour for
  // light mode (color-mix toward black) while keeping the bright hue on dark,
  // so the glyph / L / V / border stay legible in BOTH themes.
  //  The phase colours are resolved PER SCHEME now (palette.ts, C168 slice
  //  2: the light set already holds 3.8:1 on white), so the chip takes them
  //  as given; the 58 % darkening was the light scheme's old workaround.
  const onChip = (c: string) => c;

  // Phase colour is SEMANTIC -- it never changes on selection.
  // Selection signals through a halo box-shadow ring in the project
  // accent; the phase-coloured border underneath stays put.
  const borderColor = phaseColor ? onChip(phaseColor) : TERMINAL_BORDER;
  // Solid border once we have a phase (post-run); dashed otherwise so
  // the pre-run terminal still reads as a boundary marker, not a unit.
  // Two-phase: show the L/V fractions INLINE after the name (L then V, each in
  // its own phase colour); single-phase shows just the glyph.  vf is the engine
  // flash result (post-run); no repetition on the state line below.
  const vfVal = resolved?.vf;
  const isTwoPhase = vfVal !== undefined && vfVal > 0.001 && vfVal < 0.999;
  const liqColor = onChip(phaseColorFor("liquid", prefs.colorScheme, ui));
  const vapColor = onChip(phaseColorFor("vapour", prefs.colorScheme, ui));

  return (
    //  THE PILL IS SHARED WITH THE WORKFLOW'S FEEDS AND PRODUCTS
    //  (ui/nodeCard.ts, DEV.md 4c C172 slice 3b).
    <div style={terminalCardStyle(!!selected, borderColor, !!phaseColor)}>
      {isFeed ? null : <Handle type="target" position={Position.Left} />}
      <Stack gap={2}>
        {/* FEED / PRODUCT dropped -- redundant: the flowsheet's edge arrows + the
            boundary position already say which is which (Vitor 2026-06-14). Only
            the utility marker stays (it is NOT derivable from the topology). */}
        {isUtility && (
          <Group gap={2} wrap="nowrap">
            <IconBolt size={11} color="var(--mantine-color-yellow-5)" />
            <Text size="11px" fw={600} ff="monospace"
                  style={{ color: "light-dark(var(--mantine-color-yellow-9), var(--mantine-color-yellow-3))", letterSpacing: 0.4 }}>
              {utilityCategory}
            </Text>
          </Group>
        )}
        {/* Name + phase GLYPH right after it, coloured by the engine's phase
            semantic, full word on hover.  V vapour, L liquid, S solid, 2φ
            two-phase, S+L slurry (VLLE L1/L2 = a later slice). */}
        <Group gap={6} wrap="nowrap" align="center">
          {showNumbers && streamNumber !== undefined && (
            <span style={{
              display: "inline-flex", alignItems: "center", justifyContent: "center",
              minWidth: 18, height: 18, padding: "0 4px", borderRadius: 9,
              fontSize: 11, fontWeight: 700, fontFamily: "monospace", lineHeight: 1,
              color: "light-dark(#fff, #111)",
              background: "light-dark(var(--mantine-color-gray-7), var(--mantine-color-gray-4))",
            }}>{streamNumber}</span>
          )}
          <Text size="md" fw={700} c="var(--mantine-color-text)" data-legible-primary="">
            {name}
          </Text>
          {isTwoPhase ? (
            // Two-phase: L and V with their fractions, inline after the name,
            // each in its own phase colour.  No repetition on the line below.
            <Text size="sm" fw={700} ff="monospace" c="dimmed" style={{ letterSpacing: 0.3 }}>
              <span style={{ color: liqColor }}>L {(1 - (vfVal as number)).toFixed(2)}</span>
              {" · "}
              <span style={{ color: vapColor }}>V {(vfVal as number).toFixed(2)}</span>
            </Text>
          ) : phaseGlyph ? (
            <Tooltip label={phaseLabel ?? ""} disabled={!phaseLabel} withArrow openDelay={200}>
              <Text size="sm" fw={700} ff="monospace" data-phase-glyph={phaseGlyph} data-legible-primary=""
                    aria-label={phaseLabel}
                    style={{ color: phaseColor ? onChip(phaseColor) : undefined, letterSpacing: 0.3, cursor: "default" }}>
                {phaseGlyph}
              </Text>
            </Tooltip>
          ) : null}
        </Group>
        {/* Renamed boundary outlet: show the child origin so the rename is
            visible (the dict name stays primary; this is the subordinate
            "where it came from" -- forum 2026-06-15, no silent crutch). */}
        {streamOrigin && (
          <Text size="11px" c="dimmed" ff="monospace" style={{ letterSpacing: 0.2 }}>
            from {streamOrigin}
          </Text>
        )}
        {feedDrivenTag && (
          <Text size="11px" ff="monospace"
                style={{ color: "light-dark(var(--mantine-color-yellow-9), var(--mantine-color-yellow-4))", letterSpacing: 0.2 }}>
            nominal — driven
          </Text>
        )}
        {seed && (stream || resolved) && (
          <Tooltip withArrow multiline maw={300} openDelay={200}
            label="The values below are this stream's 0/ file: the solver's starting value for a stream a unit produces, not a result.  Run the flowsheet to replace them.">
            <Text size="11px" ff="monospace" fw={700} data-seed=""
                  style={{ color: "var(--mantine-color-dimmed)", letterSpacing: 0.4, cursor: "help",
                           textTransform: "uppercase" }}>
              seed (0/), not a result
            </Text>
          </Tooltip>
        )}
        {(stream || resolved) && (
          <Text size="xs" c="dimmed" ff="monospace" fs={seed ? "italic" : undefined}>
            {/* T AND P always, no F=/T=/P= prefixes (Vitor 2026-06-11): the
                units already name each quantity -- kg/h is a flow, degC a
                temperature, bar a pressure.  Just the state, clean. */}
            {formatFlowFor(prefs.flow, resolved, stream)}
            {" "}· {formatTfor(prefs.temperature, resolved?.T ?? scalarToSI(stream?.T))}{" "}{temperatureLabel(prefs.temperature)}
            {" "}· {formatPfor(prefs.pressure, resolved?.P ?? scalarToSI(stream?.P))}{" "}{pressureLabel(prefs.pressure)}
          </Text>
        )}
      </Stack>
      {isFeed ? <Handle type="source" position={Position.Right} /> : null}
    </div>
  );
}

// Flow label honouring the molar/mass basis the student picked.  Molar
// reads the SI molar flow (kmol/s); mass reads F_mass (kg/s), which only
// the run result carries --- so pre-run on a mass basis we show "—".
// THE RUN'S F AND F_mass ARE THE OVERALL STREAM, SOLIDS INCLUDED: the
// result's own `streamsNote` (src/result/ResultEmitter.cpp, the one-stream-
// one-semantics contract of 2026-08-08) says F/F_mass describe the whole
// material and `F_solid_mass` merely LOCATES the solid part of it.  This
// label used to ADD the solid part on top, from the days when the engine's
// F was fluid-only (a crystalliser's pure-solid `crystals` then read 0), and
// kept adding after the engine moved: every solid-carrying stream read
// twice its flow -- solidDryer01's drySolid 20.2 kmol/h on the card beside
// 10.2 in the Streams table, donepezil01's eleven solid feeds all doubled
// (DEV.md 4c C266 S1 / C269).  The card now draws the engine's total once;
// a test holds it to the Streams table on a solid-carrying witness.
// ZERO IS DATA, "—" IS ABSENCE: a stream a loaded RUN resolved to zero
// flow (a subsaturated flash's empty vapour) reads "0", never "—" --
// the dash is reserved for a value nobody has computed or authored yet.
export function formatFlowFor(
  flow: FlowUnit,
  resolved: { F: number; F_mass?: number; F_solid_mass?: number } | undefined,
  stream: StreamSpec | null,
): string {
  if (flowBasis(flow) === "mass") {
    const si = resolved?.F_mass;
    if (si !== undefined && Number.isFinite(si) && si > 0) return `${formatFlow(si, flow)} ${flow}`;
    if (si !== undefined && Number.isFinite(si)) return `0 ${flow}`;
    // Pre-run on a mass basis we cannot know kg/h (it needs the molar mass the
    // solver computes) -- but the AUTHORED molar flow IS known, so show it
    // honestly in kmol/h rather than "—": a feed input is always visible.
    const molar = resolved?.F ?? scalarToSI(stream?.F);
    if (molar !== undefined && Number.isFinite(molar) && molar > 0) return `${formatFlow(molar, "kmol/h")} kmol/h`;
    return "—";
  }
  const si = resolved?.F ?? scalarToSI(stream?.F);
  if (si === undefined || !Number.isFinite(si)) return "—";
  if (si <= 0) return resolved !== undefined ? `0 ${flow}` : "—";
  return `${formatFlow(si, flow)} ${flow}`;
}

// Temperature label; treats a missing / non-physical (<= 0 K) value as "—".
function formatTfor(unit: TemperatureUnit, K: number | undefined): string {
  if (K === undefined || !Number.isFinite(K) || K <= 0) return "—";
  return formatTemperature(K, unit);
}

// Pressure label (shown when the canvas colours streams by pressure).
function formatPfor(unit: PressureUnit, Pa: number | undefined): string {
  if (Pa === undefined || !Number.isFinite(Pa) || Pa <= 0) return "—";
  return formatPressure(Pa, unit);
}
