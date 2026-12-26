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
  TreeFamiliesPanel -- the section "Families of routes" of the tree of chemistry
  (C1075): the filter, the map with the chosen family drawn over the faded
  rest, the list, what the members share, the worked example and the table of
  repairs.  Every number comes from treeFamilies.ts, which reads the records.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Box, Chip, Group, Table, Text, Title, UnstyledButton } from "@mantine/core";

import { CHEMISTRY_GRAPH as G, type Route } from "../../case/chemistryGraph.js";
import { DIM, FLOW, Frame, HEAT, INK, Panels, PAPER, T, wide } from "./figureMarks.js";
import WINDOW from "./operatingWindowTable.json";
import { OriginMark } from "./origin.js";
import {
  FAMILIES, FAMILY_CHANGES, FAMILY_COUNTS, MOVED, MERGED, TREE_MAP, WATER_CONDENSES, burn, equationWords,
  gasHeatCapacity, heatClass, heatIsEstimate, heatOf, heatOfFormation, mapInputs, membersOf, per, recordWord, sharedBy, shortName, type Tally,
} from "./treeFamilies.js";

/** At most four digits, with a true minus sign. */
export const num = (v: number): string => {
  const a = Math.abs(v), s = String(Number(a.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2)));
  return `${v < 0 && Number(s) !== 0 ? "\u2212" : ""}${s}`;
};
const range = (t: Tally, signed = false): string => {
  const f = (v: number): string => `${signed && v > 0 ? "+" : ""}${num(v)}`;
  return t.lo === t.hi ? f(t.lo) : `${f(t.lo)} to ${f(t.hi)}`;
};
const heatWords = (r: Route): string => {
  if (r.kind !== "reaction") return "no equation, so no heat";
  const h = heatOf(r);
  if (h === null) return "heat unknown: a heat of formation is not on record";
  const e = heatIsEstimate(r) ? ", estimated" : "", v = `${num(Math.abs(h))} kJ/mol${e}`;
  return heatClass(h) === "small" ? `small heat, ${num(h)} kJ/mol${e}` : h < 0 ? `gives off ${v}` : `takes in ${v}`;
};

// ---- The map -------------------------------------------------------------------

const W = 390, H = 540, TOP = 34;
const at = (name: string): { x: number; y: number } => {
  const n = TREE_MAP.nodes.get(name)!;
  return { x: 20 + n.column * (W - 40) / (TREE_MAP.columns - 1), y: TOP + (n.row + 0.5) * (H - TOP - 6) / n.of };
};
const wire = (from: string, to: string): string => {
  const a = at(from), b = at(to), m = (a.x + b.x) / 2;
  return a.x === b.x ? `M${a.x},${a.y} Q${a.x + 24},${(a.y + b.y) / 2} ${b.x},${b.y}` : `M${a.x},${a.y} C${m},${a.y} ${m},${b.y} ${b.x},${b.y}`;
};

interface Rect { x: number; y: number; w: number; h: number }
const overlap = (a: Rect, b: Rect): number =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** Where each name goes: beside its dot, on the side and at the height that covers the fewest marks. */
function placeNames(names: readonly string[], taken: readonly Rect[], own: string): { name: string; x: number; y: number; right: boolean }[] {
  const busy = [...taken];
  return names.map((name) => {
    const p = at(name), w = 6.4 * shortName(name).length, d = name === own ? 15 : 7;
    const tries = [0, -11, 11, -20, 20].flatMap((dy) => [true, false].map((right) => {
      const x = p.x + (right ? 1 : -1) * (dy === 0 ? d : 3), box = { x: right ? x : x - w, y: p.y + dy - 6, w, h: 12 };
      const out = Math.max(0, 2 - box.x) + Math.max(0, box.x + w - W + 2);
      return { x, y: p.y + dy + 4, right, box, cost: busy.reduce((a, b) => a + overlap(box, b), 0) + 40 * out + Math.abs(dy) };
    }));
    const best = tries.reduce((a, b) => (b.cost < a.cost ? b : a));
    busy.push(best.box);
    return { name, x: best.x, y: best.y, right: best.right };
  });
}

export function FamilyMap({ members, picked, label }: { members: readonly Route[]; picked: string | null; label: string }): JSX.Element {
  const chosen = members.find((r) => r.name === picked) ?? null;
  const lit = new Set(members.map((r) => r.name));
  const ends = new Map<string, number[]>();
  members.forEach((r, i) => ends.set(r.target, [...(ends.get(r.target) ?? []), i + 1]));
  const named = chosen ? [...new Set([...mapInputs(chosen), chosen.target, ...chosen.stoichiometry.map((t) => t.component)])] : [];
  const feeds = new Set(members.flatMap(mapInputs));
  const pill = (s: string): Rect => { const p = at(s), w = 7 + 5.6 * ends.get(s)!.join(",").length; return { x: p.x - w / 2, y: p.y - 6.2, w, h: 12.4 }; };
  const marks = [...[...ends.keys()].map(pill), ...[...feeds].map((s) => { const p = at(s); return { x: p.x - 4, y: p.y - 4, w: 8, h: 8 }; })];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={wide(620)} role="img" data-family-map=""
      aria-label={`Map of the ${G.substances.length} substances and ${G.routes.length} routes, with the ${members.length} routes of the family ${label} drawn in color${chosen ? ` and the route ${equationWords(chosen)} named` : ""}`}>
      <T x={4} y={11} anchor="start" size={10} fill={DIM}>fewest routes behind a substance</T>
      {Array.from({ length: TREE_MAP.columns }, (_, k) => <T key={k} x={20 + k * (W - 40) / (TREE_MAP.columns - 1)} y={26} size={11}>{k}</T>)}
      <g data-faded="" fill="none" stroke={INK} strokeOpacity={0.1} strokeWidth={0.7}>
        {G.routes.filter((r) => !lit.has(r.name)).flatMap((r) => mapInputs(r).map((i) => <path key={`${r.name}/${i}`} d={wire(i, r.target)} />))}
      </g>
      {G.substances.map((s) => { const p = at(s.name); return <circle key={s.name} cx={p.x} cy={p.y} r={2.2} fill={INK} fillOpacity={0.3} />; })}
      <g fill="none">
        {members.filter((r) => r !== chosen).flatMap((r) => mapInputs(r).map((i) => (
          <path key={`${r.name}/${i}`} data-lit={r.name} d={wire(i, r.target)} stroke={FLOW} strokeOpacity={chosen ? 0.35 : 0.85} strokeWidth={1.3} />)))}
        {chosen && mapInputs(chosen).map((i) => <path key={i} data-picked={chosen.name} d={wire(i, chosen.target)} stroke={HEAT} strokeWidth={2.6} />)}
      </g>
      {[...feeds].map((s) => { const p = at(s); return <circle key={s} cx={p.x} cy={p.y} r={3.4} fill={PAPER} stroke={FLOW} strokeWidth={1.6} />; })}
      {[...ends].map(([s, list]) => {
        const p = at(s), box = pill(s), on = chosen?.target === s;
        return (
          <g key={s} data-end={s}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={6} fill={PAPER} stroke={on ? HEAT : FLOW} strokeWidth={on ? 2.2 : 1.2} />
            <T x={p.x} y={p.y + 3.6} size={10} bold={on}>{list.join(",")}</T>
          </g>
        );
      })}
      {placeNames(named, marks, chosen?.target ?? "").map((n) => (
        <text key={n.name} data-named={n.name} x={n.x} y={n.y} fontSize={11} fontWeight={700} textAnchor={n.right ? "start" : "end"}
          fill={INK} stroke={PAPER} strokeWidth={4} strokeLinejoin="round" paintOrder="stroke">{shortName(n.name)}</text>
      ))}
    </svg>
  );
}

// ---- The heats on one line ----------------------------------------------------------

const HEATS = G.routes.map(heatOf).filter((h): h is number => h !== null);
export const HEATS_ON_RECORD = HEATS.length;

export function HeatStrip({ id }: { id: string }): JSX.Element {
  const mine = sharedBy(id).heats, X = (v: number): number => 12 + (v + 1350) / 1800 * (W - 24);
  return (
    <svg viewBox={`0 0 ${W} 104`} style={wide(620)} role="img" data-heat-strip=""
      aria-label={`Heats of ${HEATS.length} routes on one axis, with the ${mine.length} of this family in color`}>
      <T x={12} y={12} anchor="start" size={11} fill={DIM}>gives off heat</T>
      <T x={W - 12} y={12} anchor="end" size={11} fill={DIM}>takes in heat</T>
      <rect data-small-band="" x={X(-WATER_CONDENSES)} y={18} width={X(WATER_CONDENSES) - X(-WATER_CONDENSES)} height={48} fill={INK} fillOpacity={0.1} />
      {HEATS.map((h, i) => <line key={i} x1={X(h)} x2={X(h)} y1={52} y2={64} stroke={INK} strokeOpacity={0.3} />)}
      {mine.map((h) => <line key={h.route.name} data-heat-mark={h.route.name} x1={X(h.heat)} x2={X(h.heat)} y1={22} y2={48} stroke={h.heat < 0 ? HEAT : FLOW} strokeWidth={2.4} />)}
      <line x1={12} x2={W - 12} y1={66} y2={66} stroke={INK} />
      {[-1200, -900, -600, -300, 0, 300].map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={66} y2={70} stroke={INK} /><T x={X(v)} y={82}>{num(v)}</T></g>)}
      <T x={W - 12} y={99} anchor="end" fill={DIM}>heat of reaction, kJ per mole of product</T>
    </svg>
  );
}

// ---- The filter, the list and what is shared -------------------------------------------

function SharedTable({ id }: { id: string }): JSX.Element {
  const s = sharedBy(id);
  if (s.withEquation === 0)
    return <Text size="sm" data-shared="none">The records give a feed and the shares that come out, and no equation.  So there are no molecules to count here and no heat to compute.</Text>;
  const row = (what: string, t: Tally, of: number, signed = false): JSX.Element => (
    <Table.Tr key={`${what}/${t.name}`} data-shared-row={`${what}/${t.name}`}>
      <Table.Td>{what}</Table.Td><Table.Td>{signed ? t.name : shortName(t.name)}</Table.Td>
      <Table.Td>{t.n} of {of}</Table.Td><Table.Td>{range(t, signed)}</Table.Td>
    </Table.Tr>
  );
  //  A molecule in one route of many is no shared trait: it is named under the table, not given a row.
  const shown = (list: readonly Tally[]): Tally[] => list.filter((t) => t.n > 1 || s.withEquation < 4);
  const once = s.withEquation < 4 ? [] : [["used", s.used], ["released", s.formed]].flatMap(([word, list]) => {
    const names = (list as Tally[]).filter((t) => t.n === 1).map((t) => shortName(t.name));
    return names.length ? [`${word}: ${names.join(", ")}`] : [];
  });
  const h = s.heatCount;
  return (
    <Box data-shared={id}>
      <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
        <Table striped withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>what</Table.Th><Table.Th>which</Table.Th><Table.Th>routes</Table.Th><Table.Th>moles per mole of product</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {shown(s.used).map((t) => row("small molecule used", t, s.withEquation))}
            {shown(s.formed).map((t) => row("small molecule released", t, s.withEquation))}
            {s.atoms.map((t) => row("atoms gained by the carbon molecules", t, s.ledgers, true))}
          </Table.Tbody>
        </Table>
      </Box>
      {once.length > 0 && <Text size="xs" c="dimmed" mt={4} data-once="">In one route only, {once.join("; ")}.</Text>}
      {s.ledgers > 0 && s.atoms.length === 0 && <Text size="sm" mt={4}>The carbon molecules gain and lose no atom: all that enters is in the products.</Text>}
      <Text size="sm" mt={6} data-heat-count="">
        {s.heats.length === 0 ? `None of the ${s.withEquation} routes has a heat on record for every substance.`
          : `${s.heats.length} of the ${s.withEquation} routes have a heat on record.  Giving off heat: ${h.releases}.  Taking it in: ${h.absorbs}.  Small: ${h.small}.`}
      </Text>
      {s.heats.length > 0 && (
        <Frame id="tree-family-heats" caption={`The colored marks are the heats of this family. The short gray marks below them are all ${HEATS_ON_RECORD} heats of the tree. A mark inside the gray band is small.`}>
          <HeatStrip id={id} />
        </Frame>
      )}
    </Box>
  );
}

export function FamilyPanel({ initial = "oxidation", initialRoute = null }: { initial?: string; initialRoute?: string | null }): JSX.Element {
  const [id, setId] = useState(initial);
  const [picked, setPicked] = useState<string | null>(initialRoute);
  const family = FAMILIES.find((f) => f.id === id)!;
  const members = useMemo(() => membersOf(id), [id]);
  return (
    <Box data-view="families">
      <Title order={5} id="tree-family-filter">Filter by family</Title>
      <Chip.Group value={id} onChange={(v) => { setId(v as string); setPicked(null); }}>
        <Group gap={5} mt={6} role="radiogroup" aria-labelledby="tree-family-filter">
          {FAMILY_COUNTS.map(({ family: f, n }) => <Chip key={f.id} name="tree-family" value={f.id} size="xs" radius="sm" data-family-chip={f.id}>{f.label} ({n})</Chip>)}
        </Group>
      </Chip.Group>
      <Text size="sm" mt={10} data-family-meaning=""><b>{family.label[0]!.toUpperCase() + family.label.slice(1)}</b>, {members.length} routes.  {family.plain}</Text>
      <Frame id="tree-family-map" mark={<OriginMark of="page" note="routes and substances from the records; the columns and the heats are the chapter's arithmetic on them" />}
        caption="Each dot is a substance and each line joins an input to the product of a route. Raw materials stand on the left, and each column to the right is one more route away from them. An open ring is an input of the chosen family. A number marks its product and is the number in the list.">
        <Panels min={330}>
          <FamilyMap members={members} picked={picked} label={family.label} />
          <Box component="ol" data-family-list={id} aria-label={`Routes of the family ${family.label}`}
            style={{ listStyle: "none", margin: 0, padding: 0, maxHeight: 560, overflowY: "auto", minWidth: 0 }}>
            {members.map((r, i) => (
              <li key={r.name}>
                <UnstyledButton data-family-route={r.name} aria-pressed={picked === r.name} onClick={() => setPicked(picked === r.name ? null : r.name)}
                  style={{ width: "100%", padding: "4px 8px", borderLeft: `3px solid ${picked === r.name ? HEAT : "transparent"}` }}>
                  <Text size="sm" lh={1.3}><b>{i + 1}</b>&ensp;{equationWords(r)}</Text>
                  <Text size="xs" c="dimmed">{heatWords(r)}{(MOVED[r.name] ?? MERGED[r.family]) && `; the records say ${recordWord(r)}`}</Text>
                </UnstyledButton>
              </li>
            ))}
          </Box>
        </Panels>
      </Frame>
      <Title order={6} mt="sm">What the {members.length} routes share</Title>
      <SharedTable id={id} />
    </Box>
  );
}

// ---- The repairs ------------------------------------------------------------------------

export function ChangesTable(): JSX.Element {
  return (
    <Box data-family-changes="">
      <Title order={5}>Routes filed under another family than in the records</Title>
      <Text size="sm" mt={4}>
        The records give every route a family word.  Seven of those words had one member, and seven routes did not do what their word says.
        The filter files {FAMILY_CHANGES.length} of the {G.routes.length} routes differently, for the reasons below.
      </Text>
      <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
        <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
          <Table.Thead><Table.Tr><Table.Th>route</Table.Th><Table.Th>in the records</Table.Th><Table.Th>here</Table.Th><Table.Th>reason</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {FAMILY_CHANGES.map((c) => (
              <Table.Tr key={c.route.name} data-change={c.route.name}>
                <Table.Td>{equationWords(c.route)}</Table.Td><Table.Td>{recordWord(c.route)}</Table.Td><Table.Td>{c.to.label}</Table.Td><Table.Td>{c.reason}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- The worked example -------------------------------------------------------------------

const SHOWN = ["cumeneAutoxidation", "SO2ContactOxidation", "ethyleneOxidation", "methanolToFormaldehyde", "tolueneOxidationBenzoic", "pXyleneOxidation", "butaneOxidationMaleic"];

/** The numbers of the worked example, all from the records. */
export const OXIDATION = (() => {
  const s = sharedBy("oxidation"), butane = G.routeByName.get("butaneOxidationMaleic")!, water = heatOfFormation("water")! / 1000;
  const heat = heatOf(butane)!, full = burn("nButane"), cp = gasHeatCapacity("N2", 700), waters = per(butane, "water");
  const airNO = WINDOW.reactions.rows.find((r) => r.id === "airNO")!.dH298 / 2;
  const fromO2 = s.heats.filter((h) => per(h.route, "O2") < 0).map((h) => h.heat / -per(h.route, "O2"));
  return { s, butane, water, waters, heat, full, cp, waterPart: waters * water, rise: 0.01 * -heat * 1000 / cp, airNO,
    perO2: { least: Math.max(...fromO2), most: Math.min(...fromO2) } };
})();

export function OxidationExample(): JSX.Element {
  const o = OXIDATION, hf = (n: string): string => (heatOfFormation(n)! / 1000).toFixed(1).replace("-", "\u2212");
  return (
    <>
      <OriginMark of="page" note="heats of formation of the component records at 298.15 K, summed over the equation of each route; the heat capacity is that of nitrogen at 700 K, from its record" />
      <Text size="sm">
        Choose oxidation in the filter.  {o.s.heats.length} of the {o.s.members.length} routes have a heat, and all {o.s.heatCount.releases} give it off.
        In the strip every colored mark stands left of zero and outside the gray band.  Where does the heat come from?
      </Text>
      <Text size="sm" data-oxidation-sum="">
        Take maleic anhydride from butane: {equationWords(o.butane)}.  Oxygen is an element, so its heat of formation is zero.  The sum is
        {" "}{hf("maleicAnhydride")} + {num(o.waters)} × ({hf("water")}) − ({hf("nButane")}) = {num(o.heat)} kJ per mole.
        The {num(o.waters)} moles of water alone bring {num(o.waterPart)} kJ, which is {num(100 * o.waterPart / o.heat)} % of it.  Oxygen enters at no cost and leaves inside water and
        inside C–O bonds, which are strong.  That is the common cause.
      </Text>
      <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
        <Table striped withTableBorder withColumnBorders fz="xs">
          <Table.Thead><Table.Tr><Table.Th>route</Table.Th><Table.Th>O₂ used [mol]</Table.Th><Table.Th>water formed [mol]</Table.Th><Table.Th>heat [kJ/mol]</Table.Th><Table.Th>heat per mole of O₂ [kJ]</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {SHOWN.map((n) => {
              const r = G.routeByName.get(n)!, h = heatOf(r)!;
              return (
                <Table.Tr key={n} data-oxidation={n}>
                  <Table.Td>{equationWords(r)}</Table.Td><Table.Td>{num(-per(r, "O2"))}</Table.Td><Table.Td>{num(per(r, "water"))}</Table.Td>
                  <Table.Td>{num(h)}{heatIsEstimate(r) && ", estimated"}</Table.Td><Table.Td>{num(h / -per(r, "O2"))}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-oxidation-reactor="">
        What follows for the reactor?  Feed a gas with 1 mole of butane in 100 and let it all react.  Each mole of gas then receives 0.01 × {num(-o.heat)} = {num(-0.01 * o.heat)} kJ.
        One mole of gas needs {num(o.cp)} J for each kelvin, so it ends {num(o.rise)} K hotter when nothing cools it.
        That is why the feed is kept lean and the catalyst sits in many narrow tubes with a coolant around them.  And the heat can grow.  If the butane burns completely, it gives off {num(-o.full.heat)} kJ, which is {num(o.full.heat / o.heat)} times as much.
        A hot spot that favors burning therefore makes itself hotter.
      </Text>
      <Text size="sm" data-oxidation-limits="">
        What do the numbers not show?  They are a finding about {o.s.heats.length} routes and not a law: nitrogen and oxygen take in {num(o.airNO)} kJ for each mole of NO they form.
        That reaction lies outside the tree.  Three oxidations are left out, because one heat of formation is not on record, and {o.s.heats.filter((h) => heatIsEstimate(h.route)).length} heats rest on an estimate.  The heat also says nothing about speed or about the share that burns.
        And per mole of oxygen it runs from {num(-o.perO2.least)} to {num(-o.perO2.most)} kJ, so the family gives the sign and each route its own size.
      </Text>
    </>
  );
}
