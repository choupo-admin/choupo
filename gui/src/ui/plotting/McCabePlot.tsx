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
  McCabePlot — the interactive McCabe-Thiele binary-distillation instrument.

  The equilibrium curve y*(x) arrives ALREADY COMPUTED by the engine (the
  T-x-y run's (x[c1], y_eq_c1) pairing — the REAL NRTL/UNIFAC/Wilson/EOS curve
  at constant P).  This component reads that frozen curve out of the CSV ONCE
  and then walks the staircase in pure TypeScript (case/mccabeThiele.ts) as the
  student turns R and q — 60 fps, NO WASM re-solve.  The curve only changes
  when P or the thermo model change (those legitimately reshape it, and the
  parent re-runs the engine then).

  The headline: drag R toward the red R_min tick and watch the staircase
  multiply into a wall slamming against the curve — the geometric reason you
  cannot distil below the minimum reflux, the thing a converged-number-in-a-box
  never shows.

  Glass-box honesty (a persistent caption): the operating lines are STRAIGHT
  because Constant Molar Overflow is assumed; y*(x) is the REAL model curve.
\*---------------------------------------------------------------------------*/

import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Alert, Badge, Box, Group, SegmentedControl, SimpleGrid, Slider, Stack, Switch, Text, Tooltip, useComputedColorScheme } from "@mantine/core";
import { IconExternalLink, IconRestore } from "@tabler/icons-react";

import { useStore } from "../../state/store.js";
import { paToDisplay, pressureLabel } from "../../state/displayUnits.js";
import { Plot, PLOT_COLORS, chromeText, PLOT_CONFIG, darkLayout } from "./plotly.js";
import {
  buildMccabe, defaultSpec, eqCurveFromTxyCsv, sweepReflux, type MccabeResult, type MccabeSpec,
} from "../../case/mccabeThiele.js";
import { REGIME_INFEASIBLE, REGIME_LIMITING, regimeSentence } from "../../case/refluxRegime.js";

// Past this container width the analyzer breathes into a two-column layout
// (x-y square left, control rail right) — the popped-out full-window form.
// Below it the single-column inline layout renders, so the inline Explorer
// (a narrow half-width column) is byte-identical to today — zero regression.
const WIDE_BREAKPOINT = 720;

const Q_DETENTS = [
  { value: 1, label: "1, liquid" },
  { value: 0, label: "0, vapour" },
];

export function McCabePlot(
  { csv, compA, compB, P, onPopOut, allowWide = false, fill = false, workedExample }:
  { csv: string; compA: string; compB: string; P: number; onPopOut?: () => void;
    /** The page's WORKED EXAMPLE (the reference specification at `multiple` x R_min): the figure opens on it,
     *  says so while the state equals it, and offers a one-click reset once the reader has moved a control
     *  (review 2026-12-18, 3.2: the text solved R = 1.440 while the chart opened at R = 2.00). */
    workedExample?: { multiple: number };
    /** Permit the two-column wide layout (the popped-out full-window form).  The
     *  inline Explorer leaves this false so it stays single-column — zero
     *  regression — even when its VIEW region is itself wide. */
    allowWide?: boolean;
    /** The figure fills a viewport of its own (the full-window tab).  Everywhere
     *  else it is part of a page and takes the height its content needs: inside a
     *  box of fixed height the controls were drawn over the legend (Vítor,
     *  2026-12-21). */
    fill?: boolean },
) {
  // Read the engine's equilibrium curve y*(x) out of the T-x-y CSV.  This is
  // the ONLY bridge from physics — everything below is pure geometry.
  const curve = useMemo(() => eqCurveFromTxyCsv(csv, compA), [csv, compA]);

  // Measure the container so the layout switches to two-column when wide (the
  // popped-out full-window form) and stays single-column inline.  ONE component,
  // an internal breakpoint renders both — no prop changes ripple out.
  const wrapRef = useRef<HTMLDivElement>(null);
  const [measuredWide, setMeasuredWide] = useState(false);
  useEffect(() => {
    const el = wrapRef.current;
    if (!allowWide || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) setMeasuredWide(e.contentRect.width >= WIDE_BREAKPOINT);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [allowWide]);
  const wide = allowWide && measuredWide;
  const filled = fill && wide;

  // SET values (the problem statement): a sharp split by default.
  const [xD, setXD] = useState(0.95);
  const [xW, setXW] = useState(0.05);
  const [xF, setXF] = useState(0.5);
  const [totalCondenser, setTotalCondenser] = useState(true);
  // KNOBS (the consequence you feel continuously).
  const [R, setR] = useState(workedExample ? workedExample.multiple : 2.0);
  const [q, setQ] = useState(1.0);
  const [eff, setEff] = useState(1.0);     // Murphree tray efficiency E_MV (1 = ideal stages)
  const [useFactor, setUseFactor] = useState(!!workedExample); // R vs R/R_min binding
  const [tab, setTab] = useState<"construction" | "sensitivity">("construction");

  if (!curve) {
    return (
      <Box style={{ padding: 16 }}>
        <Text size="sm" c="dimmed">
          Computing the binary equilibrium curve y*(x)… (needs the T-x-y run's
          y_eq_{compA} column).
        </Text>
      </Box>
    );
  }

  // R_min for THIS q, computed from the frozen curve (cheap, geometry only).
  const rMinForQ = useMemo(() => {
    const base: MccabeSpec = { xF, xD, xW, R, q, totalCondenser, partialReboiler: true };
    return buildMccabe(curve, base).rMin;
  }, [curve, xF, xD, xW, q, totalCondenser, R]);

  // When the "× R_min" binding is on, the slider sets R/R_min; convert to R.
  const effectiveR = useFactor ? Math.max(0, R) * rMinForQ : R;
  const spec: MccabeSpec = { xF, xD, xW, R: effectiveR, q, totalCondenser, partialReboiler: true, efficiency: eff };
  const res: MccabeResult = useMemo(() => buildMccabe(curve, spec), [curve, xF, xD, xW, effectiveR, q, totalCondenser, eff]);

  // approach-to-pinch: 0 (far) → 1 (at the cliff).  Fills + reddens.
  const approach = res.rMin > 1e-9 ? Math.max(0, Math.min(1, res.rMin / Math.max(effectiveR, res.rMin))) : 0;

  // The plot pane — banners + the x-y square (or the N(R) sensitivity plot).
  // Wide: it takes the left ~60% and the square fills it; inline: it sits above
  // the controls at flex:1.
  const plotPane = (
    <Stack gap="sm" style={{ flex: wide ? "1 1 60%" : "0 0 auto", minWidth: 0, ...(filled ? { minHeight: 0, height: "100%" } : {}) }}>
      {/* THE banners — never a silent failure; the geometry of why is announced. */}
      {res.azeotrope && (
        <Alert color="orange" variant="light" title="Azeotrope: the staircase does not cross y = x" py={6}>
          <Text size="xs">
            The equilibrium curve meets the 45° line at x ≈ {res.azeotrope.x.toFixed(3)}; no step of the
            staircase crosses it. A simple column at this pressure delivers no product beyond the azeotrope
            (ethanol/water: about 89 mol% ethanol). The construction requires the feed and both product
            compositions on one side of it.
          </Text>
        </Alert>
      )}
      {res.regime === "infeasible" && (
        <Alert color="red" variant="light" title={REGIME_INFEASIBLE} py={6} data-regime="infeasible">
          <Text size="xs">
            R = {effectiveR.toFixed(3)} is below R_min(q) = {res.rMin.toFixed(3)}: the rectifying line passes
            above the equilibrium curve{res.pinch ? ` at x ≈ ${res.pinch.x.toFixed(3)}` : ""}, so no number of
            stages reaches the specified products. A finite count requires R &gt; R_min.
          </Text>
        </Alert>
      )}
      {res.regime === "limiting" && (
        <Alert color="orange" variant="light" title={REGIME_LIMITING} py={6} data-regime="limiting">
          <Text size="xs">
            R = {effectiveR.toFixed(3)} equals R_min(q) = {res.rMin.toFixed(3)} within the resolution of the
            construction: the operating line touches the equilibrium curve{res.pinch ? ` at the pinch x ≈ ${res.pinch.x.toFixed(3)}` : ""}
            {" "}and the steps shorten without limit.
          </Text>
        </Alert>
      )}
      {res.regime === "interrupted" && (
        <Alert color="orange" variant="light" title="Construction interrupted" py={6} data-regime="interrupted">
          <Text size="xs">{regimeSentence("interrupted", res.stepsDrawn, "limit")}</Text>
        </Alert>
      )}

      <Box data-mccabe-figure="" style={{ position: "relative", ...(filled ? { flex: 1, minHeight: 360 } : { flex: "0 0 auto", height: wide ? 560 : 570 }) }}>
        {tab === "construction"
          ? <ConstructionPlot curve={curve} res={res} spec={spec} compA={compA} compB={compB} P={P} wide={wide} />
          : <SensitivityPlot curve={curve} spec={spec} effectiveR={effectiveR} />}
      </Box>
    </Stack>
  );

  // The control pane — the two live knobs (R, q), the approach bar, the SET
  // specs, and the CMO honesty caption.  Wide: a right rail (~40%) with its own
  // scroll so the minWidth:280 slider boxes finally breathe; inline: stacked
  // below the plot exactly as before.
  const controlsPane = (
    <Stack gap="md" data-mccabe-controls="" style={wide ? { flex: "0 0 36%", minWidth: 280, paddingLeft: 4, ...(filled ? { overflow: "auto" } : {}) } : undefined}>
      {/* KNOBS — exactly the two whose consequence you feel, plus the binding. */}
      <SimpleGrid cols={wide ? 1 : { base: 1, sm: 2 }} spacing="lg" verticalSpacing="md">
        <Box style={{ minWidth: 0 }}>
          <Group justify="space-between" gap={4} mb={6}>
            <Text size="xs" fw={600}>
              Reflux ratio, {useFactor ? <>R / R<sub>min</sub></> : "R"} = {(useFactor ? R : effectiveR).toFixed(2)}
            </Text>
            <Tooltip label="Sets the reflux as a multiple of R_min instead of as the absolute ratio R; design practice specifies the reflux as a multiple of the minimum, such as 1.3 R_min." multiline w={260} withArrow>
              <Switch size="xs" checked={useFactor} label={<>as a multiple of R<sub>min</sub></>} onChange={(e) => setUseFactor(e.currentTarget.checked)}
                styles={{ label: { fontSize: 11 } }} />
            </Tooltip>
          </Group>
          <Slider mx={12} mb={20}
            value={R}
            min={useFactor ? 1.0 : 0.1}
            max={useFactor ? 5 : Math.max(8, res.rMin * 4)}
            step={useFactor ? 0.02 : 0.05}
            onChange={setR}
            color={approach > 0.85 ? "red" : "accent"}
            // the red R_min tick — you SEE how close to the cliff you are
            marks={[{ value: useFactor ? 1 : res.rMin, label: <>R<sub>min</sub></> }]}
            label={(v) => (useFactor ? `${v.toFixed(2)}×` : v.toFixed(2))}
            thumbLabel={useFactor ? "Reflux ratio as a multiple of the minimum, R divided by R_min (dimensionless)"
              : "Reflux ratio R, mol of reflux per mol of distillate (mol/mol)"}
          />
        </Box>
        <Box style={{ minWidth: 0 }}>
          <Text size="xs" fw={600} mb={6}>Feed condition, q = {q.toFixed(2)} ({qRegime(q)})</Text>
          <Slider mx={12} mb={20} value={q} min={-0.5} max={1.5} step={0.05} onChange={setQ} color="accent"
            marks={Q_DETENTS} label={(v) => v.toFixed(2)}
            thumbLabel="Feed quality q, moles of saturated liquid formed per mole of feed (mol/mol)" />
        </Box>
      </SimpleGrid>

      {workedExample && (() => {
        const d = defaultSpec();
        const same = useFactor && Math.abs(R - workedExample.multiple) < 1e-9 && Math.abs(q - d.q) < 1e-9
          && Math.abs(xD - d.xD) < 1e-9 && Math.abs(xW - d.xW) < 1e-9 && Math.abs(xF - d.xF) < 1e-9
          && totalCondenser && Math.abs(eff - 1) < 1e-9;
        return (
          <Group gap="xs" data-worked-example={same ? "current" : "changed"}>
            <Badge size="sm" variant="light" tt="none" color={same ? "teal" : "gray"}>
              {same ? "Worked example" : "Entered values"}
            </Badge>
            <Text size="xs" c="dimmed">
              {same
                ? <>x<sub>F</sub> = {d.xF}, x<sub>D</sub> = {d.xD}, x<sub>B</sub> = {d.xW}, q = {d.q}, R = {workedExample.multiple} R<sub>min</sub>: the numbers of the examples below.</>
                : "The examples below are solved for the worked example, not for these values."}
            </Text>
            {!same && (
              <ActionIcon variant="default" size="sm" aria-label="Reset to the worked example" title="Reset to the worked example"
                data-action="reset-worked-example"
                onClick={() => { setXD(d.xD); setXW(d.xW); setXF(d.xF); setQ(d.q); setEff(1); setTotalCondenser(true);
                  setUseFactor(true); setR(workedExample.multiple); }}>
                <IconRestore size={14} />
              </ActionIcon>
            )}
          </Group>
        );
      })()}

      {/* approach-to-pinch bar: fills and reddens as R → R_min */}
      <Group gap="xs" align="center">
        <Text size="xs" c="dimmed">Closeness to the pinch</Text>
        <Box style={{ flex: 1, height: 8, borderRadius: 4, background: "rgba(128,128,128,0.18)", overflow: "hidden" }}>
          <Box style={{ width: `${(approach * 100).toFixed(0)}%`, height: "100%",
            background: approach > 0.85 ? "var(--choupo-error)" : approach > 0.6 ? "var(--choupo-warning)" : PLOT_COLORS.accent,
            transition: "width 80ms linear" }} />
        </Box>
      </Group>

      {/* SET values — the problem statement (compact, not knobs) */}
      <SimpleGrid cols={2} spacing="lg" verticalSpacing="sm">
        <SetField thumbLabel={`Distillate composition x_D, mole fraction of ${compA} (mol/mol)`} label={<>Distillate, x<sub>D</sub></>} value={xD} onChange={(v) => setXD(clamp(v, xF + 0.01, 0.999))} />
        <SetField thumbLabel={`Bottoms composition x_B, mole fraction of ${compA} (mol/mol)`} label={<>Bottoms, x<sub>B</sub></>} value={xW} onChange={(v) => setXW(clamp(v, 0.001, xF - 0.01))} />
        <SetField thumbLabel={`Feed composition x_F, mole fraction of ${compA} (mol/mol)`} label={<>Feed, x<sub>F</sub></>} value={xF} onChange={(v) => setXF(clamp(v, xW + 0.01, xD - 0.01))} />
        <Tooltip label="Murphree tray efficiency E_MV: each tray reaches only this fraction of the way to equilibrium, so the staircase steps to a pseudo-curve (dashed) and more trays are needed. E_MV = 1 gives equilibrium stages. The O'Connell correlation gives the overall column efficiency, E_o ≈ 0.49·(α·μ_L)^-0.245, commonly about 0.5." multiline w={300} withArrow>
          <span style={{ display: "block", minWidth: 0 }}>
            <SetField thumbLabel="Murphree tray efficiency E_MV (dimensionless, 0 to 1)" label={<>Murphree, E<sub>MV</sub></>} value={eff} onChange={(v) => setEff(clamp(v, 0.1, 1))} />
          </span>
        </Tooltip>
      </SimpleGrid>
      <Group gap="xs">
        <Tooltip label="total condenser: the distillate is liquid of composition x_D and the condenser is not a stage.  partial condenser: the distillate is vapour of composition x_D and the condenser is an equilibrium stage, the first step of the staircase.  The staircase and N do not change; one fewer of the steps is a tray." multiline w={280} withArrow>
          <Switch size="xs" checked={!totalCondenser} label="Partial condenser (one stage is the condenser)"
            onChange={(e) => setTotalCondenser(!e.currentTarget.checked)} styles={{ label: { fontSize: 11 } }} />
        </Tooltip>
      </Group>

      {/* GLASS-BOX honesty caption — the single assumption, made visible. */}
      <Text size="xs" c="dimmed">
        The operating lines are straight because constant molar overflow (equal molar latent heats)
        is assumed. The equilibrium curve comes from the chosen model at this pressure.
        {eff < 0.999 && (
          <> {" "}With a Murphree efficiency E_MV = {eff.toFixed(2)} the tray steps go to the dashed
          pseudo-curve, so N counts real trays (the partial reboiler, an equilibrium stage, steps to the
          true curve); O'Connell's correlation for the overall efficiency is
          E_o ≈ 0.49·(α·μ_L)^−0.245, with μ_L in cP.</>
        )}
      </Text>
    </Stack>
  );

  return (
    <Stack ref={wrapRef} gap="sm" style={fill ? { height: "100%", overflow: filled ? undefined : "auto" } : undefined}>
      <Group justify="space-between" align="flex-start" wrap="wrap">
        <SegmentedControl size="xs" value={tab} onChange={(v) => setTab(v as "construction" | "sensitivity")}
          data={[{ label: "Construction", value: "construction" }, { label: "Sensitivity N(R)", value: "sensitivity" }]} />
        <Group gap={6} wrap="nowrap" justify="flex-end" style={{ flex: "1 1 320px", minWidth: 0 }}>
          <ReadoutStrip res={res} effectiveR={effectiveR} />
          {onPopOut && (
            <Tooltip label="Open full-window in a new tab" withArrow>
              <ActionIcon variant="default" size="md" aria-label="pop out McCabe-Thiele" onClick={onPopOut}>
                <IconExternalLink size={15} />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>

      {wide ? (
        <Group align={filled ? "stretch" : "flex-start"} gap="lg" wrap="nowrap" style={filled ? { flex: 1, minHeight: 0 } : undefined}>
          {plotPane}
          {controlsPane}
        </Group>
      ) : (
        <>
          {plotPane}
          {controlsPane}
        </>
      )}
    </Stack>
  );
}

/*---------------------------------------------------------------------------*\
  The x-y construction: y*(x) + 45° + ROL + q-line + SOL + staircase.
\*---------------------------------------------------------------------------*/
function ConstructionPlot(
  { curve, res, spec, compA, compB, P, wide }:
  { curve: ReturnType<typeof eqCurveFromTxyCsv>; res: MccabeResult; spec: MccabeSpec; compA: string; compB: string; P: number; wide: boolean },
) {
  const pUnit = useStore((s) => s.displayPrefs.pressure);   // C640: the title follows the preference
  //  The staircase is the answer of the construction: solid, in the ink of the text.
  const stairInk = chromeText(useComputedColorScheme("light"));
  const cx = curve!.pts.map((p) => p.x);
  const cy = curve!.pts.map((p) => p.y);
  const { xD, xW, xF } = spec;

  const data: Record<string, unknown>[] = [
    // 45° reference
    { type: "scatter", mode: "lines", name: "y = x", x: [0, 1], y: [0, 1],
      line: { color: PLOT_COLORS.axis, width: 1, dash: "dash" }, hoverinfo: "skip" },
    // the REAL equilibrium curve y*(x)
    { type: "scatter", mode: "lines", name: "equilibrium, y*(x)", x: cx, y: cy,
      line: { color: PLOT_COLORS.accent, width: 2.5 },
      hovertemplate: `x: %{x:.4f}<br>y*: %{y:.4f}<extra></extra>` },
  ];

  if (!res.azeotrope) {
    // rectifying operating line: from the feed intersection up to (xD,xD)
    const fi = res.feedInt;
    data.push({
      type: "scatter", mode: "lines", name: "rectifying line",
      x: [Math.max(0, fi.x), xD], y: [res.rol.m * Math.max(0, fi.x) + res.rol.b, xD],
      line: { color: PLOT_COLORS.warm, width: 2, dash: "dashdot" }, hoverinfo: "skip",
    });
    // q-line: from (xF,xF) to the feed intersection (vertical when q=1)
    data.push({
      type: "scatter", mode: "lines", name: "q-line",
      x: [xF, fi.x], y: [xF, fi.y],
      line: { color: PLOT_COLORS.series[4], width: 2, dash: "dot" }, hoverinfo: "skip",
    });
    // stripping operating line: from (xW,xW) to the feed intersection
    data.push({
      type: "scatter", mode: "lines", name: "stripping line",
      x: [xW, fi.x], y: [xW, fi.y],
      line: { color: PLOT_COLORS.warm2, width: 2, dash: "longdash" }, hoverinfo: "skip",
    });
    // Murphree pseudo-equilibrium curve (drawn only when E_MV < 1): the staircase
    // steps to THIS curve, not the real y*(x), so more (shorter) trays appear.
    if (res.pseudoCurve) {
      data.push({
        type: "scatter", mode: "lines", name: `pseudo-eq (E_MV = ${res.efficiency.toFixed(2)})`,
        x: res.pseudoCurve.map((p) => p.x), y: res.pseudoCurve.map((p) => p.y),
        line: { color: PLOT_COLORS.series[2], width: 1.6, dash: "dash" },
        hovertemplate: `pseudo-eq<br>x: %{x:.3f}<br>y: %{y:.3f}<extra></extra>`,
      });
    }
    // the staircase
    data.push({
      type: "scatter", mode: "lines+markers", name: res.regime === "finite" ? `stages, N = ${fmtN(res.nStages)}` : `steps drawn (${res.stepsDrawn}), N undetermined`,
      x: res.staircase.map((p) => p.x), y: res.staircase.map((p) => p.y),
      line: { color: stairInk, width: 1.8 }, marker: { color: stairInk, size: 3.5, symbol: "circle" },
      hovertemplate: `x: %{x:.4f}<br>y: %{y:.4f}<extra>stage</extra>`,
    });
    // the feed stage corner (distinct marker)
    const feedCorner = stageCorner(res, res.feedStage);
    if (feedCorner) {
      data.push({
        type: "scatter", mode: "markers", name: `feed stage ${res.feedStage}`,
        x: [feedCorner.x], y: [feedCorner.y],
        marker: { color: PLOT_COLORS.series[5], size: 11, symbol: "diamond", line: { color: "#fff", width: 1 } },
        hovertemplate: `feed stage ${res.feedStage}<extra></extra>`,
      });
    }
    // the spec points
    data.push({
      type: "scatter", mode: "markers", name: "x<sub>D</sub>, x<sub>F</sub>, x<sub>B</sub>",
      x: [xD, xF, xW], y: [xD, xF, xW],
      marker: { color: PLOT_COLORS.warm, size: 7, symbol: "circle-open", line: { width: 2 } },
      hoverinfo: "skip",
    });
  }
  // the pinch (red ring) when one exists
  if (res.pinch) {
    data.push({
      type: "scatter", mode: "markers", name: "pinch",
      x: [res.pinch.x], y: [res.pinch.y],
      marker: { color: "#ff5252", size: 12, symbol: "circle-open", line: { width: 2.5 } },
      hovertemplate: `pinch x ≈ ${res.pinch.x.toFixed(3)}<extra></extra>`,
    });
  }

  return (
    <Plot
      data={data}
      layout={{
        ...darkLayout,
        title: { text: `McCabe-Thiele · ${compA} / ${compB} · P = ${paToDisplay(P, pUnit).toPrecision(4)} ${pressureLabel(pUnit)}`,
          font: { ...darkLayout.font, size: 14 } },
        xaxis: { ...darkLayout.xaxis, title: { text: `liquid mole fraction x (${compA})` }, range: [0, 1], autorange: false },
        yaxis: { ...darkLayout.yaxis, title: { text: `vapour mole fraction y (${compA})` }, range: [0, 1], autorange: false },
        legend: { ...darkLayout.legend, orientation: "h", y: wide ? -0.16 : -0.28, yanchor: "top", x: 0.5, xanchor: "center" },
        margin: { ...darkLayout.margin, t: 40, b: wide ? 150 : 255 },
      }}
      config={PLOT_CONFIG}
      style={{ width: "100%", height: "100%" }}
      useResizeHandler
    />
  );
}

/*---------------------------------------------------------------------------*\
  Sensitivity: N(R) with the R_min asymptote + the N_min floor.
\*---------------------------------------------------------------------------*/
function SensitivityPlot(
  { curve, spec, effectiveR }:
  { curve: ReturnType<typeof eqCurveFromTxyCsv>; spec: MccabeSpec; effectiveR: number },
) {
  const sweep = useMemo(() => sweepReflux(curve!, spec, 70, 6), [curve, spec.xF, spec.xD, spec.xW, spec.q]);
  const pts = sweep.points.filter((p) => Number.isFinite(p.N));

  const data: Record<string, unknown>[] = [
    { type: "scatter", mode: "lines+markers", name: "N(R)",
      x: pts.map((p) => p.R), y: pts.map((p) => p.N),
      line: { color: PLOT_COLORS.accent, width: 2 }, marker: { size: 3 },
      hovertemplate: `R: %{x:.3f}<br>N: %{y}<extra></extra>` },
  ];
  // the current operating point (linked to the R-knob)
  if (Number.isFinite(effectiveR)) {
    const here = buildMccabe(curve!, { ...spec, R: effectiveR });
    if (Number.isFinite(here.nStages)) {
      data.push({ type: "scatter", mode: "markers", name: "operating point",
        x: [effectiveR], y: [here.nStages],
        marker: { color: PLOT_COLORS.warm, size: 12, symbol: "circle", line: { color: "#fff", width: 1 } },
        hovertemplate: `R = ${effectiveR.toFixed(3)}<br>N = ${here.nStages}<extra></extra>` });
    }
  }

  const yTop = Math.max(...pts.map((p) => p.N).filter(Number.isFinite), Number.isFinite(sweep.nMin) ? sweep.nMin : 0) * 1.15 + 2;
  const shapes = [
    // R_min vertical asymptote
    { type: "line", x0: sweep.rMin, x1: sweep.rMin, y0: 0, y1: yTop,
      line: { color: "#ff5252", width: 1.5, dash: "dash" } },
    // N_min floor
    ...(Number.isFinite(sweep.nMin) ? [{ type: "line", x0: sweep.rMin, x1: pts.length ? pts[pts.length - 1]!.R : sweep.rMin, y0: sweep.nMin, y1: sweep.nMin,
      line: { color: PLOT_COLORS.series[4], width: 1, dash: "dot" } }] : []),
  ];

  return (
    <Plot
      data={data}
      layout={{
        ...darkLayout,
        title: { text: `N(R) — R_min = ${sweep.rMin.toFixed(3)} (red), N_min = ${Number.isFinite(sweep.nMin) ? sweep.nMin : "∞"} (floor)`,
          font: { ...darkLayout.font, size: 14 } },
        xaxis: { ...darkLayout.xaxis, title: { text: "reflux ratio R" } },
        yaxis: { ...darkLayout.yaxis, title: { text: "equilibrium stages N" }, range: [0, yTop], autorange: false },
        legend: { ...darkLayout.legend, orientation: "h", y: -0.2, yanchor: "top", x: 0.5, xanchor: "center" },
        annotations: [
          { x: sweep.rMin, y: yTop * 0.92, text: "R_min — N → ∞", showarrow: false,
            font: { color: "#ff5252", size: 11 }, xanchor: "left" },
        ],
        shapes,
        margin: { ...darkLayout.margin, t: 44, b: 90 },
      }}
      config={PLOT_CONFIG}
      style={{ width: "100%", height: "100%" }}
      useResizeHandler
    />
  );
}

/*---------------------------------------------------------------------------*\
  Small UI helpers.
\*---------------------------------------------------------------------------*/
function ReadoutStrip({ res, effectiveR }: { res: MccabeResult; effectiveR: number }) {
  const ratio = res.rMin > 1e-9 ? effectiveR / res.rMin : Infinity;
  return (
    <Group gap={6} wrap="wrap" justify="flex-start" style={{ flex: 1, minWidth: 0 }}>
      <Badge size="sm" variant="light" tt="none" data-regime-badge={res.regime}
        color={res.regime === "finite" ? "teal" : res.regime === "interrupted" ? "orange" : "red"}>
        {res.regime === "finite" ? `N = ${res.nStagesFractional.toFixed(1)} → ${res.nStages}`
          : res.regime === "infeasible" ? "infeasible at this R"
          : res.regime === "limiting" ? "N → ∞ (limiting pinch)"
          : res.regime === "interrupted" ? `N undetermined (${res.stepsDrawn} steps drawn)`
          : "N = ∞ (azeotrope)"}
      </Badge>
      {res.regime === "finite" && (
        <Badge size="sm" variant="light" tt="none" color="teal">trays = {res.trays}</Badge>
      )}
      {res.regime === "finite" && (
        <Badge size="sm" variant="light" tt="none" color="grape">feed stage {res.feedStage}</Badge>
      )}
      <Badge size="sm" variant="light" tt="none" color="orange">N<sub>min</sub> = {Number.isFinite(res.nMin) ? res.nMin : "∞ (azeotrope)"}</Badge>
      <Badge size="sm" variant="light" tt="none" color="red">R<sub>min</sub> = {res.rMin.toFixed(3)}</Badge>
      {Number.isFinite(ratio) && (
        <Badge size="sm" variant="light" tt="none" color={ratio < 1.05 ? "red" : "blue"}>R/R<sub>min</sub> = {ratio.toFixed(2)}</Badge>
      )}
    </Group>
  );
}

function SetField({ label, value, onChange, thumbLabel }: { label: React.ReactNode; value: number; onChange: (v: number) => void; thumbLabel: string }) {
  return (
    <Box style={{ minWidth: 0 }}>
      <Text size="xs" mb={4}>{label} = {value.toFixed(3)}</Text>
      <Slider size="xs" mx={6} value={value} min={0.001} max={0.999} step={0.005} onChange={onChange} color="gray"
        label={(v) => v.toFixed(3)} thumbLabel={thumbLabel} />
    </Box>
  );
}

function qRegime(q: number): string {
  if (Math.abs(q - 1) < 1e-6) return "saturated liquid";
  if (Math.abs(q) < 1e-6) return "saturated vapour";
  if (q > 1) return "subcooled liquid";
  if (q > 0) return "two-phase feed";
  return "superheated vapour";
}

function fmtN(n: number): string { return Number.isFinite(n) ? String(n) : "∞"; }

function clamp(v: number, lo: number, hi: number): number { return v < lo ? lo : v > hi ? hi : v; }

/** The (x,y) corner where the n-th stage step lands on the equilibrium curve.
 *  The staircase polyline is [start, curve1, opline1, curve2, opline2, …]; the
 *  curve corner of stage k is at index 2k−1. */
function stageCorner(res: MccabeResult, stage: number): { x: number; y: number } | null {
  const idx = 2 * stage - 1;
  return res.staircase[idx] ?? null;
}
