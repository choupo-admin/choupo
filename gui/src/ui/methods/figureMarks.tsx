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
  figureMarks -- the few SVG marks that the drawn figures of several chapters
  share (BACKLOG C1030): a text, a band whose width is a flow, a block arrow, a
  linear axis pair, the frame with its caption, and a key.  Marks only: no
  number, no fact and no color of a chapter lives here.
\*---------------------------------------------------------------------------*/

import { Box, Group, Text } from "@mantine/core";

export const INK = "var(--mantine-color-text)", DIM = "var(--mantine-color-dimmed)", PAPER = "var(--mantine-color-body)";
export const HEAT = "var(--mantine-color-orange-6)", COLD = "var(--mantine-color-blue-6)", WORK = "var(--mantine-color-violet-6)";
export const REJECT = "var(--mantine-color-gray-6)", LOSS = "var(--mantine-color-red-7)", FLOW = "var(--mantine-color-teal-6)";

export type Pt = readonly [number, number];

export function T({ x, y, children, anchor = "middle", size = 11, fill = INK, bold = false }: {
  x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; size?: number; fill?: string; bold?: boolean;
}): JSX.Element {
  return <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fill} fontWeight={bold ? 700 : undefined}>{children}</text>;
}

/** The polyline `pts` moved by `d` to the right hand of the travel (corners meet). */
export function offset(pts: readonly Pt[], d: number): Pt[] {
  const dir = (a: Pt, b: Pt): Pt => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  return pts.map((p, i) => {
    const u = i > 0 ? dir(pts[i - 1]!, p) : dir(p, pts[1]!), v = i < pts.length - 1 ? dir(p, pts[i + 1]!) : u;
    const k = d / (1 + u[0] * v[0] + u[1] * v[1]);                  // right hand of (ux, uy) on the screen: (-uy, ux)
    return [p[0] + k * (-u[1] - v[1]), p[1] + k * (u[0] + v[0])] as Pt;
  });
}

/** A flow through `pts`: `w` is its width in the drawing.  With `head`, the end carries an arrowhead as wide as the band needs to be seen. */
export function Band({ pts, w, color, id, head = false, opacity }: { pts: readonly Pt[]; w: number; color: string; id?: string; head?: boolean; opacity?: number }): JSX.Element {
  const [x2, y2] = pts[pts.length - 1]!, [x1, y1] = pts[pts.length - 2]!;
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
  const half = Math.max(4, w * 0.8), h = head ? Math.max(7, w * 0.6) : 0, bx = x2 - ux * h, by = y2 - uy * h;
  const line = [...pts.slice(0, -1), [bx, by] as Pt].map(([x, y]) => `${x},${y}`).join(" ");
  return (
    <g data-band={id} data-width={w} opacity={opacity}>
      <polyline points={line} fill="none" stroke={color} strokeWidth={w} strokeLinejoin="miter" />
      {head && <polygon points={`${x2},${y2} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`} fill={color} />}
    </g>
  );
}

/** A thin arrow of a drawing, not of a quantity: a dimension, a direction, a leader. */
export function Thin({ from, to, color = INK, both = false, width = 1.3 }: { from: Pt; to: Pt; color?: string; both?: boolean; width?: number }): JSX.Element {
  const L = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, ux = (to[0] - from[0]) / L, uy = (to[1] - from[1]) / L;
  const tip = ([x, y]: Pt, s: number): string => `${x},${y} ${x - s * ux * 7 - uy * 3.2},${y - s * uy * 7 + ux * 3.2} ${x - s * ux * 7 + uy * 3.2},${y - s * uy * 7 - ux * 3.2}`;
  const a: Pt = both ? [from[0] + ux * 6, from[1] + uy * 6] : from;
  return (
    <g>
      <line x1={a[0]} y1={a[1]} x2={to[0] - ux * 6} y2={to[1] - uy * 6} stroke={color} strokeWidth={width} />
      <polygon points={tip(to, 1)} fill={color} />{both && <polygon points={tip(from, -1)} fill={color} />}
    </g>
  );
}

/** Two linear axes with their ticks; the name of the ordinate stands above the axis, that of the abscissa below its end. */
export function Axes({ x0, x1, y0, y1, X, Y, xt, yt, xname, yname, grid = true }: {
  x0: number; x1: number; y0: number; y1: number; X: (v: number) => number; Y: (v: number) => number;
  xt: readonly number[]; yt: readonly number[]; xname?: string; yname: string; grid?: boolean;
}): JSX.Element {
  return (
    <g>
      {yt.map((v) => <g key={v}>{grid && <line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke={DIM} strokeOpacity={0.22} />}
        <line x1={x0 - 4} x2={x0} y1={Y(v)} y2={Y(v)} stroke={INK} /><T x={x0 - 7} y={Y(v) + 4} anchor="end">{String(v).replace("-", "\u2212")}</T></g>)}
      {xt.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={y0} y2={y0 + 4} stroke={INK} />{xname !== undefined && <T x={X(v)} y={y0 + 16}>{String(v).replace("-", "\u2212")}</T>}</g>)}
      <line x1={x0} x2={x1} y1={y0} y2={y0} stroke={INK} /><line x1={x0} x2={x0} y1={y0} y2={y1} stroke={INK} />
      <T x={x0 - 28} y={y1 - 9} anchor="start" fill={DIM}>{yname}</T>
      {xname !== undefined && <T x={x1} y={y0 + 31} anchor="end" fill={DIM}>{xname}</T>}
    </g>
  );
}

export function Frame({ id, caption, mark, children }: { id: string; caption: string; mark?: React.ReactNode; children: React.ReactNode }): JSX.Element {
  return (
    <Box data-figure={id} my={6}>
      {children}
      <Text size="sm" c="dimmed" mt={6} data-caption="">{caption}</Text>
      {mark}
    </Box>
  );
}

export const wide = (max: number): React.CSSProperties => ({ display: "block", width: "100%", maxWidth: max, margin: "0 auto" });

/** Panels side by side where the page is wide enough, one under the other where it is not. */
export function Panels({ min = 280, children }: { min?: number; children: React.ReactNode }): JSX.Element {
  return <Box style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`, gap: 14 }}>{children}</Box>;
}

export function Key({ items }: { items: readonly { color: string; name: string }[] }): JSX.Element {
  return (
    <Group gap="md" mt={6} justify="center" data-legend="">
      {items.map((k) => (
        <Group key={k.name} gap={5} wrap="nowrap">
          <Box style={{ width: 18, height: 11, background: k.color, borderRadius: 2, flex: "none" }} /><Text size="xs">{k.name}</Text>
        </Group>
      ))}
    </Group>
  );
}
