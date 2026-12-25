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
  TreeOfChemistryTool -- "The tree of chemistry" (commission C191 A; the
  chapter form of C535, "handbook").

  ONE graph, three readings, and ONE ENGINE RUN.  The numbers are
  stoichiometric arithmetic over the records in data/standards/routes/
  (src/case/chemistryGraphMath.ts), the molar masses are read from the
  component records, and the one engine run is the witness
  steady/reactors/screen01_methanol_routes, whose conversion reactor stoichB
  evaluates the stoichiometry of CO2 + 3 H2 -> CH3OH + H2O at X = 1.  The
  prose is in treeOfChemistryLesson.ts, React-free and held by
  tests/treeOfChemistry.test.ts.

  THE GRAPH IS A PICTURE OF A TABLE.  The depth tree is drawn with React Flow,
  but every number it shows is also a row of the table beneath it, which is
  what the tests read (React Flow draws nothing without a measured container,
  so a server render of the picture alone would prove nothing) and what a
  screen reader reaches.

  EVERY ASSUMED BAND IS DRAWN AS THE CURATOR'S ESTIMATE: dashed underline, the
  mark "est.", its reason on hover AND in the detail row of the selected node.

  A ROUTE WITH A CASE LINKS TO IT; A ROUTE WITH NONE SAYS "none".
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Button, Group, Loader, Select, Stack, Table, Text, Title,
  Tooltip,
} from "@mantine/core";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import {
  Background, MarkerType, Position, ReactFlow, type Edge, type Node,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

import { CHEMISTRY_GRAPH as G, type Band, type Route } from "../../case/chemistryGraph.js";
import {
  census, depthTree, downstream, fmtBand, forcedCoProducts,
  h2PerCarbon, replacement, rootRoutes, routeInputs, routesForcing, routesTo,
  routesUsing, routesWithForcedCoproducts, type DepthNode,
} from "../../case/chemistryGraphMath.js";
import { useMethodRun } from "../../case/methodRun.js";
import { parseFormula } from "../../case/chemistryGraph.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";
import { ChangesTable, FamilyPanel, OxidationExample } from "./TreeFamiliesPanel.js";
import { familyOfRoute } from "./treeFamilies.js";
import {
  TREE_LIMITS, TREE_OPENING, TREE_QUIZ, TREE_STEPS,
} from "./treeOfChemistryLesson.js";

/** The bundled witness of the engine example (no leading `tutorials/`). */
export const TREE_WITNESS = "steady/reactors/screen01_methanol_routes";

// ---- Small shared pieces ----------------------------------------------------

/** The case a route links to, as the app's own `?case=` address.  A tutorial
 *  is named without the leading "tutorials/". */
export function caseNameOf(path: string): string {
  return path.replace(/^tutorials\//, "");
}

function caseHref(path: string): string {
  const base = typeof window !== "undefined" ? window.location.pathname : "/";
  return `${base}?case=${encodeURIComponent(caseNameOf(path))}`;
}

const labelOf = (name: string): string => G.byName.get(name)?.label ?? name;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
    </Box>
  );
}

/** A band, drawn as what it is.  An ASSUMED band (every yield in the records)
 *  is the curator's estimate: dashed underline, "est.", the reason on hover,
 *  and `data-band-kind` so a reader of the DOM can tell it from a figure
 *  read from a source. */
function BandText({ band, kind, reason }: {
  band: Band; kind: "assumed" | "literature" | "stoichiometry"; reason?: string;
}): JSX.Element {
  const text = <span data-band-text="">{fmtBand(band)}</span>;
  if (kind === "stoichiometry")
    return <span data-band-kind="stoichiometry" title="stoichiometry alone, no yield band">{text}</span>;
  if (kind === "literature")
    return <span data-band-kind="literature" title={reason}>{text}</span>;
  return (
    <Tooltip withArrow multiline w={320}
      label={`The curator's estimate (origin assumed): ${reason ?? ""}`}>
      <span data-band-kind="assumed"
        style={{ borderBottom: "1px dashed currentColor", cursor: "help" }}>
        {text}<sup style={{ opacity: 0.7 }}> est.</sup>
      </span>
    </Tooltip>
  );
}

function CaseLinks({ route }: { route: Route }): JSX.Element {
  if (route.cases.length === 0)
    return <Text span size="xs" c="dimmed" data-no-case="">none</Text>;
  return (
    <>
      {route.cases.map((c, i) => (
        <span key={c}>
          {i > 0 && ", "}
          <Anchor href={caseHref(c)} target="_blank" rel="noopener noreferrer"
            size="xs" data-case-link={c}>{caseNameOf(c)}</Anchor>
        </span>
      ))}
    </>
  );
}

function EraBadge({ era }: { era: Route["era"] }): JSX.Element {
  return (
    <Badge size="xs" variant="light" color={era === "transition" ? "teal" : "gray"}>
      {era}
    </Badge>
  );
}

/** One route's provenance, each source with its licence and verification word. */
function Provenance({ route }: { route: Route }): JSX.Element {
  return (
    <Box>
      {route.provenance.map((p, i) => {
        const src = G.sourceById.get(p.source);
        return (
          <Text key={i} size="xs" c="dimmed">
            {src ? src.citation : p.source}
            {" -- "}{p.locus}
            {src ? ` [${src.licence}; ${src.verification}]` : ""}
          </Text>
        );
      })}
    </Box>
  );
}

// ---- The roots overview ------------------------------------------------------

function RootsOverview(): JSX.Element {
  const rows = useMemo(() => G.roots.map((root) => {
    const reached = new Set<string>();
    for (const m of root.members)
      for (const x of downstream(G, m).reached) reached.add(x.substance);
    for (const m of root.members) reached.delete(m);
    return { root, reached: reached.size };
  }), []);
  return (
    <Box>
      <Title order={5}>Table of the eleven roots</Title>
      <OriginMark of="page"
        note="substances reachable from the root's members along the route arrows, counted from the records" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>root</Table.Th><Table.Th>group</Table.Th>
            <Table.Th>members</Table.Th><Table.Th>substances downstream</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map(({ root, reached }) => (
            <Table.Tr key={root.name} data-root-row={root.name}>
              <Table.Td>{root.label}</Table.Td>
              <Table.Td>{root.group}</Table.Td>
              <Table.Td>{root.members.map(labelOf).join(", ")}</Table.Td>
              <Table.Td>{reached}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

// ---- DEPTH: from a product back to its roots ---------------------------------

/** Where the depth tree puts its nodes: the product on the right, its raw
 *  materials to the left (matter flows left to right), leaves in rows. */
export function layoutDepth(top: DepthNode): { [key: string]: { x: number; y: number } } {
  const pos: { [key: string]: { x: number; y: number } } = {};
  let row = 0;
  const maxDepth = (n: DepthNode): number =>
    1 + Math.max(0, ...n.children.map(maxDepth));
  const depth = maxDepth(top);
  const place = (n: DepthNode, level: number): number => {
    let y: number;
    if (n.children.length === 0) y = row++;
    else {
      const ys = n.children.map((c) => place(c, level + 1));
      y = ys.reduce((a, b) => a + b, 0) / ys.length;
    }
    pos[n.key] = { x: (depth - 1 - level) * 350, y: y * 86 };
    return y;
  };
  place(top, 0);
  return pos;
}

const STOP_WORD: Record<DepthNode["stop"], string> = {
  expanded: "", root: "root", feedstock: "feedstock", loop: "loop (ends)",
};

/** The library's own screen-reader descriptions, restated as plain
 *  statements (its defaults address the reader). */
const DEPTH_ARIA = {
  "node.a11yDescription.default": "Substance of the depth walk. Selecting it shows its route in the detail row below.",
  "node.a11yDescription.keyboardDisabled": "Substance of the depth walk. Selecting it shows its route in the detail row below.",
  "edge.a11yDescription.default": "Route between two substances of the depth walk; its numbers are in the tables below.",
} as const;

function DepthGraph({ nodes, selected, onSelect }: {
  nodes: readonly DepthNode[]; selected: string; onSelect: (key: string) => void;
}): JSX.Element {
  const { rfNodes, rfEdges } = useMemo(() => {
    const pos = layoutDepth(nodes[0]!);
    const rfNodes: Node[] = nodes.map((n) => ({
      id: n.key, position: pos[n.key]!, draggable: false,
      sourcePosition: Position.Right, targetPosition: Position.Left,
      data: { label: (
        <div style={{ fontSize: 12, lineHeight: 1.25 }}>
          <b>{labelOf(n.substance)}</b>
          <div style={{ opacity: 0.75 }}>
            {n.stop === "expanded" ? n.route!.name : STOP_WORD[n.stop]}
          </div>
          <div style={{ opacity: 0.75 }}>{fmtBand(n.need)} kg/kg product</div>
        </div>) },
      style: {
        width: 210, padding: 6, borderRadius: 6, textAlign: "left" as const,
        background: "var(--mantine-color-body)", color: "var(--mantine-color-text)",
        border: n.key === selected
          ? "2px solid var(--mantine-color-teal-6)"
          : n.stop === "expanded" ? "1px solid var(--mantine-color-gray-5)"
            : "1px dashed var(--mantine-color-gray-6)",
      },
    }));
    const rfEdges: Edge[] = nodes.flatMap((n) => n.children.map((c) => ({
      id: `${c.key}->${n.key}`, source: c.key, target: n.key,
      label: `${fmtBand(c.edge!.kgPerKgTarget)} kg/kg`,
      labelStyle: { fontSize: 11 }, labelBgPadding: [4, 2] as [number, number],
      markerEnd: { type: MarkerType.ArrowClosed },
    })));
    return { rfNodes, rfEdges };
  }, [nodes, selected]);
  return (
    <Box style={{ height: 380, border: "1px solid var(--mantine-color-default-border)",
      borderRadius: 4 }} data-depth-graph="">
      <ReactFlow nodes={rfNodes} edges={rfEdges} fitView
        nodesDraggable={false} nodesConnectable={false} minZoom={0.2}
        ariaLabelConfig={DEPTH_ARIA}
        onNodeClick={(_, n) => onSelect(n.id)}>
        <Background />
      </ReactFlow>
    </Box>
  );
}

const WORKED: readonly { id: string; label: string; product: string;
  choices: { [s: string]: string }; note: string }[] = [
  { id: "pvc", label: "PVC from ethylene and chlorine", product: "PVC", choices: {},
    note: "ethylene and chlorine per kg of PVC, through vinyl chloride and dichloroethane" },
  { id: "phenol", label: "Phenol, and the acetone it forces", product: "phenol", choices: {},
    note: "the Hock route from benzene and propylene through cumene" },
  { id: "methanol-co2", label: "Methanol from CO2 and electrolytic H2", product: "methanol",
    choices: { methanol: "CO2toMethanol", H2: "waterElectrolysis" },
    note: "the transition path: CO2 + 3 H2, with the hydrogen from water" },
];

export function DepthPanel({ initialProduct = "PVC", initialChoices = {} }: {
  initialProduct?: string; initialChoices?: { [s: string]: string };
}): JSX.Element {
  const [product, setProduct] = useState(initialProduct);
  const [choices, setChoices] = useState<{ [s: string]: string }>(initialChoices);
  const [selected, setSelected] = useState(initialProduct);
  const options = useMemo(() => G.substances
    .filter((s) => routesTo(G, s.name).length > 0)
    .map((s) => ({ value: s.name, label: `${s.label} (${s.name})` }))
    .sort((a, b) => a.label.localeCompare(b.label)), []);
  const d = useMemo(() => depthTree(G, product, choices), [product, choices]);
  const sel = d.nodes.find((n) => n.key === selected) ?? d.top;

  const pick = (p: string, c: { [s: string]: string }): void => {
    setProduct(p); setChoices(c); setSelected(p);
  };

  return (
    <Box data-view="depth">
      <Title order={5}>Depth: from a product back to its roots</Title>
      <Text size="sm" c="dimmed" mt={2}>
        Each box is a substance and each arrow a route. The number on an arrow
        is the kilograms of that input per kilogram of what the route makes,
        as a band. The walk ends at a root, at a feedstock that no route of
        the graph makes, or on a loop. Selecting a box shows the route behind
        it and the other ways to make it.
      </Text>
      <Group mt={6} gap="xs" align="flex-end">
        <Select label="Product" size="xs" searchable allowDeselect={false}
          data={options} value={product} style={{ width: 360 }}
          onChange={(v) => { if (v) pick(v, {}); }} />
        {WORKED.map((w) => (
          <Button key={w.id} size="compact-xs" variant="light"
            data-worked={w.id} onClick={() => pick(w.product, w.choices)}>
            {w.label}
          </Button>
        ))}
      </Group>

      <Box mt="sm">
        <OriginMark of={["page", "assumption"]}
          note="mass = stoichiometry x molar mass (page, from the records), divided by the yield band (the curator's estimate)" />
        <DepthGraph nodes={d.nodes} selected={sel.key} onSelect={setSelected} />
      </Box>

      <Title order={6} mt="sm">Raw materials per kg of {labelOf(product)}</Title>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>substance</Table.Th><Table.Th>where the walk ended</Table.Th>
            <Table.Th>kg per kg product (band)</Table.Th>
            <Table.Th>of which carbon, kg (band)</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {d.totals.map((t) => (
            <Table.Tr key={`${t.substance}/${t.stop}`} data-total={t.substance}>
              <Table.Td>{labelOf(t.substance)}</Table.Td>
              <Table.Td>{t.stop}</Table.Td>
              <Table.Td><BandText band={t.need} kind="assumed"
                reason="the product of the yield bands of every route on the path" /></Table.Td>
              <Table.Td>{t.carbonKg.hi > 0 ? <BandText band={t.carbonKg} kind="assumed"
                reason="the same band, times the carbon mass fraction of the substance" /> : "-"}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>

      <Title order={6} mt="sm">Edges of the walk</Title>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>input</Table.Th><Table.Th>into</Table.Th><Table.Th>route</Table.Th>
            <Table.Th>kg per kg of what the route makes</Table.Th>
            <Table.Th>forced co-products of the route (kg per kg)</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {d.nodes.filter((n) => n.edge !== null).map((n) => {
            const parent = d.nodes.find((p) => p.children.includes(n))!;
            return (
              <Table.Tr key={n.key} data-edge={n.key} onClick={() => setSelected(n.key)}
                style={{ cursor: "pointer" }}>
                <Table.Td>{labelOf(n.substance)}</Table.Td>
                <Table.Td>{labelOf(parent.substance)}</Table.Td>
                <Table.Td>{parent.route!.name}</Table.Td>
                <Table.Td><BandText band={n.edge!.kgPerKgTarget}
                  kind={parent.route!.yield?.origin ?? "assumed"}
                  reason={parent.route!.yield?.reason
                    ?? parent.route!.slate.find((s) => s.component === parent.substance)?.reason} /></Table.Td>
                <Table.Td>{parent.coProducts.length === 0 ? "none" : parent.coProducts
                  .map((c) => `${labelOf(c.component)} ${fmtBand(c.kgPerKgTarget)}`).join("; ")}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>

      <NodeDetail node={sel} choices={choices}
        onChoose={(substance, route) => setChoices({ ...choices, [substance]: route })} />
    </Box>
  );
}

function NodeDetail({ node, choices, onChoose }: {
  node: DepthNode; choices: { [s: string]: string };
  onChoose: (substance: string, route: string) => void;
}): JSX.Element {
  const r = node.route;
  return (
    <Box mt="sm" px="sm" py={8} data-node-detail={node.substance}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 }}>
      <Text size="sm" fw={600}>{labelOf(node.substance)}
        <Text span c="dimmed" size="xs"> -- {node.stop === "expanded"
          ? "made here by" : `the walk ends: ${STOP_WORD[node.stop]}`}</Text></Text>
      {r && (
        <Stack gap={2} mt={4}>
          <Group gap={6}>
            <Text size="sm" ff="monospace">{r.name}</Text>
            <EraBadge era={r.era} />
            <Badge size="xs" variant="outline">{familyOfRoute(r).label}</Badge>
          </Group>
          <Text size="xs">{r.description}</Text>
          {r.yield && (
            <Text size="xs" data-yield-reason="">
              Yield on {r.yield.basis}: <BandText band={r.yield.band}
                kind={r.yield.origin} reason={r.yield.reason} />
              {r.yield.origin === "assumed"
                ? ` -- the curator's estimate: ${r.yield.reason}`
                : ` -- read from ${r.yield.locus}`}
            </Text>
          )}
          {r.cycle && <Text size="xs" c="orange">Declared cycle: {r.cycle}</Text>}
          <Text size="xs">Choupo case: <CaseLinks route={r} /></Text>
          <Provenance route={r} />
        </Stack>
      )}
      {node.alternatives.length > 0 && (
        <Group gap={4} mt={6}>
          <Text size="xs" c="dimmed">Alternative routes:</Text>
          {node.alternatives.map((a) => (
            <Button key={a.name} size="compact-xs" data-alt={a.name}
              variant={choices[node.substance] === a.name
                || (!choices[node.substance] && r?.name === a.name) ? "filled" : "default"}
              onClick={() => onChoose(node.substance, a.name)}>
              {a.name} ({a.era})
            </Button>
          ))}
        </Group>
      )}
    </Box>
  );
}

// ---- DEPENDANTS AND FORCED CO-PRODUCTS ---------------------------------------

export function ForcedPanel({ initialRoute = "naphthaSteamCracking" }: {
  initialRoute?: string;
}): JSX.Element {
  const routes = useMemo(() => routesWithForcedCoproducts(G), []);
  const [name, setName] = useState(initialRoute);
  const route = G.routeByName.get(name)!;
  const outs = useMemo(() => {
    const t = { component: route.target, isTarget: true, kgPerKgTarget: { lo: 1, hi: 1 } };
    const rest = forcedCoProducts(G, route);
    return [t, ...rest];
  }, [route]);
  const widest = Math.max(...outs.map((o) => o.kgPerKgTarget.hi));
  return (
    <Box mt="md" data-view="forced">
      <Title order={6}>Forced co-products of a route</Title>
      <Text size="sm" c="dimmed" mt={2}>
        The target is what the route is built for; every other product is
        forced. Masses are per kilogram of the target.
      </Text>
      <Group mt={6} gap="xs" align="flex-end">
        <Select label="Route" size="xs" searchable allowDeselect={false}
          value={name} style={{ width: 360 }}
          data={routes.map((r) => ({ value: r.name, label: `${r.name} (${labelOf(r.target)})` }))}
          onChange={(v) => { if (v) setName(v); }} />
        {["naphthaSteamCracking", "hockCleavage", "chlorAlkaliElectrolysis"].map((n) => (
          <Button key={n} size="compact-xs" variant="light" onClick={() => setName(n)}>{n}</Button>
        ))}
      </Group>
      <Text size="xs" mt={6}>{route.description}</Text>
      <OriginMark of={["page", "assumption"]}
        note={route.kind === "processYield"
          ? "a slate: the curator's estimate of each share, so a band"
          : "the stoichiometric ratio of molar masses, so a point, whatever the yield band"} />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>product</Table.Th><Table.Th>role</Table.Th>
            <Table.Th>kg per kg of target</Table.Th><Table.Th>size</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {outs.map((o) => {
            const slateEntry = route.slate.find((s) => s.component === o.component);
            return (
              <Table.Tr key={o.component} data-output={o.component}
                data-forced={o.isTarget ? "no" : "yes"}>
                <Table.Td>{labelOf(o.component)}</Table.Td>
                <Table.Td>{o.isTarget ? "target" : "forced co-product"}</Table.Td>
                <Table.Td>
                  {route.kind === "processYield" && !o.isTarget
                    ? <BandText band={o.kgPerKgTarget} kind="assumed"
                      reason={slateEntry?.reason ?? ""} />
                    : <BandText band={o.kgPerKgTarget} kind="stoichiometry" />}
                </Table.Td>
                <Table.Td>
                  <Box style={{ height: 8, width: `${Math.max(2, 100 * o.kgPerKgTarget.hi / widest)}%`,
                    background: o.isTarget ? "var(--mantine-color-teal-6)" : "var(--mantine-color-orange-6)",
                    borderRadius: 2 }} />
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        Route case: <CaseLinks route={route} />
      </Text>
    </Box>
  );
}

export function ConvergencePanel({ initialSubstance = "ethylene" }: {
  initialSubstance?: string;
}): JSX.Element {
  const [sub, setSub] = useState(initialSubstance);
  const options = useMemo(() => G.substances
    .filter((s) => routesUsing(G, s.name).length > 0 || routesTo(G, s.name).length > 0)
    .map((s) => ({ value: s.name, label: `${s.label} (${s.name})` }))
    .sort((a, b) => a.label.localeCompare(b.label)), []);
  const down = useMemo(() => downstream(G, sub), [sub]);
  const users = routesUsing(G, sub);
  const makers = routesTo(G, sub);
  const forcing = routesForcing(G, sub);
  const volume = G.volumes.filter((v) => v.substances.includes(sub));
  const byDepth = useMemo(() => {
    const m: { [d: number]: string[] } = {};
    for (const x of down.reached) (m[x.depth] ??= []).push(x.substance);
    return m;
  }, [down]);
  return (
    <Box data-view="convergence">
      <Title order={5}>Dependants of a substance</Title>
      <Text size="sm" c="dimmed" mt={2}>
        The graph read forwards from a root, a feedstock or any substance:
        every route that consumes it, everything reachable from it, and the
        products at the leaves that nothing else consumes.
      </Text>
      <Group mt={6} gap="xs" align="flex-end">
        <Select label="Substance" size="xs" searchable allowDeselect={false}
          data={options} value={sub} style={{ width: 360 }}
          onChange={(v) => { if (v) setSub(v); }} />
        {["ethylene", "propylene", "benzene", "CO", "NH3", "Cl2"].map((s) => (
          <Button key={s} size="compact-xs" variant="light" onClick={() => setSub(s)}>{labelOf(s)}</Button>
        ))}
      </Group>
      <OriginMark of="page" note="counted from the records by walking the route arrows forwards" />
      <Text size="sm" mt={4} data-downstream-count="">
        {down.reached.length} substances are reachable from {labelOf(sub)};{" "}
        {down.leaves.length} of them are leaves that nothing else consumes;{" "}
        it is a reactant or feed of {users.length} routes.
      </Text>
      {volume.map((v) => (
        <Text key={v.locus} size="xs" c="dimmed" data-volume="">
          {v.value} {v.unit} ({v.basis}) -- {G.sourceById.get(v.source)?.citation ?? v.source},
          {" "}{v.locus} [{G.sourceById.get(v.source)?.licence}; read from a source]
        </Text>
      ))}
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>routes away</Table.Th><Table.Th>substances</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {Object.entries(byDepth).map(([d, list]) => (
            <Table.Tr key={d}><Table.Td>{d}</Table.Td>
              <Table.Td>{list.map(labelOf).join(", ")}</Table.Td></Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" mt={6}>
        Built by: {makers.length === 0 ? "none (a feedstock of the graph)"
          : makers.map((r) => `${r.name} (${r.era})`).join(", ")}.
        {" "}Forced as a co-product of: {forcing.length === 0 ? "none"
          : forcing.map((r) => `${r.name} (built for ${labelOf(r.target)})`).join(", ")}.
      </Text>
      <ForcedPanel />
    </Box>
  );
}

// ---- REPLACEMENT OF THE ROOTS ------------------------------------------------

const REPLACEMENT_WORD = {
  root: "a transition route builds the root itself",
  yield: "a transition route yields it as a co-product",
  feeder: "only a feeder is replaced; the root's own edge is unchanged",
  none: "no transition route recorded",
} as const;

function RouteCard({ route }: { route: Route }): JSX.Element {
  const h2 = h2PerCarbon(G, route);
  const inputs = routeInputs(G, route);
  return (
    <Box px="xs" py={6} data-route-card={route.name}
      style={{ border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 }}>
      <Group gap={6}>
        <Text size="xs" fw={600} ff="monospace">{route.name}</Text>
        <EraBadge era={route.era} />
      </Group>
      <Text size="xs">
        {inputs.map((i) => labelOf(i.component)).join(" + ")} {"->"} {labelOf(route.target)}
        {route.yield && <>{"; yield "}<BandText band={route.yield.band}
          kind={route.yield.origin} reason={route.yield.reason} /></>}
      </Text>
      <Text size="xs" data-h2-per-carbon={h2 === null ? "n/a" : String(h2)}>
        H2 per carbon: {h2 === null ? "not defined (no stoichiometry or no carbon)"
          : h2 === 0 ? "none in this step (any hydrogen entered upstream)"
            : h2 > 0 ? `${h2.toFixed(2)} (consumed)` : `${(-h2).toFixed(2)} (released)`}
      </Text>
      {route.energy.length === 0
        ? <Text size="xs" c="dimmed">No energy figure recorded for this route.</Text>
        : route.energy.map((e, i) => (
          <Text key={i} size="xs" data-energy-origin={e.origin}>
            {e.route}: <BandText band={e.band} kind={e.origin}
              reason={e.origin === "assumed" ? e.reason : e.locus} /> {e.unit}
            {e.origin === "literature" ? ` (read from ${e.locus})` : ""}
          </Text>
        ))}
      <Text size="xs">Choupo case: <CaseLinks route={route} /></Text>
    </Box>
  );
}

export function TreeOf2050Panel({ initialRoot = "syngas" }: {
  initialRoot?: string;
}): JSX.Element {
  const [rootName, setRootName] = useState(initialRoot);
  const all = useMemo(() => G.roots.map((r) => rootRoutes(G, r)), []);
  const rr = all.find((x) => x.root.name === rootName) ?? all[0]!;
  return (
    <Box data-view="tree2050">
      <Title order={5}>Replacement of the roots</Title>
      <Text size="sm" c="dimmed" mt={2}>
        For each root, the incumbent routes beside the transition routes. The
        last column of the overview states where the transition acts: on the
        root or on its feeder, and the edges downstream do not change.
      </Text>
      <OriginMark of="page" note="the record's era word, counted; H2 per carbon from the stoichiometry" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>root</Table.Th><Table.Th>incumbent routes</Table.Th>
            <Table.Th>transition routes</Table.Th><Table.Th>what the records say</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {all.map((x) => (
            <Table.Tr key={x.root.name} data-root-replacement={x.root.name}
              data-replacement={replacement(x)}
              onClick={() => setRootName(x.root.name)} style={{ cursor: "pointer" }}>
              <Table.Td>{x.root.label}</Table.Td>
              <Table.Td>{x.incumbent.length}</Table.Td>
              <Table.Td>{x.transition.length}</Table.Td>
              <Table.Td>{REPLACEMENT_WORD[replacement(x)]}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>

      <Select mt="sm" label="Root" size="xs" allowDeselect={false} style={{ width: 360 }}
        data={G.roots.map((r) => ({ value: r.name, label: r.label }))}
        value={rootName} onChange={(v) => { if (v) setRootName(v); }} />
      <Box mt={6} style={{ display: "grid", gap: 12,
        gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <Stack gap={6}>
          <Text size="xs" fw={700}>Incumbent routes</Text>
          {rr.incumbent.length === 0 && <Text size="xs" c="dimmed">no route builds this root in the records</Text>}
          {rr.incumbent.map((r) => <RouteCard key={r.name} route={r} />)}
        </Stack>
        <Stack gap={6}>
          <Text size="xs" fw={700}>Transition routes</Text>
          {rr.transition.length === 0 && <Text size="xs" c="dimmed" data-no-transition="">
            no transition route builds this root in the records</Text>}
          {rr.transition.map((r) => <RouteCard key={r.name} route={r} />)}
          {rr.alsoYields.filter((r) => r.era === "transition").map((r) => (
            <Box key={r.name}>
              <Text size="xs" c="dimmed">also yielded, not built for:</Text>
              <RouteCard route={r} />
            </Box>
          ))}
        </Stack>
      </Box>
      {rr.feeders.length > 0 && (
        <Box mt="sm" data-feeders="">
          <Text size="sm" fw={600}>Feeders replaced while the root's own edge is unchanged</Text>
          {rr.feeders.map((f) => (
            <Text key={f.reactant} size="xs">
              {labelOf(f.reactant)}: now {f.incumbent.map((r) => r.name).join(", ") || "-"};
              {" "}transition {f.transition.map((r) => r.name).join(", ")}.
            </Text>
          ))}
        </Box>
      )}
    </Box>
  );
}

// ---- The honesty strip, the sources -----------------------------------------

function HonestyAlert(): JSX.Element {
  const c = useMemo(() => census(G), []);
  return (
    <Alert color="yellow" variant="light" title="Status of the numbers"
      data-honesty="">
      All <b>{c.bands.yieldSlateAssumed}</b> yield and slate bands in this
      graph are the curator's estimates (<code>origin assumed</code>), each
      with its reason in the hover text and in the detail row; none was read
      back against a published table. {c.bands.energyAssumed} of the {c.bands.energies}{" "}
      energy figures are estimates too. The stoichiometry is checked atom by
      atom. The only figures read from a source are the IEA's{" "}
      {G.volumes.length} production volumes and {c.bands.literature} ammonia
      intensities (energy and direct CO2). {c.routesWithoutCase} of the {c.routes} routes link
      no Choupo case and are labeled so.
    </Alert>
  );
}

function SourcesTable(): JSX.Element {
  return (
    <Box>
      <Title order={5}>Sources, with their license and how well each is known</Title>
      <OriginMark of="reference" note="the list of sources in the records" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>id</Table.Th><Table.Th>work</Table.Th>
            <Table.Th>license</Table.Th><Table.Th>verification</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {G.sources.map((s) => (
            <Table.Tr key={s.id} data-source={s.id}>
              <Table.Td>{s.id}</Table.Td>
              <Table.Td>
                {s.citation}
                {s.url !== "" && <> {" "}<Anchor href={s.url} target="_blank"
                  rel="noopener noreferrer" size="xs">link</Anchor></>}
                {s.verificationNote !== "" && <Text size="xs" c="dimmed">{s.verificationNote}</Text>}
              </Table.Td>
              <Table.Td>{s.licence}</Table.Td>
              <Table.Td>{s.verification}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

// ---- The chapter ---------------------------------------------------------------

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example, headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: {
  n: number; title: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const fmt = (v: number | null | undefined, d: number): string =>
  v === null || v === undefined || !Number.isFinite(v) ? "-" : v.toFixed(d);

const MW = (name: string): number => G.byName.get(name)?.molarMass ?? NaN;

/** Atoms of one element in one substance, from its formula in the records. */
function atomsOf(name: string, el: string): number {
  const f = G.byName.get(name)?.formula;
  const a = f ? parseFormula(f) : null;
  return a?.[el] ?? 0;
}

/** The kilograms of one input per kilogram of the target at y = 1, from the
 *  record's stoichiometry and the molar masses (the floor b of step 3). */
export function floorOf(route: Route, input: string): number {
  const nu = (c: string): number => route.stoichiometry.find((t) => t.component === c)?.nu ?? NaN;
  return Math.abs(nu(input)) * MW(input) / (nu(route.target) * MW(route.target));
}

function kpi(r: RunResult | null, unit: string, key: string): number | null {
  const v = r?.kpis?.[unit]?.[key];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** Moles per hour of each species of a stream of the run (F in kmol/s). */
function molesPerHour(r: RunResult | null, stream: string): Record<string, number> | null {
  const s = r?.streams.find((x) => x.name === stream);
  if (!s?.composition) return null;
  const out: Record<string, number> = {};
  for (const [c, y] of Object.entries(s.composition)) out[c] = s.F * 3600 * y;
  return out;
}

const ELEMENTS = ["C", "H", "O"] as const;

export function TreeOfChemistryTool(): JSX.Element {
  const run = useMethodRun(TREE_WITNESS, [], "plain", "choupoSolve");
  const r = run.result;
  const runLive: EngineRun = { mode: "live", case: TREE_WITNESS, busy: run.busy };

  const co2 = G.routeByName.get("CO2toMethanol")!;
  const hock = G.routeByName.get("hockCleavage")!;
  const nh3 = G.routeByName.get("ammoniaSynthesis")!;
  const pvc = depthTree(G, "PVC", {});

  // ---- the engine's reactor on CO2 + 3 H2, at X = 1 ----------------------------------
  const nIn = molesPerHour(r, "feedStoichB");
  const nOut = molesPerHour(r, "outStoichB");
  const xi = kpi(r, "stoichB", "extent_kmol_h");
  const sIn = r?.streams.find((s) => s.name === "feedStoichB");
  const sOut = r?.streams.find((s) => s.name === "outStoichB");
  const species = ["CO2", "H2", "methanol", "water"];
  const delta = (c: string): number | null =>
    nIn && nOut ? (nOut[c] ?? 0) - (nIn[c] ?? 0) : null;
  const engineFloor = (c: string): number | null => {
    const d = delta(c), t = delta("methanol");
    return d === null || t === null || t === 0 ? null : (-d * MW(c)) / (t * MW("methanol"));
  };
  const engineEta = (): number | null => {
    const d = delta("H2"), t = delta("methanol");
    return d === null || t === null || t === 0 ? null : -d / (t * atomsOf("methanol", "C"));
  };

  const waiting = run.err !== null ? (
    <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
      <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
    </Alert>
  ) : run.busy || r === null ? (
    <Group gap="sm" wrap="nowrap" align="center">
      <Loader size="xs" />
      <Text size="xs" c="dimmed">conversion reactor on carbon dioxide and hydrogen</Text>
    </Group>
  ) : null;

  const pvcEthylene = pvc.totals.find((t) => t.substance === "ethylene");

  // ---- Example 1: the atom balance ---------------------------------------------------
  const exampleBalance = (
    <Example n={1} title="Atom balance of the carbon dioxide route to methanol and of the Hock cleavage">
      <OriginMark of="page"
        note="atoms counted from the formulas of the component records and summed over the stoichiometric numbers of the route" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th><Table.Th>equation</Table.Th>
            {ELEMENTS.map((e) => <Table.Th key={e}>sum over species, element {e}</Table.Th>)}
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {[co2, hock].map((rt) => (
            <Table.Tr key={rt.name} data-balance={rt.name}>
              <Table.Td>{rt.name}</Table.Td>
              <Table.Td>{rt.stoichiometry.map((t) => `${t.nu > 0 ? "+" : ""}${t.nu} ${labelOf(t.component)}`).join("  ")}</Table.Td>
              {ELEMENTS.map((e) => (
                <Table.Td key={e}>{rt.stoichiometry.reduce((a, t) => a + t.nu * atomsOf(t.component, e), 0)}</Table.Td>
              ))}
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        For CO<sub>2</sub> + 3 H<sub>2</sub> &rarr; CH<sub>3</sub>OH + H<sub>2</sub>O the carbon sum is
        &minus;1 + 1 = 0, the hydrogen sum &minus;6 + 4 + 2 = 0 and the oxygen sum &minus;2 + 1 + 1 = 0.
        Each element sums to zero, so the equation is balanced and the masses derived from it conserve mass.
      </Text>
    </Example>
  );

  // ---- Example 2: floor and band of methanol from carbon dioxide -------------------------
  const exampleFloor = (
    <Example n={2} title="Floor and band of the raw materials of methanol from carbon dioxide">
      <OriginMark of={["page", "assumption"]}
        note="floor from the record's stoichiometry and the component molar masses; the band divides it by the curator's yield band" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>input</Table.Th><Table.Th>|&nu;<sub>i</sub>|</Table.Th>
            <Table.Th>M<sub>i</sub> [kg/kmol]</Table.Th>
            <Table.Th>floor b<sub>i</sub> [kg/kg]</Table.Th>
            <Table.Th>need m<sub>i</sub> [kg/kg], band</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {routeInputs(G, co2).map((i) => (
            <Table.Tr key={i.component} data-floor={i.component}>
              <Table.Td>{labelOf(i.component)}</Table.Td>
              <Table.Td>{Math.abs(co2.stoichiometry.find((t) => t.component === i.component)!.nu)}</Table.Td>
              <Table.Td>{fmt(MW(i.component), 3)}</Table.Td>
              <Table.Td>{fmt(floorOf(co2, i.component), 4)}</Table.Td>
              <Table.Td><BandText band={i.kgPerKgTarget} kind="assumed" reason={co2.yield?.reason} /></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        For carbon dioxide, b = 1 &times; {fmt(MW("CO2"), 2)} / (1 &times; {fmt(MW("methanol"), 3)}) = {fmt(floorOf(co2, "CO2"), 4)} kg/kg; the
        yield band of {co2.yield ? fmtBand(co2.yield.band) : "-"} on {co2.yield?.basis} gives {fmtBand(routeInputs(G, co2)[0]!.kgPerKgTarget)} kg/kg.
        Carbon dioxide carries the basis element, so its band is exact in the sense of step 3; hydrogen does not, and its band
        is the carbon's.
      </Text>
    </Example>
  );

  // ---- Example 3: the engine's reactor ------------------------------------------------------
  const exampleEngine = (
    <Example n={3} title="Stoichiometry of CO₂ + 3 H₂ in the engine's conversion reactor, beside the records">
      <OriginMark of={["engine", "page"]} run={runLive}
        note="inlet and outlet molar flows of the conversion reactor stoichB at X = 1 (witness run in the browser); floors and hydrogen per carbon from those flows and the component molar masses, beside the same quantities from the records" />
      <Box>{waiting}</Box>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>species</Table.Th><Table.Th>inlet [kmol/h]</Table.Th>
            <Table.Th>outlet [kmol/h]</Table.Th><Table.Th>change / extent</Table.Th>
            <Table.Th>&nu; in the record</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {species.map((c) => (
            <Table.Tr key={c} data-engine-species={c}>
              <Table.Td>{labelOf(c)}</Table.Td>
              <Table.Td>{fmt(nIn ? (nIn[c] ?? 0) : null, 4)}</Table.Td>
              <Table.Td>{fmt(nOut ? (nOut[c] ?? 0) : null, 4)}</Table.Td>
              <Table.Td>{xi === null || delta(c) === null ? "-" : fmt(delta(c)! / xi, 4)}</Table.Td>
              <Table.Td>{co2.stoichiometry.find((t) => t.component === c)?.nu}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>quantity</Table.Th><Table.Th>engine</Table.Th><Table.Th>records</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          <Table.Tr data-engine-floor="CO2">
            <Table.Td>floor of CO<sub>2</sub> [kg/kg methanol]</Table.Td>
            <Table.Td>{fmt(engineFloor("CO2"), 4)}</Table.Td><Table.Td>{fmt(floorOf(co2, "CO2"), 4)}</Table.Td></Table.Tr>
          <Table.Tr data-engine-floor="H2">
            <Table.Td>floor of H<sub>2</sub> [kg/kg methanol]</Table.Td>
            <Table.Td>{fmt(engineFloor("H2"), 4)}</Table.Td><Table.Td>{fmt(floorOf(co2, "H2"), 4)}</Table.Td></Table.Tr>
          <Table.Tr data-engine-eta="">
            <Table.Td>hydrogen per carbon atom of methanol [mol/mol]</Table.Td>
            <Table.Td>{fmt(engineEta(), 3)}</Table.Td><Table.Td>{fmt(h2PerCarbon(G, co2), 3)}</Table.Td></Table.Tr>
          <Table.Tr data-engine-closure="">
            <Table.Td>mass flow in minus mass flow out [kg/h]</Table.Td>
            <Table.Td>{sIn?.F_mass !== undefined && sOut?.F_mass !== undefined
              ? ((sIn.F_mass - sOut.F_mass) * 3600).toExponential(1) : "-"}</Table.Td><Table.Td>0 by the balance</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        The reactor converts the carbon dioxide completely, X = 1, and carries no yield: its outlet is the inlet plus the
        stoichiometric numbers times the extent, so the floors it implies are the records' floors and the yield band of the
        previous example is the only addition of the chapter. The records' stoichiometric numbers and the engine's change per
        extent are the same four numbers, because the witness declares the reaction that the records state.
      </Text>
    </Example>
  );

  // ---- Example 4: PVC, the bands multiply ------------------------------------------------------
  const edges = pvc.nodes.filter((n) => n.edge !== null);
  const product = edges.filter((n) => n.stop === "root" && n.substance === "ethylene");
  const chain: DepthNode[] = [];
  if (product.length > 0) {
    let cur: DepthNode | undefined = product[0];
    while (cur) {
      chain.push(cur);
      cur = pvc.nodes.find((p) => p.children.includes(cur!));
    }
  }
  const prodLo = chain.slice(0, chain.length - 1).reduce((a, n) => a * n.edge!.kgPerKgTarget.lo, 1);
  const prodHi = chain.slice(0, chain.length - 1).reduce((a, n) => a * n.edge!.kgPerKgTarget.hi, 1);
  const exampleChain = (
    <Example n={4} title="Ethylene per kilogram of poly(vinyl chloride): the bands of three routes multiplied">
      <OriginMark of={["page", "assumption"]}
        note="the per-route bands of the records multiplied along the path from the product to ethylene (the walk of the depth view)" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>input</Table.Th><Table.Th>into</Table.Th><Table.Th>route</Table.Th>
            <Table.Th>kg per kg of what the route makes</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {chain.slice(0, chain.length - 1).reverse().map((n) => {
            const parent = pvc.nodes.find((p) => p.children.includes(n))!;
            return (
              <Table.Tr key={n.key} data-chain={n.substance}>
                <Table.Td>{labelOf(n.substance)}</Table.Td>
                <Table.Td>{labelOf(parent.substance)}</Table.Td>
                <Table.Td>{parent.route!.name}</Table.Td>
                <Table.Td><BandText band={n.edge!.kgPerKgTarget} kind="assumed"
                  reason={parent.route!.yield?.reason} /></Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" data-chain-product="">
        Product of the lower ends {prodLo.toPrecision(3)}, of the upper ends {prodHi.toPrecision(3)} kg of ethylene per kilogram of
        poly(vinyl chloride); the depth view's total is {pvcEthylene ? fmtBand(pvcEthylene.need) : "-"}.
        The bands multiply, so their relative width grows with every route added to the chain.
      </Text>
    </Example>
  );

  // ---- Example 5: the forced acetone -----------------------------------------------------------
  const acetone = hock.stoichiometry.find((t) => t.component === "acetone")!;
  const exampleHock = (
    <Example n={5} title="Acetone forced by the Hock cleavage, per kilogram of phenol">
      <OriginMark of="page"
        note="stoichiometric numbers of the record and the molar masses of the component records; a point, whatever the yield band" />
      <Text size="sm" data-hock="">
        c = {acetone.nu} &times; {fmt(MW("acetone"), 2)} / ({hock.stoichiometry.find((t) => t.component === "phenol")!.nu} &times; {fmt(MW("phenol"), 2)})
        {" "}= {fmt(MW("acetone") / MW("phenol"), 3)} kg of acetone per kilogram of phenol. The cleavage forms the pair in one
        to one molar ratio at any operating condition, and the yield band of {fmtBand(hock.yield!.band)} on {hock.yield!.basis}
        {" "}changes the cumene that is consumed, not this ratio. Production of phenol therefore fixes the supply of acetone.
      </Text>
      <ForcedPanel initialRoute="hockCleavage" />
    </Example>
  );

  // ---- Example 6: dependants of a root ---------------------------------------------------------
  const exampleDependants = (
    <Example n={6} title="Dependants of ethylene, and the production volume of ammonia">
      <ConvergencePanel />
    </Example>
  );

  // ---- Example 7: hydrogen per carbon ---------------------------------------------------------------
  const h2Routes = ["CO2toMethanol", "CO2methanation", "reverseWaterGasShift", "MTAtoluene"];
  const exampleH2 = (
    <Example n={7} title="Hydrogen per carbon atom of four routes">
      <OriginMark of="page" note="from the stoichiometric numbers of the records and the carbon atoms of the target formula; the first row is the engine's value in Example 3" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>route</Table.Th><Table.Th>target</Table.Th><Table.Th>&nu;<sub>H2</sub></Table.Th>
            <Table.Th>&nu;<sub>t</sub></Table.Th><Table.Th>n<sub>C</sub></Table.Th>
            <Table.Th>&eta;<sub>H</sub> [mol/mol]</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {h2Routes.map((n) => {
            const rt = G.routeByName.get(n);
            if (!rt) return null;
            const eta = h2PerCarbon(G, rt);
            return (
              <Table.Tr key={n} data-h2-route={n} data-h2-per-carbon={eta === null ? "n/a" : String(eta)}>
                <Table.Td>{n}</Table.Td><Table.Td>{labelOf(rt.target)}</Table.Td>
                <Table.Td>{rt.stoichiometry.find((t) => t.component === "H2")?.nu ?? "-"}</Table.Td>
                <Table.Td>{rt.stoichiometry.find((t) => t.component === rt.target)?.nu}</Table.Td>
                <Table.Td>{atomsOf(rt.target, "C")}</Table.Td>
                <Table.Td>{eta === null ? "-" : eta.toFixed(2)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="sm">
        A negative value is hydrogen released. Toluene from methanol releases it, because the aromatic ring holds fewer
        hydrogen atoms per carbon than the methanol consumed.
      </Text>
    </Example>
  );

  // ---- Example 8: ammonia volume and its hydrogen floor ---------------------------------------------
  const nh3Volume = G.volumes.find((v) => v.substances.includes("NH3"));
  const h2Volume = G.volumes.find((v) => v.substances.includes("H2"));
  const h2Floor = floorOf(nh3, "H2");
  const h2Need = routeInputs(G, nh3).find((i) => i.component === "H2")?.kgPerKgTarget;
  const exampleAmmonia = (
    <Example n={8} title="Hydrogen floor of the world production of ammonia, beside the published hydrogen production">
      <OriginMark of={["reference", "page", "assumption"]}
        note="the two volumes are read from the IEA reports named in the records; the floor is the record's stoichiometry and the molar masses; the band divides it by the curator's yield" />
      {nh3Volume && h2Volume && h2Need && (
        <Text size="sm" data-ammonia-floor="">
          The records give {nh3Volume.value} {nh3Volume.unit} of ammonia ({nh3Volume.basis}). The floor of hydrogen per kilogram of
          ammonia is 3 &times; {fmt(MW("H2"), 3)} / (2 &times; {fmt(MW("NH3"), 2)}) = {fmt(h2Floor, 4)} kg/kg, so the production
          needs at least {fmt(h2Floor * nh3Volume.value, 1)} {nh3Volume.unit} of hydrogen, and
          {" "}{fmt(h2Need.lo * nh3Volume.value, 1)} to {fmt(h2Need.hi * nh3Volume.value, 1)} {nh3Volume.unit} at the curator&apos;s yield
          band. The records give {h2Volume.value} {h2Volume.unit} for dedicated hydrogen production ({h2Volume.basis}); the floor
          is {fmt(100 * h2Floor * nh3Volume.value / h2Volume.value, 0)} % of that figure. The two volumes refer to different
          years and the second does not say how much of the hydrogen goes to ammonia, so the ratio is an order of magnitude and
          not a share.
        </Text>
      )}
      <TreeOf2050Panel initialRoot="ammonia" />
    </Example>
  );

  // ---- the chapter ---------------------------------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TREE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "roots", title: TREE_STEPS[0]!.title, pieces: [
      bench(<DepthPanel />), bench(<HonestyAlert />), { kind: "step", n: 1 }, bench(<RootsOverview />)] },
    section("balance", 2, bench(exampleBalance)),
    section("mass", 3, bench(exampleFloor), bench(exampleEngine)),
    section("chains", 4, bench(exampleChain)),
    section("coproducts", 5, bench(exampleHock)),
    section("dependants", 6, bench(exampleDependants)),
    section("hydrogen", 7, bench(exampleH2)),
    section("replacement", 8, bench(exampleAmmonia)),
    section("families", 9, bench(<FamilyPanel />), bench(
      <Example n={9} title="Why the oxidations of the tree all give off heat, and what the reactor does about it"><OxidationExample /></Example>), bench(
      <Text size="sm">
        The heat of one reaction at any temperature, and the rise of a bed without cooling, are derived in{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("reaction-enthalpy")}>
          reaction enthalpy and temperature
        </Anchor>.  Which model of a reactor fits the data at hand is the subject of{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("reactor-ladder")}>
          the ladder of reactor models
        </Anchor>.
      </Text>), bench(<ChangesTable />)),
    section("status", 10, bench(<SourcesTable />), bench(
      <Text size="sm">
        Related chapter:{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("route-screening")}>
          screening routes to a product
        </Anchor>{" "}
        (the same stoichiometric arithmetic applied to three routes to methanol, followed by thermodynamic filters).
      </Text>)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "The tree of chemistry",
    question: TREE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The records give {pvcEthylene ? fmtBand(pvcEthylene.need) : "-"} kg of ethylene per kilogram of poly(vinyl chloride).
        </Text>
        <OriginMark of={["page", "assumption"]} />
      </Group>
    ),
    steps: TREE_STEPS, quiz: TREE_QUIZ, limits: TREE_LIMITS,
    blocks,
  };
  return (
    <Box style={{ flex: 1, minHeight: 0, overflowY: "auto" }} px="md" py="sm">
      <Stack gap="md" style={{ maxWidth: 1040, margin: "0 auto" }}>
        {G.refusals.length > 0 && (
          <Alert color="red" title="Records the graph reader could not use" data-refusals="">
            {G.refusals.map((x, i) => <Text key={i} size="xs">{x}</Text>)}
          </Alert>
        )}
        <LessonDocument tool="tree-of-chemistry" doc={doc} />
      </Stack>
    </Box>
  );
}
