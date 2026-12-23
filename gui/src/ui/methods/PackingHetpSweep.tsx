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


/*---------------------------------------------------------------------------*\
  PackingHetpSweep -- the slider of the HETP section of the equilibrium-or-rate-based
  chapter that READS the engine's R9 rows: for the worked example of
  packingAnchor01 (H_G 0.45 m, H_L 0.30 m) the engine's operation prints H_OG, the
  HETP and the liquid share at a list of stripping factors.  The slider picks one of
  the printed rows; the page computes nothing.
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Group, Slider, Text } from "@mantine/core";

import { OriginMark } from "./origin.js";
import { PC, hetpExample } from "./packingCorrelationsFacts.js";

const sig = (v: number): string => String(Number(v.toPrecision(5)));

export function PackingHetpSweep(): JSX.Element {
  const ex = hetpExample();
  const [i, setI] = useState(Math.max(0, ex.sweep.findIndex((r) => r.lambda === 1)));
  const row = ex.sweep[Math.min(i, ex.sweep.length - 1)];
  if (!row || ex.HG === null || ex.HL === null) return <Text size="xs" data-hetp-sweep="empty">The worked example rows are not in the table.</Text>;
  return (
    <Box p="xs" mt="sm" data-hetp-sweep="" style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 }}>
      <Text size="sm" fw={600}>The same two film heights at a list of stripping factors (the engine's rows)</Text>
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={{ mode: "recorded", case: PC.hetpExample, commit: "stored results of the operation hetp_example" }}
          note="the rows H_OG, HETP and liquidShare of the sweep the operation prints for H_G and H_L given; the slider selects a row and the page computes nothing" />
      </Group>
      <Text size="xs" c="dimmed">H_G = {sig(ex.HG)} m, H_L = {sig(ex.HL)} m (given to the operation, not a bed): H_OG = H_G + λ H_L, HETP = H_OG ln λ/(λ − 1), liquid share = λ H_L/H_OG (Rocha, Bravo and Fair 1996, Eqs. 16-17).</Text>
      <Group justify="space-between" gap={6} mt={4}>
        <Text size="xs" c="dimmed">stripping factor λ (one of the {ex.sweep.length} rows the engine printed)</Text>
        <Text size="xs" ff="monospace" data-hetp-lambda="">λ = {sig(row.lambda)}</Text>
      </Group>
      <Slider size="xs" mt={4} value={i} min={0} max={ex.sweep.length - 1} step={1} label={null} onChange={setI}
        marks={ex.sweep.map((r, k) => ({ value: k, label: sig(r.lambda) }))} />
      <Text size="xs" ff="monospace" mt="xl" data-hetp-row="">
        H_OG = {sig(row.HOG)} m;  HETP = {sig(row.HETP)} m;  liquid share = {sig(row.liquidShare)}
      </Text>
    </Box>
  );
}

export default PackingHetpSweep;
