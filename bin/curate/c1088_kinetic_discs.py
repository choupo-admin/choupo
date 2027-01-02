#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""c1088_kinetic_discs -- the recorded simulations of the EduTools chapter `kinetic-theory`
(BACKLOG C1088; docs/design/c1088-kinetic-theory.md sections 5, 8.3 and 9, corrected by
docs/reviews/2026-12-27-c1088-review.md).

    bin/curate/c1088_kinetic_discs.py --record   run everything and write the files (some minutes)
    bin/curate/c1088_kinetic_discs.py --loops    write only the loops (seconds)
    bin/curate/c1088_kinetic_discs.py --check    exit 1 when a file is stale or a check is broken (seconds)

NOT THE ENGINE.  These are simulations of a model gas, drawn by five moving schemes; every property of a
real gas on the page comes from choupoProps.  Standard library only.

METHOD.  Hard discs in a plane (spheres in a box for the speeds), event by event: each molecule keeps the
earliest of its next contact, its next wall and its next change of cell, and between two events it flies in a
straight line.  There is no time step.  Units: diameter 1, mass 1, k T 1.  A wall reflects; a plate forgets
the molecule's velocity and returns it with the plate's own velocity plus a thermal one at the plate's
temperature.  Momentum and energy fluxes are taken in the whole gas (what every flight carries plus what every
contact hands across the line of centers) and compared with what the plates give.  The Lennard-Jones tracks are
integrated by a fourth-order symplectic rule with a fixed step, at a relative energy of 2 k T: the mean energy of
the pairs that collide in a gas at T.

THE FILES.  gui/src/ui/methods/kineticTheory/*.json, one loop each: a list of straight flights in integers
(see `encode`), so the replay is the simulation and not an interpolation.  gui/src/ui/methods/
kineticTheorySim.json: histograms, long averages and `checks`.  A check has a value, its standard error, the
theory value with where it comes from (derived here, an identity, or a source that was read), and a band written
in CHECKS before the run; a broken band stops the recorder.

STANDARD ERRORS.  Successive samples are correlated, so they are never counted as independent: a run is cut
in blocks, the estimate is a ratio of totals, and the error is the jackknife over blocks, the largest of
those with blocks of one, two and four pieces.

THE SAME BITS EVERYWHERE.  The trajectories use + - * / and sqrt only (the random draws too: sums of uniforms,
von Neumann's exponential, rejection), so --check compares every loop byte for byte on any machine.

LIMITS.  A few hundred discs: the finite-number factors that can be derived are in the theory values, the rest is
in the bands.  The theory of the three coefficients of discs is a first approximation with Enskog's density
correction (ENSKOG below, read in a secondary source), not an exact value.  In a plane the three coefficients are
"over this run": no claim is made about longer times or wider slabs.  Temperature by replay speed (`scaling`) holds
for schemes 1 and 2; the plates of scheme 4 have their own speed and temperature and would have to be scaled too.
"""
import argparse
import hashlib
import heapq
import json
import math
import random
import sys
import time
from multiprocessing import Pool
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SIM = ROOT / "gui/src/ui/methods/kineticTheorySim.json"
LOOPS = ROOT / "gui/src/ui/methods/kineticTheory"
VERSION = 1                                   # raise when the simulator or the encoding changes
Q = [8191, 50000, 1024]                       # position steps per box side, time steps per loop, speed steps
MAX_LOOP, MAX_SIM, MAX_ALL = 150_000, 30_000, 1_200_000

INF = float("inf")


def gauss12(rng):
    """A bell-shaped number from + and - only (sum of twelve uniforms); the start, not the law:
    collisions make the Maxwell law from it."""
    return sum(rng.random() for _ in range(12)) - 6.0


def exponential(rng):
    """An exact Exp(1) number by von Neumann's comparison method: no logarithm, so that every
    machine draws the same bits."""
    whole = 0
    while True:
        first = last = rng.random()
        n = 1
        while True:
            u = rng.random()
            if u > last:
                break
            last = u
            n += 1
        if n % 2:
            return whole + first
        whole += 1


def gauss_exact(rng):
    """An exact normal number: sqrt(2 E) times the cosine of a uniform angle (by rejection)."""
    while True:
        a, b = 2 * rng.random() - 1, 2 * rng.random() - 1
        s = a * a + b * b
        if 0 < s <= 1:
            return math.sqrt(2 * exponential(rng) / s) * a


class Gas:
    """Hard discs (dim 2) or hard spheres (dim 3), event by event.  Units: diameter 1, mass 1, k T 1.

    Every molecule keeps ONE predicted event: the earliest of (contact with a molecule of the
    neighboring cells, a wall, leaving its cell).  Between two events it flies straight, so there is
    no time step and no missed collision.  x: "wall" or "periodic"; y: "wall" or "plate"
    or "periodic"; z (dim 3): "wall"."""

    def __init__(self, N, Lx, Ly, dim=2, x="wall", y="wall", seed=1, shear=0.0, hot=1.0, cold=1.0,
                 mass=None, nbins=10, kT=1.0, same_speed=False):
        self.N, self.dim, self.bx, self.by = N, dim, x, y
        self.Lx, self.Ly, self.Lz = Lx, Ly, (Lx if dim == 3 else 1.0)
        self.U, self.hot, self.cold, self.nbins = shear, hot, cold, nbins
        self.m = [1.0] * N if mass is None else list(mass)
        rng = self.rng = random.Random(seed)
        px, py, pz = x == "periodic", y == "periodic", False
        X, Y, Z = [], [], []
        while len(X) < N:
            a = rng.random() * Lx if px else 0.5 + rng.random() * (Lx - 1)
            b = rng.random() * Ly if py else 0.5 + rng.random() * (Ly - 1)
            c = 0.5 + rng.random() * (self.Lz - 1) if dim == 3 else 0.5
            for k in range(len(X)):
                dx, dy, dz = a - X[k], b - Y[k], c - Z[k]
                if px:
                    dx -= Lx * round(dx / Lx)
                if py:
                    dy -= Ly * round(dy / Ly)
                if dx * dx + dy * dy + dz * dz < 1.0001:
                    break
            else:
                X.append(a); Y.append(b); Z.append(c)
        self.x, self.y, self.z = X, Y, Z
        V = [[gauss12(rng) / math.sqrt(self.m[k]) for k in range(N)] for _ in range(dim)]
        while len(V) < 3:
            V.append([0.0] * N)
        self.vx, self.vy, self.vz = V
        if same_speed:
            for k in range(N):
                s = 1 / math.sqrt(sum(v[k] * v[k] for v in V))
                for v in V:
                    v[k] *= s
        else:
            M = sum(self.m)
            for v in V:
                p = sum(self.m[k] * v[k] for k in range(N)) / M
                for k in range(N):
                    v[k] -= p
        s = math.sqrt(kT * dim * N / 2 / self.energy())
        for v in V:
            for k in range(N):
                v[k] *= s
        # cells: about 1.5 molecules each, never smaller than 1.01 diameters, never fewer than 5 in a
        # periodic direction (so that the nearest image is the right one)
        per = (N / 1.5) ** (1 / dim)
        geo = (Lx * Ly * (self.Lz if dim == 3 else 1)) ** (1 / dim)
        def ncell(L, periodic):
            return max(5 if periodic else 1, min(int(L / 1.01), int(per * L / geo + 0.5)))
        self.cx, self.cy = ncell(Lx, px), ncell(Ly, py)
        self.cz = ncell(self.Lz, False) if dim == 3 else 1
        self.wx, self.wy, self.wz = Lx / self.cx, Ly / self.cy, self.Lz / self.cz
        self.nbr = []
        for c in range(self.cx * self.cy * self.cz):
            ix, iy, iz = c % self.cx, c // self.cx % self.cy, c // (self.cx * self.cy)
            out = []
            for dz in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        jx, jy, jz = ix + dx, iy + dy, iz + dz
                        if px: jx %= self.cx
                        if py: jy %= self.cy
                        if 0 <= jx < self.cx and 0 <= jy < self.cy and 0 <= jz < self.cz:
                            out.append(jx + self.cx * (jy + self.cy * jz))
            self.nbr.append(out)
        self.cells = [[] for _ in self.nbr]
        self.cix = [min(self.cx - 1, int(a / self.wx)) for a in X]
        self.ciy = [min(self.cy - 1, int(a / self.wy)) for a in Y]
        self.ciz = [min(self.cz - 1, int(a / self.wz)) for a in Z]
        self.cell = [self.cix[k] + self.cx * (self.ciy[k] + self.cy * self.ciz[k]) for k in range(N)]
        for k in range(N):
            self.cells[self.cell[k]].append(k)
        self.t = 0.0
        self.tl = [0.0] * N                  # time at which x, y, z of k were last written
        self.turns = [0] * N                 # how often the velocity of k has changed
        self.serial = [0] * N                # number of the live prediction of k
        self.what = [None] * N
        self.heap = []
        self.ncoll = 0
        self.wrap = [0] * N                  # boxes traveled in x
        self.t0 = [0.0] * N; self.y0 = Y[:]  # start of the present straight flight
        self.path = [0.0] * N
        self.tot = dict(path=0.0, Sxy=0.0, Sey=0.0, Cxy=0.0, Cey=0.0, virial=0.0, wall=0.0,
                        pw_lo=0.0, pw_hi=0.0, ew_lo=0.0, ew_hi=0.0, up=0, down=0)
        self.flights = None                  # list of flight lengths, when asked for
        self.hits = None                     # (t, impulse) on the right wall
        self.cross = None                    # (t, x, direction, m vx, energy) at mid height
        self.log = None                      # segments (i, t, x, y, vx, vy, letter)
        self.partners = None                 # (t, i, j) of every collision
        self.bin_n = [0] * nbins; self.bin_u = [0.0] * nbins; self.bin_e = [0.0] * nbins
        for k in range(N):
            self.predict(k)

    def energy(self):
        return 0.5 * sum(self.m[k] * (self.vx[k] ** 2 + self.vy[k] ** 2 + self.vz[k] ** 2) for k in range(self.N))

    def predict(self, i):
        """The next event of i, from the present time; i's position is current."""
        t, tl, x, y, vx, vy = self.t, self.tl, self.x, self.y, self.vx, self.vy
        xi, yi, ui, vi = x[i], y[i], vx[i], vy[i]
        Lx, Ly = self.Lx, self.Ly
        hx = Lx / 2 if self.bx == "periodic" else INF
        hy = Ly / 2 if self.by == "periodic" else INF
        best, what = INF, None
        cells, sqrt = self.cells, math.sqrt
        if self.dim == 2:
            for c in self.nbr[self.cell[i]]:
                for j in cells[c]:
                    if j == i:
                        continue
                    a, b = vx[j], vy[j]
                    dt = t - tl[j]
                    rx, ry = x[j] + a * dt - xi, y[j] + b * dt - yi
                    if rx > hx: rx -= Lx
                    elif rx < -hx: rx += Lx
                    if ry > hy: ry -= Ly
                    elif ry < -hy: ry += Ly
                    a -= ui; b -= vi
                    s = rx * a + ry * b
                    if s < 0.0:
                        w = a * a + b * b
                        q = s * s - w * (rx * rx + ry * ry - 1.0)
                        if q > 0.0:
                            dt = (-s - sqrt(q)) / w
                            if dt < best: best, what = dt, j
        else:
            z, vz = self.z, self.vz
            zi, wi = z[i], vz[i]
            for c in self.nbr[self.cell[i]]:
                for j in cells[c]:
                    if j == i:
                        continue
                    a, b, d = vx[j], vy[j], vz[j]
                    dt = t - tl[j]
                    rx, ry, rz = x[j] + a * dt - xi, y[j] + b * dt - yi, z[j] + d * dt - zi
                    a -= ui; b -= vi; d -= wi
                    s = rx * a + ry * b + rz * d
                    if s < 0.0:
                        w = a * a + b * b + d * d
                        q = s * s - w * (rx * rx + ry * ry + rz * rz - 1.0)
                        if q > 0.0:
                            dt = (-s - sqrt(q)) / w
                            if dt < best: best, what = dt, j
        # leaving the cell, or a wall
        if ui > 0: dt, k = ((self.cix[i] + 1) * self.wx - xi) / ui, "x+"
        elif ui < 0: dt, k = (self.cix[i] * self.wx - xi) / ui, "x-"
        else: dt, k = INF, None
        if dt < best: best, what = dt, k
        if vi > 0: dt, k = ((self.ciy[i] + 1) * self.wy - yi) / vi, "y+"
        elif vi < 0: dt, k = (self.ciy[i] * self.wy - yi) / vi, "y-"
        else: dt, k = INF, None
        if dt < best: best, what = dt, k
        if self.bx == "wall":
            if ui > 0: dt, k = (Lx - 0.5 - xi) / ui, "xhi"
            elif ui < 0: dt, k = (0.5 - xi) / ui, "xlo"
            else: dt = INF
            if dt < best: best, what = dt, k
        if self.by != "periodic":
            if vi > 0: dt, k = (Ly - 0.5 - yi) / vi, "yhi"
            elif vi < 0: dt, k = (0.5 - yi) / vi, "ylo"
            else: dt = INF
            if dt < best: best, what = dt, k
        if self.dim == 3:
            if wi > 0: dt, k = ((self.ciz[i] + 1) * self.wz - zi) / wi, "z+"
            elif wi < 0: dt, k = (self.ciz[i] * self.wz - zi) / wi, "z-"
            else: dt = INF
            if dt < best: best, what = dt, k
            if wi > 0: dt, k = (self.Lz - 0.5 - zi) / wi, "zhi"
            elif wi < 0: dt, k = (0.5 - zi) / wi, "zlo"
            else: dt = INF
            if dt < best: best, what = dt, k
        n = self.serial[i] = self.serial[i] + 1
        self.what[i] = (what, self.turns[what] if type(what) is int else 0)
        heapq.heappush(self.heap, (t + best if best > 0 else t, i, n))

    def move(self, i):
        dt = self.t - self.tl[i]
        self.x[i] += self.vx[i] * dt; self.y[i] += self.vy[i] * dt
        if self.dim == 3:
            self.z[i] += self.vz[i] * dt
        self.tl[i] = self.t

    def close(self, i, met):
        """The straight flight of i ends here (it is about to turn): add what it carried."""
        t, T = self.t, self.tot
        u, v, w = self.vx[i], self.vy[i], self.vz[i]
        dt = t - self.t0[i]
        s2 = u * u + v * v + w * w
        s = math.sqrt(s2) * dt
        T["path"] += s
        T["Sxy"] += self.m[i] * u * v * dt; T["Sey"] += 0.5 * self.m[i] * s2 * v * dt
        self.path[i] += s
        mid = self.Ly / 2
        a, b = self.y0[i] - mid, self.y[i] - mid
        if (a < 0 <= b) or (b < 0 <= a):
            T["up" if v > 0 else "down"] += 1
            if self.cross is not None:
                tc = self.t0[i] - a / v
                self.cross.append((tc, (self.x[i] - u * (t - tc)) % self.Lx, 1 if v > 0 else -1, u, 0.5 * s2, i))
        self.t0[i] = t; self.y0[i] = self.y[i]
        if met:
            if self.flights is not None:
                self.flights.append((t, i, self.path[i]))
            self.path[i] = 0.0

    def sync(self):
        for k in range(self.N):
            self.move(k)

    def sample(self):
        """Height profiles of number, velocity along the plates and energy, at one instant."""
        nb, Ly = self.nbins, self.Ly
        for k in range(self.N):
            b = int((self.y[k] + self.vy[k] * (self.t - self.tl[k])) / Ly * nb)
            b = 0 if b < 0 else nb - 1 if b >= nb else b
            self.bin_n[b] += 1; self.bin_u[b] += self.vx[k]
            self.bin_e[b] += self.vx[k] ** 2 + self.vy[k] ** 2 + self.vz[k] ** 2

    def snapshot(self):
        self.sync()
        for k in range(self.N):
            self.close(k, False)
        return dict(self.tot, t=self.t, ncoll=self.ncoll, n=self.bin_n[:], u=self.bin_u[:], e=self.bin_e[:])

    def note(self, i, letter):
        self.log.append((i, self.t, self.x[i], self.y[i], self.vx[i], self.vy[i], letter))

    def start_log(self):
        self.sync(); self.log = []
        for k in range(self.N):
            self.note(k, "s")

    def run(self, until=INF, collisions=None, every=None, at=None):
        """Run to a time or a number of collisions; at(t) is called every `every` time units."""
        stop = INF if collisions is None else self.ncoll + collisions
        nxt = self.t + every if every else INF
        heap, serial, what, turns, tot = self.heap, self.serial, self.what, self.turns, self.tot
        vx, vy, vz, m, pop = self.vx, self.vy, self.vz, self.m, heapq.heappop
        while self.ncoll < stop:
            te, i, n = heap[0]
            if n != serial[i]:
                pop(heap); continue
            while nxt <= te and nxt <= until:
                self.t = nxt; at(); nxt += every
            if te > until:
                self.t = until; break
            pop(heap)
            self.t = te
            self.move(i)
            w, k = what[i]
            if type(w) is int:
                j = w
                if turns[j] != k:            # the partner has turned meanwhile: look again
                    self.predict(i); continue
                self.move(j)
                rx, ry, rz = self.x[j] - self.x[i], self.y[j] - self.y[i], self.z[j] - self.z[i]
                if self.bx == "periodic":
                    if rx > self.Lx / 2: rx -= self.Lx
                    elif rx < -self.Lx / 2: rx += self.Lx
                if self.by == "periodic":
                    if ry > self.Ly / 2: ry -= self.Ly
                    elif ry < -self.Ly / 2: ry += self.Ly
                r = math.sqrt(rx * rx + ry * ry + rz * rz)
                rx /= r; ry /= r; rz /= r
                self.close(i, True); self.close(j, True)
                dv = (vx[j] - vx[i]) * rx + (vy[j] - vy[i]) * ry + (vz[j] - vz[i]) * rz
                mi, mj = m[i], m[j]
                J = 2 * mi * mj / (mi + mj) * dv
                a, b = J / mi, J / mj
                e0 = vx[i] ** 2 + vy[i] ** 2 + vz[i] ** 2
                vx[i] += a * rx; vy[i] += a * ry; vx[j] -= b * rx; vy[j] -= b * ry
                if self.dim == 3:
                    vz[i] += a * rz; vz[j] -= b * rz
                e1 = vx[i] ** 2 + vy[i] ** 2 + vz[i] ** 2
                tot["Cxy"] -= J * rx * ry; tot["Cey"] -= 0.5 * mi * (e1 - e0) * ry
                tot["virial"] -= J           # impulse along the line of centers times one diameter
                turns[i] += 1; turns[j] += 1; self.ncoll += 1
                if self.log is not None:
                    self.note(i, "c"); self.note(j, "c")
                if self.partners is not None:
                    self.partners.append((te, min(i, j), max(i, j)))
                self.predict(i); self.predict(j)
                continue
            if w[1:] in ("+", "-"):          # into the next cell: no change of motion
                step = 1 if w[1] == "+" else -1
                if w[0] == "x":
                    q = self.cix[i] + step
                    self.x[i] = (q if step > 0 else q + 1) * self.wx
                    if q == self.cx: q = 0; self.x[i] = 0.0; self.wrap[i] += 1
                    elif q < 0: q = self.cx - 1; self.x[i] = self.Lx; self.wrap[i] -= 1
                    self.cix[i] = q
                elif w[0] == "y":
                    q = self.ciy[i] + step
                    self.y[i] = (q if step > 0 else q + 1) * self.wy
                    if q == self.cy: q = 0; self.y[i] = 0.0
                    elif q < 0: q = self.cy - 1; self.y[i] = self.Ly
                    self.ciy[i] = q
                else:
                    q = self.ciz[i] + step
                    self.z[i] = (q if step > 0 else q + 1) * self.wz
                    self.ciz[i] = q
                self.cells[self.cell[i]].remove(i)
                c = self.cell[i] = self.cix[i] + self.cx * (self.ciy[i] + self.cy * self.ciz[i])
                self.cells[c].append(i)
                self.predict(i); continue
            self.close(i, False)
            axis, top = w[0], w[1:] == "hi"
            if axis == "x":
                tot["wall"] += 2 * m[i] * abs(vx[i])
                if top and self.hits is not None:
                    self.hits.append((te, 2 * m[i] * abs(vx[i])))
                vx[i] = -vx[i]
            elif axis == "z":
                vz[i] = -vz[i]
            elif self.by == "wall":
                tot["wall"] += 2 * m[i] * abs(vy[i]); vy[i] = -vy[i]
            else:                            # a plate: forgets the old velocity, gives one of its own
                T = self.hot if top else self.cold
                e0, p0 = vx[i] ** 2 + vy[i] ** 2, vx[i]
                vx[i] = (self.U if top else -self.U) + math.sqrt(T) * gauss_exact(self.rng)
                v = math.sqrt(2 * T * exponential(self.rng))
                vy[i] = -v if top else v
                side = "hi" if top else "lo"
                tot["pw_" + side] += vx[i] - p0
                tot["ew_" + side] += 0.5 * (vx[i] ** 2 + vy[i] ** 2 - e0)
            turns[i] += 1
            if self.log is not None:
                self.note(i, "w")
            self.predict(i)
        return self

    def nearest(self):
        """Smallest distance between two centers now; below 1 would be a missed collision."""
        self.sync(); best = INF
        for i in range(self.N):
            for j in range(i):
                dx, dy, dz = self.x[i] - self.x[j], self.y[i] - self.y[j], self.z[i] - self.z[j]
                if self.bx == "periodic": dx -= self.Lx * round(dx / self.Lx)
                if self.by == "periodic": dy -= self.Ly * round(dy / self.Ly)
                best = min(best, dx * dx + dy * dy + dz * dz)
        return math.sqrt(best)
# ------------------------------------------------------------------ one Lennard-Jones collision

Y1 = 1 / (2 - 2 ** (1 / 3))                    # Yoshida's fourth-order symplectic composition
Y0 = 1 - 2 * Y1


def pair_force(x, y):
    i2 = 1 / (x * x + y * y)
    i6 = i2 * i2 * i2
    f = 24 * i6 * (2 * i6 - 1) * i2
    return f * x, f * y


def pair_energy(r):
    i6 = r ** -6
    return 4 * i6 * (i6 - 1)


def track(E, b, start, ds):
    """One molecule thrown at another; relative motion, reduced mass 1, units sigma and epsilon.
    Fixed step dt = ds / speed at infinity.  Returns the path [(t, x, y)], the largest relative
    drift of energy and of angular momentum, and the deflection angle in radians (signed:
    positive = pushed away, below -pi = has gone round)."""
    v0 = math.sqrt(2 * E)
    dt = ds / v0
    x, y = -start, b
    u = math.sqrt(2 * (E - pair_energy(math.hypot(x, y))))
    y = b * v0 / u                             # the angular momentum of impact parameter b
    w = 0.0
    e0, l0 = 0.5 * u * u + pair_energy(math.hypot(x, y)), x * w - y * u
    t, path, de, dl, turned = 0.0, [(0.0, x, y)], 0.0, 0.0, 0.0
    fx, fy = pair_force(x, y)
    n = 0
    while x * x + y * y <= start * start + b * b + 1 or n < 10:
        u1, w1 = u, w
        for c in (Y1, Y0, Y1):
            h = c * dt
            u += 0.5 * h * fx; w += 0.5 * h * fy
            x += h * u; y += h * w
            fx, fy = pair_force(x, y)
            u += 0.5 * h * fx; w += 0.5 * h * fy
        turned += math.atan2(u1 * w - w1 * u, u1 * u + w1 * w)
        n += 1; t = n * dt
        path.append((t, x, y))
        e = 0.5 * (u * u + w * w) + pair_energy(math.hypot(x, y))
        de = max(de, abs(e - e0) / e0)
        dl = max(dl, abs(x * w - y * u - l0) / max(abs(l0), v0))
        if n > 4_000_000:
            raise SystemExit("c1088: a track does not leave")
    return path, de, dl, turned


def deflection(E, rm, nq):
    """Deflection angle of the track whose nearest approach is rm (outermost turning point), and its
    impact parameter squared: chi = pi - 2 b int dr / (r^2 sqrt(1 - b^2/r^2 - V/E)), with
    rm/r = sin(theta), midpoint rule."""
    b2 = rm * rm * (1 - pair_energy(rm) / E)
    if b2 <= 0:
        return 0.0, math.pi
    k, a6 = b2 / (rm * rm), rm ** -6
    s = 0.0
    for sn, cs in SINCOS[nq]:
        u6 = sn ** 6 * a6
        s += cs / math.sqrt(max(1e-300, 1 - k * sn * sn - 4 * u6 * (u6 - 1) / E))
    return b2, math.pi - 2 * math.sqrt(k) * s * (math.pi / 2 / nq)


class SinCos(dict):
    def __missing__(self, n):
        v = self[n] = [(math.sin((i + 0.5) * math.pi / 2 / n), math.cos((i + 0.5) * math.pi / 2 / n)) for i in range(n)]
        return v


SINCOS = SinCos()


def viscosity_section(E, nr, nq):
    """Q*(E) = 3 int (1 - cos^2 chi) b db (1 for a hard sphere of diameter sigma).  The variable is
    the nearest approach r, because b^2(r) = r^2 (1 - V/E) needs no root to be searched; below the
    energy where a pair can circle (E < 0.8 epsilon) the stretch of r that no track reaches is cut."""
    b2 = lambda r: r * r * (1 - pair_energy(r) / E)
    bisect = lambda f, lo, hi: _bisect(f, lo, hi)
    core = bisect(lambda r: 1 - pair_energy(r) / E, 0.3, 1.0)          # head on: V(r) = E
    parts = [(core, RFAR)]
    db2 = lambda r: 2 * r + (4 / E) * (10 * r ** -11 - 4 * r ** -5)    # d(b^2)/dr
    scan = [1.0 + 0.002 * i for i in range(2500)]
    turns = [(p, q) for p, q in zip(scan, scan[1:]) if db2(p) * db2(q) < 0]
    if len(turns) == 2:
        outer = bisect(db2, *turns[1])
        top = bisect(db2, *turns[0])
        inner = bisect(lambda r: b2(r) - b2(outer), core, top)
        parts = [(core, inner), (outer, RFAR)]
    total = 0.0
    for lo, hi in parts:
        for i in range(nr):                    # midpoint rule, points crowded at both ends
            s = (i + 0.5) / nr
            if hi == RFAR:                     # logarithmic in the distance from the inner end
                r = lo + (hi - lo) * s ** 3; dr = (hi - lo) * 3 * s * s / nr
            else:
                r = lo + (hi - lo) * (1 - (1 - s) ** 3); dr = (hi - lo) * 3 * (1 - s) ** 2 / nr
            _, chi = deflection(E, r, nq)
            total += math.sin(chi) ** 2 * 0.5 * db2(r) * dr
    return 3 * total


def _bisect(f, lo, hi):
    a = f(lo)
    for _ in range(80):
        m = 0.5 * (lo + hi)
        if (f(m) > 0) == (a > 0):
            lo = m
        else:
            hi = m
    return 0.5 * (lo + hi)


RFAR = 8.0


def omega22(Ts, ne, nr, nq):
    """Omega(2,2)*(T*) = (1 / 6 T*^4) int Q*(E) E^3 exp(-E/T*) dE, on one grid of energies."""
    lo, hi = math.log(0.05), math.log(40 * max(Ts))
    out = dict.fromkeys(Ts, 0.0)
    for i in range(ne):
        E = math.exp(lo + (hi - lo) * (i + 0.5) / ne)
        q = viscosity_section(E, nr, nq)
        for T in Ts:
            out[T] += q * E ** 4 * math.exp(-E / T) * (hi - lo) / ne / (6 * T ** 4)
    return out
# ------------------------------------------------------------------ what theory is certain

def g_contact(phi):
    """Pair distribution of discs at contact (Henderson 1975, as eq. 6 of ENSKOG prints it).  Its first order
    in density, 1.5625 phi, is the common area of two circles at contact, 1.5640 phi (derived)."""
    return (1 - 7 * phi / 16) / (1 - phi) ** 2


ENSKOG = "Garcia-Rojo, Luding and Brey, arXiv cond-mat/0511671, eqs. 5, 6, 15, 16, 30, 31 (they cite Gass 1971, not opened)"


def enskog(what, phi):
    """First approximation for discs with Enskog's density correction, at k T = 1 (ENSKOG)."""
    g = g_contact(phi)
    if what == "viscosity":
        return 0.5 / math.sqrt(math.pi) * (1 / g + 2 * phi + (1 + 8 / math.pi) * g * phi ** 2)
    if what == "conductivity":
        return 2 / math.sqrt(math.pi) * (1 / g + 3 * phi + (9 / 4 + 4 / math.pi) * g * phi ** 2)
    return 1 / (2 * (4 * phi / math.pi) * g * math.sqrt(math.pi))      # self-diffusivity


def wall_force_level(N, L):
    """Force on a wall times the width the centers reach, over N k T, for discs in a square box with
    walls.  Second virial term exact for the box (probability that two random points of a square are
    closer than 1), times g_contact."""
    a = L - 1
    phi = N * math.pi / 4 / (a * a)
    pairs = (N - 1) / 4 * (2 * math.pi / a ** 2 - 8 / a ** 3 + 2 / a ** 4)
    return 1 + pairs * g_contact(phi)


def constant_energy(f):
    """Mean of |v_x| for f velocity components at fixed total energy, over its canonical value."""
    return math.sqrt(f / 2) * math.exp(math.lgamma(f / 2) - math.lgamma((f + 1) / 2))


def maxwell_cdf(v):
    return math.erf(v / math.sqrt(2)) - math.sqrt(2 / math.pi) * v * math.exp(-v * v / 2)


def neufeld(T):
    """The engine's fit, src/thermo/transport/NeufeldOmega.cpp, omega22."""
    return 1.16145 / T ** 0.14874 + 0.52487 / math.exp(0.77320 * T) + 2.16178 / math.exp(2.43787 * T)


ELEMENTARY = math.sqrt(math.pi) / 8           # (1/2) n m v lambda = this * sqrt(m k T) / d; dilute discs

# ------------------------------------------------------------------ blocks and their errors

def differ(a, b):
    return {k: ([q - p for p, q in zip(a[k], b[k])] if isinstance(a[k], list) else b[k] - a[k]) for k in a}


def total(blocks):
    out = {}
    for b in blocks:
        for k, v in b.items():
            if isinstance(v, list):
                out[k] = [p + q for p, q in zip(out[k], v)] if k in out else v[:]
            else:
                out[k] = out.get(k, 0) + v
    return out


def jack(blocks, f):
    """f(total) and its jackknife standard error, the largest over blocks of 1, 2 and 4 pieces."""
    value, worst = f(total(blocks)), 0.0
    for size in (1, 2, 4):
        g = [total(blocks[i:i + size]) for i in range(0, len(blocks) - size + 1, size)]
        n = len(g)
        if n < 6:
            break
        out = [f(total(g[:i] + g[i + 1:])) for i in range(n)]
        m = sum(out) / n
        worst = max(worst, math.sqrt((n - 1) / n * sum((v - m) ** 2 for v in out)))
    return value, worst


def blocks_of(gas, collisions, n, every=None):
    out, a = [], gas.snapshot()
    for _ in range(n):
        gas.run(collisions=collisions // n, every=every, at=gas.sample)
        b = gas.snapshot()
        out.append(differ(a, b)); a = b
    return out


def side(N, phi, aspect=1.0):
    """Box sides (Lx, Ly) for N discs covering the fraction phi of the plane."""
    A = N * math.pi / 4 / phi
    return math.sqrt(A * aspect), math.sqrt(A / aspect)


# ------------------------------------------------------------------ parameters

BOX = side(100, 0.03)                         # scheme 1: one box, 50 or 100 discs
TUBE = side(60, 0.02)                         # scheme 3: one box, 60, 120 or 240 discs
SLAB = side(120, 0.05, 1.3)                   # scheme 4: one slab, 60 or 120 discs
LOOP = {
    "impactsN100": dict(kind="box", N=100, box=BOX, seed=5, settle=2000, loop=250.0, still=0.72, fine=2048),
    "impactsN50": dict(kind="box", N=50, box=BOX, seed=5, settle=2000, loop=250.0, still=0.72, fine=4096),
    "pathLow": dict(kind="path", N=60, box=TUBE, seed=5, settle=2000, loop=200.0, still=0.8, fine=4096),
    "pathMid": dict(kind="path", N=120, box=TUBE, seed=5, settle=2000, loop=110.0, still=0.8),
    "pathHigh": dict(kind="path", N=240, box=TUBE, seed=5, settle=3000, loop=44.0, still=0.8),
    "slabMomentum": dict(kind="slab", N=120, box=SLAB, seed=5, settle=6000, loop=135.0, still=0.8,
                         carried="momentum", plates=[0.5, -0.5], hot=1.0, cold=1.0),
    "slabMomentumHalf": dict(kind="slab", N=60, box=SLAB, seed=5, settle=3000, loop=135.0, still=0.8, fine=4096,
                             carried="momentum", plates=[0.5, -0.5], hot=1.0, cold=1.0),
    "slabHeat": dict(kind="slab", N=120, box=SLAB, seed=5, settle=6000, loop=135.0, still=0.8,
                     carried="heat", plates=[0.0, 0.0], hot=1.3, cold=0.7),
    "slabIdentity": dict(kind="slab", N=120, box=SLAB, seed=5, settle=6000, loop=135.0, still=0.3,
                         carried="identity", plates=None),
}
TRACKS = dict(T=[1.0, 3.0, 30.0], energyOverT=2.0, b=[0.0, 0.45, 0.9, 1.35, 1.8], start=8.0, step=0.001,
              window=3.5, frames=160)
OMEGA = dict(T=[0.3, 1.0, 3.0, 10.0, 30.0], grid=[120, 120, 100])
LONG = {
    "impacts": dict(N=[100, 50], collisions=400_000, blocks=24, seed=21),
    "path": dict(N=400, phi=[0.02, 0.04, 0.08], collisions=400_000, blocks=24, seed=22),
    "speeds": dict(N=200, phi=0.01, collisions=100_000, blocks=24, seeds=[23], step=0.2, upto=8),
    "masses": dict(N=[100, 100], mass=[1, 10], phi=0.01, collisions=120_000, blocks=24, seeds=[24, 25, 26, 27], step=0.5, upto=24),
    "momentum": dict(N=200, phi=[0.05, 0.025], plate=0.5, collisions=480_000, blocks=12, seeds=[31, 32, 33, 34]),
    "heat": dict(N=200, phi=[0.05], hot=1.3, cold=0.7, collisions=480_000, blocks=12, seeds=[41, 42, 43, 44]),
    "identity": dict(N=200, phi=[0.05, 0.025], collisions=400_000, seeds=[51, 52]),
    "profiles": dict(times=[10, 20, 40, 80, 135, 270, 540, 1000, 2000, 4000, 8000, 16000]),
}

# ------------------------------------------------------------------ the checks and their bands (fixed before the run)
# id: (scheme, what is measured, what the band is on, lowest, highest)

CHECKS = {
    "energyDrift": (1, "largest relative change of energy of any run without plates", "value", 0, 1e-10),
    "nearestCenters": (1, "smallest distance between two centers at the end of any run, in diameters", "value", 0.999999, INF),
    "wallForce100": (1, "force on a wall times the width the centers reach, over N k T, 100 discs", "ratio", 0.995, 1.005),
    "wallForce50": (1, "the same, 50 discs", "ratio", 0.995, 1.005),
    "wallForceVirial": (1, "the same force from the walls and from the motion inside (an identity)", "ratio", 0.9995, 1.0005),
    "wallForceDouble": (1, "force with 100 discs over force with 50", "ratio", 0.99, 1.01),
    "impulse": (1, "mean impulse of one impact, in sqrt(m k T)", "ratio", 0.99, 1.01),
    "temperatureExact": (1, "collisions with the same partners at k T = 4 as at 1, times exactly halved, of 5000", "value", 5000, 5000),
    "temperatureTwo": (1, "collisions with the same partners at k T = 2 as at 1, times over sqrt 2 within 1e-9", "value", 150, INF),
    "meanSpeed": (2, "mean speed of 200 equal spheres", "ratio", 0.997, 1.003),
    "speedBins": (2, "largest difference between a bar of the long average and the Maxwell curve, as a fraction of the molecules", "value", 0, 0.005),
    "energyShare": (2, "mean kinetic energy, heavy over light (mass 10 to 1)", "sigma", -2, 2),
    "lightBins": (2, "as speedBins, light molecules of the mixture", "value", 0, 0.005),
    "heavyBins": (2, "as speedBins, heavy molecules of the mixture", "value", 0, 0.005),
    "pathLow": (3, "mean free path at packing fraction 0.02, in diameters", "ratio", 0.99, 1.01),
    "pathMid": (3, "mean free path at packing fraction 0.04", "ratio", 0.99, 1.01),
    "pathHigh": (3, "mean free path at packing fraction 0.08", "ratio", 0.985, 1.015),
    "pathDouble": (3, "free path at 0.02 over free path at 0.04", "ratio", 0.99, 1.01),
    "momentumFluxes": (4, "momentum flux in the gas over that given by the plates, packing fraction 0.05", "ratio", 0.98, 1.02),
    "momentumFluxesHalf": (4, "the same at 0.025", "ratio", 0.98, 1.02),
    "viscosity": (4, "viscosity at 0.05, in sqrt(m k T)/d at the temperature of the middle", "ratio", 0.9, 1.1),
    "viscosityHalf": (4, "viscosity at 0.025, same unit", "ratio", 0.9, 1.1),
    "viscosityFactor": (4, "viscosity at 0.05 over the elementary (1/2) n m v lambda", "ratio", 0.9, 1.1),
    "viscosityFactorHalf": (4, "viscosity at 0.025 over the elementary (1/2) n m v lambda", "ratio", 0.9, 1.1),
    "viscosityTwoDensities": (4, "viscosity at 0.025 over viscosity at 0.05", "ratio", 0.9, 1.1),
    "crossings": (4, "crossings of mid height per time and width at 0.05", "ratio", 0.98, 1.02),
    "crossingsHalf": (4, "the same at 0.025", "ratio", 0.98, 1.02),
    "heatFluxes": (4, "energy flux in the gas over that given by the plates", "ratio", 0.98, 1.02),
    "conductivity": (4, "conductivity at 0.05, in k sqrt(k T/m)/d at the temperature of the middle", "ratio", 0.9, 1.1),
    "diffusivity": (4, "self-diffusivity at 0.05, in d sqrt(k T/m), over this run", "ratio", 0.9, 1.15),
    "diffusivityHalf": (4, "self-diffusivity at 0.025, over this run", "ratio", 0.9, 1.15),
    "diffusivityTwoDensities": (4, "self-diffusivity at 0.025 over that at 0.05", "ratio", 0.9, 1.1),
    "mixing": (4, "share of the upper molecules still above mid height, against the diffusion equation with the measured self-diffusivity", "ratio", 0.95, 1.05),
    "trackEnergy": (5, "largest relative drift of energy of a track", "value", 0, 1e-6),
    "trackMomentum": (5, "largest relative drift of angular momentum of a track", "value", 0, 1e-6),
    "headOn": (5, "deflection of the head-on track, degrees", "ratio", 0.999999, 1.000001),
    "trackAngles": (5, "largest difference between the angle of a track and the angle from the integral, degrees", "value", 0, 0.05),
    "omega0.3": (5, "collision integral Omega(2,2)* at T* = 0.3 by quadrature, against the engine's fit", "ratio", 0.997, 1.003),
    "omega1": (5, "the same at T* = 1", "ratio", 0.997, 1.003),
    "omega3": (5, "the same at T* = 3", "ratio", 0.997, 1.003),
    "omega10": (5, "the same at T* = 10", "ratio", 0.997, 1.003),
    "omega30": (5, "the same at T* = 30", "ratio", 0.997, 1.003),
}


def sig(v, n=6):
    return v if isinstance(v, (int, str)) or v is None else float(f"{v:.{n}g}")


def judge(name, c):
    """The number the band is on, and whether it is inside."""
    on, lo, hi = CHECKS[name][2:]
    x = c["value"] / c["theory"] if on == "ratio" else (c["value"] - c["theory"]) / c["se"] if on == "sigma" else c["value"]
    return x, lo <= x <= hi


def checked(name, value, se=None, theory=None, source=None):
    scheme, what, on, lo, hi = CHECKS[name]
    c = dict(scheme=scheme, what=what, value=sig(value))
    if se is not None: c["se"] = sig(se, 2)
    if theory is not None: c["theory"] = sig(theory); c["theoryFrom"] = source
    c["bandOn"] = {"ratio": "value / theory", "value": "value", "sigma": "(value - theory) / se"}[on]
    c["band"] = [lo, hi if hi < INF else None]
    c["inBand"] = sig(judge(name, c)[0]) if on != "value" else c["value"]
    return name, c


MODEL = {1: "hard discs in a plane", 2: "hard spheres in a box, counted", 3: "hard discs in a plane",
         4: "hard discs in a plane", 5: "two molecules, Lennard-Jones"}
SCALING = "exact: time ~ T^-1/2, impulse ~ T^1/2"

# ------------------------------------------------------------------ the loops

def sha(name):
    p = dict(version=VERSION, q=Q, run=LOOP.get(name) or (TRACKS if name == "collision" else [LONG, OMEGA, LOOP]))
    return hashlib.sha256(json.dumps(p, sort_keys=True).encode()).hexdigest()[:16]


def gas_of(p):
    Lx, Ly = p["box"]
    if p["kind"] != "slab":
        return Gas(p["N"], Lx, Ly, seed=p["seed"])
    if p["plates"] is None:
        return Gas(p["N"], Lx, Ly, x="periodic", y="wall", seed=p["seed"])
    return Gas(p["N"], Lx, Ly, x="periodic", y="plate", seed=p["seed"], shear=p["plates"][0], hot=p["hot"], cold=p["cold"])


def encode(name):
    """One loop: settle, then log every straight flight for the time of the loop.

    seg: groups of six integers (i, t, x, y, vx, vy); x in steps of box/q0, t in steps of loop/q1, speeds in
    steps of 1/q2.  The replay is x + vx (t_now - t).  t is rounded and x is then moved along the new flight to
    the rounded t, so rounding the time costs nothing on the flight that begins.
    event: one letter per group: s start of the loop, w turned by a wall or plate, c contact; two
    consecutive c groups are the two partners of one contact."""
    p = LOOP[name]
    g = gas_of(p)
    g.run(collisions=p["settle"])
    g.snapshot()
    g.path = [0.0] * g.N
    t0, T, fine = g.t, p["loop"], p.get("fine", Q[2])
    g.start_log(); g.hits, g.cross, g.flights = [], [], []
    n0 = g.ncoll
    g.run(until=t0 + T)
    g.snapshot()                               # closes the open flights, so late crossings are counted
    Lx, Ly = p["box"]
    seg, letters = [], []
    tick = lambda t: round((t - t0) / T * Q[1])
    for i, t, x, y, u, v, letter in g.log:
        k = tick(t); d = t0 + k * T / Q[1] - t
        X, Y = x + u * d, y + v * d
        if g.bx == "periodic": X %= Lx
        seg += [i, k, round(X / Lx * Q[0]), round(Y / Ly * Q[0]), round(u * fine), round(v * fine)]
        letters.append(letter)
    doc = {
        "model": MODEL[4 if p["kind"] == "slab" else 3 if p["kind"] == "path" else 1], "units": "diameter 1, mass 1, k T 1",
        "N": g.N, "box": [round(Lx, 4), round(Ly, 4)],
        "boundary": {"x": g.bx, "y": g.by}, "loop": T, "q": [Q[0], Q[1], fine], "collisions": g.ncoll - n0,
        "still": {"t": round(p["still"] * T, 3), "trail": 10},
    }
    if p["kind"] == "box":
        doc["temperatureScaling"] = SCALING
        doc["gauge"] = "force on the right wall, which is fixed"
        doc["wallHitsUnit"] = "t in steps of loop/q[1]; impulse on the right wall in 1/1000 sqrt(m k T)"
        doc["wallHits"] = [n for t, J in g.hits for n in (tick(t), round(1000 * J))]
        a = Lx - 1
        doc["wallForce"] = {"noRoomTaken": sig(g.N / a), "withRoomTaken": sig(g.N / a * wall_force_level(g.N, Lx)),
                            "thisLoop": sig(sum(J for _, J in g.hits) / T)}
    if p["kind"] == "path":
        counts = [0] * g.N
        for _, i, _ in g.flights: counts[i] += 1
        first = {}
        for t, i, _ in g.flights: first.setdefault(i, t)
        whole = [(i, s) for t, i, s in g.flights if first[i] != t]
        mean = sum(s for _, s in whole) / len(whole)
        own_mean = lambda k: sum(s for i, s in whole if i == k) / max(1, counts[k] - 1)
        middle_count = sorted(counts)[g.N // 2]
        m = min((k for k in range(g.N) if abs(counts[k] - middle_count) <= 1), key=lambda k: (abs(own_mean(k) - mean), k))
        doc["marked"] = m
        doc["markedRule"] = "of the discs with the median number of contacts in the loop, give or take one, the one whose mean flight is nearest to the mean of all of them"
        doc["flightRule"] = "a flight ends at a contact with another disc; a wall turns it and does not end it"
        doc["markedFlightsUnit"] = "t of the contact in steps of loop/q[1]; flight length in 1/100 diameter; the first began before the loop"
        doc["markedFlights"] = [n for t, i, s in g.flights if i == m for n in (tick(t), round(100 * s))]
        doc["meanFlightThisLoop"] = sig(mean, 4)
    if p["kind"] == "slab":
        doc["carried"] = p["carried"]
        doc["plates"] = p["plates"]
        if p["carried"] == "heat": doc["plateTemperatures"] = {"upper": p["hot"], "lower": p["cold"]}
        top = {k: g_y > Ly / 2 for k, g_y in ((s[0], s[3]) for s in g.log[:g.N])}
        if p["carried"] == "identity":
            doc["kind"] = [1 if top[k] else 0 for k in range(g.N)]
            doc["kindRule"] = "1: above mid height when the loop starts"
        doc["crossUnit"] = "disc, t in steps of loop/q[1], x in steps of box/q[0], direction (1 up), carried in 1/100 (" + {
            "momentum": "velocity along the plates", "heat": "kinetic energy", "identity": "100 for a disc of kind 1"}[p["carried"]] + ")"
        cross = []
        for tc, x, up, u, e, i in sorted(g.cross):
            if tc < t0: continue
            c = {"momentum": u, "heat": e, "identity": float(top[i])}[p["carried"]]
            cross += [i, tick(tc), round(x / Lx * Q[0]), up, round(100 * c)]
        doc["cross"] = cross
    doc["event"] = "".join(letters)
    doc["seg"] = seg
    doc["parameters_sha"] = sha(name)
    return doc


def collision_file():
    """Fifteen tracks and what is conserved along them."""
    p = TRACKS
    k_E = p["energyOverT"]
    R, out, worst = p["window"], [], dict(e=0.0, l=0.0, head=180.0, angle=0.0)
    for T in p["T"]:
        E = k_E * T
        v0, tracks = math.sqrt(2 * E), []
        runs = []
        for b in p["b"]:
            path, de, dl, chi = track(E, b, p["start"], p["step"])
            worst["e"], worst["l"] = max(worst["e"], de), max(worst["l"], dl)
            if b == 0:
                worst["head"] = math.degrees(abs(chi))
            elif abs(chi) < math.pi:           # a track that goes round amplifies any difference: not compared
                r = min(math.hypot(x, y) for _, x, y in path)
                lo, hi = r - 0.02, r + 0.02    # the r whose b^2 is this one, near the closest approach
                f = lambda q: q * q * (1 - pair_energy(q) / E) - b * b
                chi2 = deflection(E, _bisect(f, lo, hi), 400)[1]
                worst["angle"] = max(worst["angle"], abs(math.degrees(chi2 - chi)))
            t_in = next(t for t, x, y in path if x >= -R)
            inside = [t for t, x, y in path if math.hypot(x, y) <= math.hypot(R, b)]
            runs.append((b, path, chi, t_in, inside[-1]))
        t0 = min(r[3] for r in runs); t1 = max(r[4] for r in runs)
        dt = (t1 - t0) / p["frames"]
        for b, path, chi, _, last in runs:
            h = path[1][0]
            pts = []
            for k in range(p["frames"] + 1):
                t = t0 + k * dt
                if t > last + dt: break
                i = min(len(path) - 2, int(t / h)); s = t / h - i
                pts += [round(1000 * (path[i][q] + s * (path[i + 1][q] - path[i][q]))) for q in (1, 2)]
            tracks.append({"b": b, "deflectionDegrees": round(math.degrees(chi), 1), "nearest": round(min(math.hypot(x, y) for _, x, y in path), 3), "xy": pts})
        out.append({"reducedTemperature": T, "energyOverEpsilon": E, "timePerFrame": sig(dt), "speedFarAway": sig(v0), "tracks": tracks})
    doc = {
        "model": MODEL[5], "units": "seen from one of the two; lengths in sigma, energy in epsilon, reduced mass 1",
        "energy": "relative kinetic energy far away = 2 k T, the mean for the pairs that collide; energy/epsilon = 2 T*",
        "xyUnit": "x, y pairs in sigma/1000, one pair per frame, all tracks of one temperature on one clock",
        "wellRings": {"zero": 1.0, "deepest": round(2 ** (1 / 6), 4), "tenthOfDepth": round(_bisect(lambda r: pair_energy(r) + 0.1, 1.2, 4), 4)},
        "window": R, "frames": p["frames"], "still": {"frame": p["frames"], "trail": "whole tracks"},
        "sets": out, "parameters_sha": sha("collision"),
    }
    return doc, worst


# ------------------------------------------------------------------ the replay, as a reader sees it

def replay(name, doc):
    """Decode a loop as the page does.  Returns the largest distance between the decoded end of a flight and
    the decoded start of the next (the jump a reader sees), the smallest distance between two centers at any
    recorded instant and at 400 regular ones, and the farthest a disc goes beyond a wall."""
    (q0, q1, q2), (Lx, Ly), T, N = doc["q"], doc["box"], doc["loop"], doc["N"]
    per = doc["boundary"]["x"] == "periodic"
    s = doc["seg"]
    groups = [(s[k], s[k + 1] * T / q1, s[k + 2] * Lx / q0, s[k + 3] * Ly / q0, s[k + 4] / q2, s[k + 5] / q2) for k in range(0, len(s), 6)]
    now, jump, close, out = [None] * N, 0.0, INF, 0.0
    near = lambda d: d - Lx * round(d / Lx) if per else d

    def look(t, who):
        nonlocal close, out
        pos = [(a[2] + a[4] * (t - a[1]), a[3] + a[5] * (t - a[1])) for a in now]
        for i in who:
            X, Y = pos[i]
            out = max(out, 0.5 - Y, Y - Ly + 0.5, *(() if per else (0.5 - X, X - Lx + 0.5)))
            for j in range(N):
                if j != i:
                    dx, dy = near(pos[j][0] - X), pos[j][1] - Y
                    d = dx * dx + dy * dy
                    if d < close: close = d
    regular = [T * k / 400 for k in range(401)]
    for k, a in enumerate(groups):
        while k >= N and regular and regular[0] < a[1]:
            look(regular.pop(0), range(N))
        b = now[a[0]]
        if b:
            t = a[1]
            jump = max(jump, math.hypot(near(b[2] + b[4] * (t - b[1]) - a[2]), b[3] + b[5] * (t - b[1]) - a[3]))
            now[a[0]] = a
            look(t, [a[0]])
        else:
            now[a[0]] = a
    for t in regular:
        look(t, range(N))
    return jump, math.sqrt(close), out
# ------------------------------------------------------------------ the long runs (each is one job of the pool)

def drift(g, e0):
    return dict(drift=abs(g.energy() / e0 - 1), near=g.nearest())


def long_impacts(N):
    p = LONG["impacts"]
    L = BOX[0]
    g = Gas(N, L, L, seed=p["seed"]); g.hits = []
    g.run(collisions=5000); e0 = g.energy(); g.hits.clear()
    b = blocks_of(g, p["collisions"], p["blocks"])
    t0, a = g.t - sum(q["t"] for q in b), L - 1
    for q in b: q["J"], q["hits"] = 0.0, 0
    edges, k = [t0], 0
    for q in b: edges.append(edges[-1] + q["t"])
    for t, J in g.hits:
        while k < len(b) - 1 and t > edges[k + 1]: k += 1
        b[k]["J"] += J; b[k]["hits"] += 1
    force = lambda s: s["wall"] / (4 * s["t"]) * a / N                  # four walls
    inside = lambda s: 1 + s["virial"] / (2 * s["t"] * N)
    return dict(force=jack(b, force), ratio=jack(b, lambda s: force(s) / inside(s)), impulse=jack(b, lambda s: s["J"] / s["hits"]),
                hitsPerTime=jack(b, lambda s: s["hits"] / s["t"]), level=wall_force_level(N, L), **drift(g, e0))


def long_path(phi):
    p = LONG["path"]; N = p["N"]
    L = side(N, phi)[0]
    g = Gas(N, L, L, x="periodic", y="periodic", seed=p["seed"])
    g.run(collisions=5000); e0 = g.energy(); g.flights = []
    b = blocks_of(g, p["collisions"], p["blocks"])
    value = jack(b, lambda s: s["path"] / (2 * s["ncoll"]))
    dilute = 1 / (2 * math.sqrt(2) * N / (L * L))
    h, lam = [0] * 20, value[0]
    for _, _, s in g.flights: h[min(19, int(s / lam / 0.25))] += 1
    n = len(g.flights)
    return dict(value=value, dilute=dilute, theory=dilute / g_contact(phi) * math.sqrt(N / (N - 1)), flights=n,
                histogram=[round(c / n, 5) for c in h],
                exponential=[round(math.exp(-0.25 * k) - (math.exp(-0.25 * (k + 1)) if k < 19 else 0), 5) for k in range(20)],
                longer=sum(s > lam for _, _, s in g.flights) / n, **drift(g, e0))


def kinds_of(kind):
    p = LONG[kind]
    return [(1.0, p["N"])] if kind == "speeds" else list(zip(map(float, p["mass"]), p["N"]))


def long_speeds(kind, seed):
    """Speeds of spheres from one common speed; kind "speeds" (equal masses) or "masses" (two)."""
    p, groups = LONG[kind], kinds_of(kind)
    mass = [m for m, n in groups for _ in range(n)]
    N = len(mass)
    L = (N * math.pi / 6 / p["phi"]) ** (1 / 3)
    g = Gas(N, L, L, dim=3, seed=seed, mass=mass, same_speed=True)
    e0 = g.energy()
    who, k = [], 0
    for m, n in groups: who.append(range(k, k + n)); k += n
    width = [0.25 / math.sqrt(m) for m, _ in groups]

    def look():
        out = []
        for ks, w in zip(who, width):
            h, e, s = [0] * 16, 0.0, 0.0
            for i in ks:
                v2 = g.vx[i] ** 2 + g.vy[i] ** 2 + g.vz[i] ** 2
                v = math.sqrt(v2); s += v; e += 0.5 * mass[i] * v2
                h[min(15, int(v / w))] += 1
            out.append((h, e / len(ks), s / len(ks)))
        return out
    frames = []
    for f in range(round(p["upto"] / p["step"]) + 1):
        g.run(collisions=round(f * p["step"] * N / 2) - g.ncoll)
        frames.append(look())
    blocks, each = [], p["collisions"] // p["blocks"]
    for _ in range(p["blocks"]):
        b = dict(n=0)
        for k in range(len(groups)): b[f"h{k}"], b[f"e{k}"], b[f"s{k}"] = [0] * 16, 0.0, 0.0
        for _ in range(each // (N // 4)):
            g.run(collisions=N // 4); b["n"] += 1
            for k, (h, e, s) in enumerate(look()):
                b[f"h{k}"] = [u + v for u, v in zip(b[f"h{k}"], h)]; b[f"e{k}"] += e; b[f"s{k}"] += s
        blocks.append(b)
    return dict(frames=frames, blocks=blocks, **drift(g, e0))


def speeds_of(kind, runs):
    """The histograms of one run at the start, and the long average of all of them."""
    groups, blocks = kinds_of(kind), [b for r in runs for b in r["blocks"]]
    out = dict(frames=runs[0]["frames"], step=LONG[kind]["step"], groups=[], finite=constant_energy(3 * sum(n for _, n in groups)))
    for k, (m, n) in enumerate(groups):
        curve = [maxwell_cdf(0.25 * (q + 1)) - maxwell_cdf(0.25 * q) if q < 15 else 1 - maxwell_cdf(3.75) for q in range(16)]
        bars = [jack(blocks, lambda s, q=q: s[f"h{k}"][q] / (n * s["n"])) for q in range(16)]
        worst = max(range(16), key=lambda q: abs(bars[q][0] - curve[q]))
        out["groups"].append(dict(mass=m, n=n, binWidth=sig(0.25 / math.sqrt(m)), long=[round(v, 5) for v, _ in bars], maxwell=[round(v, 5) for v in curve],
                                  worst=(abs(bars[worst][0] - curve[worst]), bars[worst][1]),
                                  meanSpeed=jack(blocks, lambda s: s[f"s{k}"] / s["n"]), energy=jack(blocks, lambda s: s[f"e{k}"] / s["n"])))
    if kind == "masses":
        out["share"] = jack(blocks, lambda s: s["e1"] / s["e0"])
    return out


def slope(ys, dy):
    n = len(ys); m = (n - 1) / 2; a = sum(ys) / n
    return sum((k - m) * (v - a) for k, v in enumerate(ys)) / sum((k - m) ** 2 for k in range(n)) / dy


def middle(s, mean=False):
    """Velocity and temperature of the central six of ten height bins; and their means."""
    u = [s["u"][k] / s["n"][k] for k in range(2, 8)]
    T = [(s["e"][k] / s["n"][k] - a * a) / 2 for k, a in zip(range(2, 8), u)]
    return u, T, sum(T) / 6


def long_plates(kind, phi, seed):
    p = LONG[kind]; N = p["N"]
    L = side(N, phi)[0]
    wall = dict(shear=p["plate"]) if kind == "momentum" else dict(hot=p["hot"], cold=p["cold"])
    g = Gas(N, L, L, x="periodic", y="plate", seed=seed, **wall)
    g.run(collisions=30_000)
    return blocks_of(g, p["collisions"], p["blocks"], every=2.0), g.nearest()


def long_identity(phi, seed):
    """Equal plates that reflect.  Along x: mean square displacement at two lags; across: the share of the
    molecules of the upper half that are there again after a lag."""
    p = LONG["identity"]; N = p["N"]
    L = side(N, phi)[0]
    g = Gas(N, L, L, x="periodic", y="wall", seed=seed)
    g.run(collisions=5000); e0 = g.energy()
    dt = 0.5 / phi                             # about 2.4 mean free times
    xs, up = [], []

    def look():
        t = g.t
        xs.append([g.x[k] + g.vx[k] * (t - g.tl[k]) + g.wrap[k] * L for k in range(N)])
        up.append([g.y[k] + g.vy[k] * (t - g.tl[k]) > L / 2 for k in range(N)])
    g.run(collisions=p["collisions"], every=dt, at=look)
    near, far, lags = 4, 12, 16
    M = len(xs) - lags; size = M // 24
    blocks = []
    for b in range(24):
        q = dict(n=0, near=0.0, far=0.0, stay=[0.0] * lags)
        for o in range(b * size, (b + 1) * size):
            a, c, d = xs[o], xs[o + near], xs[o + far]
            q["n"] += 1
            q["near"] += sum((v - u) ** 2 for u, v in zip(a, c)) / N
            q["far"] += sum((v - u) ** 2 for u, v in zip(a, d)) / N
            if o % 4 == 0:
                for k in range(lags):
                    q["stay"][k] += 4 * sum(u == v for u, v in zip(up[o], up[o + k + 1])) / N
        blocks.append(q)
    return blocks, dt, L, dict(drift(g, e0), near=g.nearest()), (far - near) * dt


def long_profile(name):
    """The loop's own gas, run on: the height profiles averaged over the time so far, from the instant at
    which the loop starts (the first 135 time units are the loop itself)."""
    g = gas_of(LOOP[name])
    g.run(collisions=LOOP[name]["settle"])
    a = g.snapshot(); t0 = g.t
    g.sample()
    times, velocity, temperature = LONG["profiles"]["times"], [], []
    for t in times:
        g.run(until=t0 + t, every=1.0, at=g.sample)
        n = g.bin_n
        u = [q / m for q, m in zip(g.bin_u, n)]
        velocity.append([round(v, 3) for v in u])
        temperature.append([round((e / m - v * v) / 2, 3) for e, m, v in zip(g.bin_e, n, u)])
    s = differ(a, g.snapshot())
    out = dict(time=times, crossingsPerTime=sig((s["up"] + s["down"]) / s["t"], 4), density=[round(m * 10 / sum(g.bin_n), 3) for m in g.bin_n])
    if LOOP[name]["carried"] == "momentum": out["velocity"] = velocity
    if LOOP[name]["carried"] == "heat": out["temperature"] = temperature
    return out


def scaling():
    """Schemes 1 and 2: the same start at another k T gives the same partners in the same order at times over sqrt(k T).
    A factor of 4 (speeds doubled) is exact in binary arithmetic, so it is asserted over the whole run; a
    factor of 2 multiplies by a rounded sqrt 2, and a gas of discs multiplies a rounding by about the free
    path at every collision, so it is asserted until that rounding has grown."""
    def run(kT, n):
        g = Gas(100, *BOX, seed=5, kT=kT); g.partners = []
        return g.run(collisions=n).partners
    a, b, c = run(1.0, 5000), run(4.0, 5000), run(2.0, 5000)
    four = sum(p[1:] == q[1:] and p[0] == 2 * q[0] for p, q in zip(a, b))
    two = 0
    for p, q in zip(a, c):
        if p[1:] != q[1:] or abs(p[0] - q[0] * math.sqrt(2)) > 1e-9 * max(1.0, p[0]): break
        two += 1
    return four, two


# ------------------------------------------------------------------ assembling

def job(a):
    t = time.time()
    f, args = a
    r = globals()[f](*args)
    return a, r, time.time() - t


def run_jobs(jobs, say=True):
    out = {}
    with Pool(2) as pool:
        for a, r, s in pool.imap_unordered(job, jobs):
            out[(a[0], *a[1])] = r
            if say: print(f"  {a[0]}{a[1]}: {s:.1f} s", flush=True)
    return out


def text(doc):
    return json.dumps(doc, separators=(",", ":"), ensure_ascii=False) + "\n"


def sim_text(doc):
    """One line per key of the second level: readable in a diff, small on disk."""
    rows = []
    for k, v in doc.items():
        if isinstance(v, dict):
            inner = ",\n  ".join(json.dumps(str(a)) + ": " + json.dumps(b, separators=(",", ":"), ensure_ascii=False) for a, b in v.items())
            rows.append(f'{json.dumps(k)}: {{\n  {inner}\n }}')
        else:
            rows.append(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}")
    return "{\n " + ",\n ".join(rows) + "\n}\n"


def quick_checks(worst):
    """The checks that --check computes again: no gas run longer than some seconds."""
    four, two = scaling()
    om = omega22(tuple(OMEGA["T"]), *OMEGA["grid"])
    fit = "the engine's fit, src/thermo/transport/NeufeldOmega.cpp"
    rows = [checked("temperatureExact", four), checked("temperatureTwo", two),
            checked("trackEnergy", worst["e"]), checked("trackMomentum", worst["l"]),
            checked("headOn", worst["head"], None, 180.0, "symmetry"), checked("trackAngles", worst["angle"])]
    return rows + [checked(f"omega{T:g}", om[T], None, neufeld(T), fit) for T in OMEGA["T"]]


def assemble(R, worst, replays):
    P = LONG
    rows = []
    box = [r for k, r in R.items() if isinstance(r, dict) and "drift" in r]
    ident = {phi: [R["long_identity", phi, s] for s in P["identity"]["seeds"]] for phi in P["identity"]["phi"]}
    runs = box + [r[3] for v in ident.values() for r in v]
    plates = {(k, phi): [R["long_plates", k, phi, s] for s in P[k]["seeds"]] for k in ("momentum", "heat") for phi in P[k]["phi"]}
    rows.append(checked("energyDrift", max(r["drift"] for r in runs)))
    rows.append(checked("nearestCenters", min([r["near"] for r in runs] + [n for v in plates.values() for _, n in v])))
    A, B = R["long_impacts", 100], R["long_impacts", 50]
    derived = "ideal gas plus the room taken by the discs: second virial term exact for this box, derived; contact value from Henderson 1975 as printed in the source of scheme 4"
    rows.append(checked("wallForce100", *A["force"], A["level"], derived))
    rows.append(checked("wallForce50", *B["force"], B["level"], derived))
    rows.append(checked("wallForceVirial", *A["ratio"], 1.0, "mechanics (virial theorem)"))
    q = A["force"][0] * 100 / (B["force"][0] * 50)
    rows.append(checked("wallForceDouble", q, q * math.hypot(A["force"][1] / A["force"][0], B["force"][1] / B["force"][0]), 2 * A["level"] / B["level"], derived))
    rows.append(checked("impulse", *A["impulse"], math.sqrt(2 * math.pi) / constant_energy(200), "sqrt(2 pi) for a Maxwell gas, with the factor of a gas of 100 discs at fixed energy"))
    S, M = (speeds_of(k, [R["long_speeds", k, s] for s in P[k]["seeds"]]) for k in ("speeds", "masses"))
    rows.append(checked("meanSpeed", *S["groups"][0]["meanSpeed"], math.sqrt(8 / math.pi) * S["finite"], "sqrt(8/pi), with the factor of a gas of 200 spheres at fixed energy"))
    rows.append(checked("speedBins", *S["groups"][0]["worst"]))
    rows.append(checked("energyShare", *M["share"], 1.0, "equipartition"))
    rows.append(checked("lightBins", *M["groups"][0]["worst"]))
    rows.append(checked("heavyBins", *M["groups"][1]["worst"]))
    F = {phi: R["long_path", phi] for phi in P["path"]["phi"]}
    say = "1/(2 sqrt2 n d g), with the factor of a finite number of discs (derived); g at contact from Henderson 1975 as printed in the source of scheme 4"
    for name, phi in zip(("pathLow", "pathMid", "pathHigh"), P["path"]["phi"]):
        rows.append(checked(name, *F[phi]["value"], F[phi]["theory"], say))
    lo, mid = P["path"]["phi"][:2]
    q = F[lo]["value"][0] / F[mid]["value"][0]
    rows.append(checked("pathDouble", q, q * math.hypot(*(F[f]["value"][1] / F[f]["value"][0] for f in (lo, mid))), F[lo]["theory"] / F[mid]["theory"], say))
    # plates
    table = {}
    out = {}
    for (kind, phi), v in plates.items():
        blocks = [b for bs, _ in v for b in bs]
        L = side(P[kind]["N"], phi)[0]; n = P[kind]["N"] / (L * L); dy = L / 10
        key, wall, k = (("Sxy", "Cxy"), "pw_", 0) if kind == "momentum" else (("Sey", "Cey"), "ew_", 1)
        flux = lambda s: -(s[key[0]] + s[key[1]]) / (L * (L - 1) * s["t"])
        plate = lambda s: (s[wall + "hi"] - s[wall + "lo"]) / (2 * L * s["t"])
        coeff = lambda s: flux(s) / slope(middle(s)[k], dy)
        unit = lambda s: coeff(s) / math.sqrt(middle(s)[2])
        cross = lambda s: (s["up"] + s["down"]) / (L * s["t"])
        def level(s):                          # 2 n v / pi with the density and temperature at mid height
            mid = (s["n"][4] + s["n"][5]) / 2 / sum(s["n"]) * 10 * n
            return 2 * mid * math.sqrt(math.pi * (middle(s)[1][2] + middle(s)[1][3]) / 4) / math.pi
        r = dict(flux=jack(blocks, flux), plate=jack(blocks, plate), agree=jack(blocks, lambda s: flux(s) / plate(s)),
                 gradient=jack(blocks, lambda s: slope(middle(s)[k], dy)), T=jack(blocks, lambda s: middle(s)[2]),
                 raw=jack(blocks, coeff), unit=jack(blocks, unit), cross=jack(blocks, cross), crossRatio=jack(blocks, lambda s: cross(s) / level(s)))
        r["seeds"] = [sig(unit(total(bs)), 4) for bs, _ in v]
        out[kind, phi] = r
        table[f"{kind}@{phi:g}"] = {a: ([sig(b[0], 5), sig(b[1], 2)] if isinstance(b, tuple) else b) for a, b in r.items()}
        table[f"{kind}@{phi:g}"]["overElementary"] = [sig(r["unit"][0] / ELEMENTARY, 4), sig(r["unit"][1] / ELEMENTARY, 2)]
    a, b, h = out["momentum", 0.05], out["momentum", 0.025], out["heat", 0.05]
    steady = "steady state: what the gas carries is what the plates give"
    for tag, r in (("", a), ("Half", b)):
        rows.append(checked("momentumFluxes" + tag, *r["agree"], 1.0, steady))
        phi = 0.025 if tag else 0.05
        rows.append(checked("viscosity" + tag, *r["unit"], enskog("viscosity", phi), ENSKOG))
        rows.append(checked("viscosityFactor" + tag, *(v / ELEMENTARY for v in r["unit"]), 4 / math.pi, "first approximation for dilute discs over the elementary picture: (1/2) sqrt(m k T/pi)/d over (1/2) n m v lambda; derived"))
        rows.append(checked("crossings" + tag, *r["crossRatio"], 1.0, "2 n v / pi, with n and T of mid height"))
    q = b["unit"][0] / a["unit"][0]
    rows.append(checked("viscosityTwoDensities", q, q * math.hypot(a["unit"][1] / a["unit"][0], b["unit"][1] / b["unit"][0]), enskog("viscosity", 0.025) / enskog("viscosity", 0.05), ENSKOG))
    rows.append(checked("heatFluxes", *h["agree"], 1.0, steady))
    rows.append(checked("conductivity", *h["unit"], enskog("conductivity", 0.05), ENSKOG))
    # identity
    D, mixing = {}, {}
    for phi, v in ident.items():
        blocks = [b for r in v for b in r[0]]
        _, dt, L, _, span = v[0]
        d = D[phi] = jack(blocks, lambda s: (s["far"] - s["near"]) / s["n"] / (2 * span))
        lags = [(k + 1) * dt for k in range(16)]
        stay = [jack(blocks, lambda s, k=k: s["stay"][k] / s["n"]) for k in range(16)]
        fick = lambda t, d: 0.5 + 4 / math.pi ** 2 * sum(math.exp(-((k * math.pi / (L - 1)) ** 2) * d * t) / k ** 2 for k in range(1, 40, 2))
        mixing[f"{phi:g}"] = dict(height=sig(L), time=[round(t, 3) for t in lags], stillAbove=[round(s[0], 4) for s in stay],
                                  diffusionEquation=[round(fick(t, d[0]), 4) for t in lags])
        n = P["identity"]["N"] / (L * L)
        table[f"identity@{phi:g}"] = dict(D=[sig(d[0], 5), sig(d[1], 2)], overElementary=[sig(d[0] * n / ELEMENTARY, 4), sig(d[1] * n / ELEMENTARY, 2)])
        if phi == 0.05:
            at = min(range(16), key=lambda k: abs(stay[k][0] - 0.68))
            up = fick(lags[at], d[0]); per = abs(fick(lags[at], d[0] + d[1]) - up)
            mix = checked("mixing", stay[at][0], math.hypot(stay[at][1], per), up, f"diffusion equation between two walls at t = {lags[at]:g}")
    rows.append(checked("diffusivity", *D[0.05], enskog("diffusivity", 0.05), ENSKOG)); rows.append(checked("diffusivityHalf", *D[0.025], enskog("diffusivity", 0.025), ENSKOG))
    q = D[0.025][0] / D[0.05][0]
    rows.append(checked("diffusivityTwoDensities", q, q * math.hypot(D[0.05][1] / D[0.05][0], D[0.025][1] / D[0.025][0]), enskog("diffusivity", 0.025) / enskog("diffusivity", 0.05), ENSKOG))
    rows.append(mix)
    rows += quick_checks(worst)
    rows = dict(rows)
    rows = {k: rows[k] for k in CHECKS}        # every declared check, in the declared order
    hist = lambda r: dict(stepInCollisionsPerMolecule=r["step"], groups=[
        {**{a: g[a] for a in ("mass", "n", "binWidth", "long", "maxwell")}, "meanSpeed": [sig(v) for v in g["meanSpeed"]], "meanKineticEnergy": [sig(v) for v in g["energy"]],
         "frames": [f[k][0] for f in r["frames"]], **({"frameKineticEnergy": [round(f[k][1], 3) for f in r["frames"]]} if len(r["groups"]) > 1 else {})}
        for k, g in enumerate(r["groups"])])
    return {
        "about": "Recorded simulations of hard discs (schemes 1, 3, 4), hard spheres (scheme 2) and two Lennard-Jones molecules (scheme 5); not the engine.  Written by bin/curate/c1088_kinetic_discs.py --record; units: diameter 1, mass 1, k T 1.",
        "parameters_sha": sha("sim"),
        "models": MODEL,
        "temperatureScaling": {"schemes": [1, 2], "rule": SCALING},
        "checks": rows,
        "speeds": {"equal": hist(S), "twoMasses": hist(M)},
        "flights": {f"{phi:g}": dict(mean=[sig(v) for v in F[phi]["value"]], dilute=sig(F[phi]["dilute"]), flights=F[phi]["flights"], binInMeans=0.25,
                                     histogram=F[phi]["histogram"], exponential=F[phi]["exponential"], longerThanMean=round(F[phi]["longer"], 4)) for phi in F},
        "impacts": {str(N): dict(force=[sig(v / (BOX[0] - 1) * N) for v in R["long_impacts", N]["force"]], hitsPerTime=[sig(v) for v in R["long_impacts", N]["hitsPerTime"]]) for N in P["impacts"]["N"]},
        "plates": table,
        "mixing": mixing,
        "profiles": {k: R["long_profile", k] for k in LOOP if LOOP[k]["kind"] == "slab"},
        "replay": {k: dict(jump=round(v[0], 4), nearestCenters=round(v[1], 4), beyondWall=round(v[2], 4)) for k, v in replays.items()},
    }


def judge_all(doc):
    """Every declared check present, on the declared band, inside it."""
    bad = [f"check {k} is not stored" for k in CHECKS if k not in doc["checks"]]
    for k, c in doc["checks"].items():
        if k not in CHECKS: bad.append(f"check {k} is stored and not declared"); continue
        lo, hi = CHECKS[k][3:]
        if c["band"] != [lo, hi if hi < INF else None]: bad.append(f"check {k}: the stored band is not the declared one")
        x, inside = judge(k, c)
        if not inside: bad.append(f"check {k}: {x:.6g} is outside [{lo}, {hi}] (value {c['value']}, se {c.get('se')}, theory {c.get('theory')})")
    return bad


def replay_faults(name, r):
    """What a reader would see: a jump, an overlap or a disc in the wall."""
    jump, near, out = r
    bad = []
    if jump > 0.06: bad.append(f"{name}: a disc jumps by {jump:.3f} diameters at the end of a flight")
    if near < 1 - 2 * jump: bad.append(f"{name}: two discs overlap by {1 - near:.3f} diameters, more than the rounding explains")
    if out > 0.03: bad.append(f"{name}: a disc goes {out:.3f} diameters into a wall")
    return bad


def loops():
    """All loops as text, with the worst numbers of the tracks."""
    R = run_jobs([("encode", (k,)) for k in LOOP] + [("collision_file", ())], say=False)
    doc, worst = R["collision_file",]
    return {**{k: R["encode", k] for k in LOOP}, "collision": doc}, worst


def write_loops(docs):
    LOOPS.mkdir(parents=True, exist_ok=True)
    bad = []
    for k, d in docs.items():
        t = text(d); (LOOPS / f"{k}.json").write_text(t, encoding="utf-8")
        n = len(t.encode())
        print(f"  {k}.json {n} bytes")
        if n >= MAX_LOOP: bad.append(f"{k}.json has {n} bytes")
    return bad


def fail(bad):
    for b in bad: print("  FAIL", b)
    return 1 if bad else 0


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    m = ap.add_mutually_exclusive_group(required=True)
    for a in ("--record", "--loops", "--check"): m.add_argument(a, action="store_true")
    o = ap.parse_args()
    t0 = time.time()
    docs, worst = loops()
    if o.check:
        bad = []
        for k, d in docs.items():
            f = LOOPS / f"{k}.json"
            if not f.exists(): bad.append(f"{f} is missing"); continue
            old = f.read_text(encoding="utf-8")
            if json.loads(old).get("parameters_sha") != sha(k): bad.append(f"{k}.json was recorded with other parameters: run --record")
            elif old != text(d): bad.append(f"{k}.json is not what this recorder writes: run --record")
        if not SIM.exists(): return fail(bad + [f"{SIM} is missing"])
        doc = json.loads(SIM.read_text(encoding="utf-8"))
        if doc["parameters_sha"] != sha("sim"): bad.append("kineticTheorySim.json was recorded with other parameters: run --record")
        bad += judge_all(doc)
        for k, c in quick_checks(worst):
            _, inside = judge(k, c)
            if not inside: bad.append(f"check {k} computed again: {c['value']} is outside its band")
        for k, r in doc["replay"].items(): bad += replay_faults(k, (r["jump"], r["nearestCenters"], r["beyondWall"]))
        extra = {p.stem for p in LOOPS.glob("*.json")} - set(docs)
        if extra: bad.append(f"files nobody writes: {sorted(extra)}")
        print(f"c1088_kinetic_discs --check: {len(docs)} loops, {len(doc['checks'])} checks, {time.time() - t0:.1f} s: {'STALE OR BROKEN' if bad else 'OK'}")
        return fail(bad)
    bad = write_loops(docs)
    replays = {k: r for (_, k), r in run_jobs([("replay_of", (k,)) for k in LOOP], say=False).items()}
    replays = {k: replays[k] for k in LOOP}
    for k, r in replays.items():
        print(f"  replay {k}: jump {r[0]:.4f} d, nearest centers {r[1]:.4f} d, beyond a wall {r[2]:.4f} d")
        bad += replay_faults(k, r)
    if o.loops or bad:
        return fail(bad)
    P = LONG
    jobs = [("long_impacts", (N,)) for N in P["impacts"]["N"]] + [("long_path", (f,)) for f in P["path"]["phi"]]
    jobs += [("long_speeds", (k, s)) for k in ("speeds", "masses") for s in P[k]["seeds"]]
    jobs += [("long_plates", (k, f, s)) for k in ("momentum", "heat") for f in P[k]["phi"] for s in P[k]["seeds"]]
    jobs += [("long_identity", (f, s)) for f in P["identity"]["phi"] for s in P["identity"]["seeds"]]
    jobs += [("long_profile", (k,)) for k in LOOP if LOOP[k]["kind"] == "slab"]
    doc = assemble(run_jobs(jobs), worst, replays)
    t = sim_text(doc); SIM.write_text(t, encoding="utf-8")
    n = len(t.encode()); everything = n + sum((LOOPS / f"{k}.json").stat().st_size for k in docs)
    print(f"  kineticTheorySim.json {n} bytes; all files {everything} bytes")
    if n >= MAX_SIM: bad.append(f"kineticTheorySim.json has {n} bytes")
    if everything >= MAX_ALL: bad.append(f"the files have {everything} bytes")
    for k, c in doc["checks"].items():
        print(f"  {k:26s} {c['value']} +/- {c.get('se', '-')}  theory {c.get('theory', '-')}  {c['inBand']} in {c['band']}")
    print(f"c1088_kinetic_discs --record: {time.time() - t0:.0f} s")
    return fail(bad + judge_all(doc))


def replay_of(name):
    return replay(name, json.loads((LOOPS / f"{name}.json").read_text(encoding="utf-8")))


if __name__ == "__main__":
    sys.exit(main())
