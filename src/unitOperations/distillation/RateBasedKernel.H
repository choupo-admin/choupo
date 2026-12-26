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
-------------------------------------------------------------------------------
Namespace
    Choupo::rateBased

    THE KERNEL OF THE RATE-BASED PACKED BED (C677 D0): the rows, the seed and
    the solve of the segments of RateBasedSegment.H, apart from the case that
    declares them.  The kernel knows no component, no packing law and no
    package: what it needs of them arrives as callbacks (`Physics`), and what
    enters the bed at its two ends arrives as two records (`TopEnd`,
    `VapourIn`).  The unit (RateBasedSegment.cpp) gives the package's surfaces
    and the packing model's films; the harness test/ratebased_kernel.cpp gives
    a constant relative volatility and constant heights of a transfer unit,
    whose bed is known in closed form.

    SECTIONS AND ENDS (C677 D1).  A feed divides the bed into SECTIONS, each
    with its own even number of segments and its own dz, and enters at the
    FACE between two of them: its liquid part joins the liquid entering the
    section below, its vapour part the vapour entering the section above,
    both at the feed's OWN enthalpy.  A feed put in the segment that contains
    it would move by up to dz/2 with the segment count and the scheme would
    be of first order.

    With a `ReboilerEnd` the bed closes on a partial reboiler solved with it:
    one more block, n + 3 unknowns (x_R, T_R, the boil-up v_R, the bottoms b)
    padded with identity rows to the segments' 5n + 5, and the rows

        l x_i (leaving the bed) - v_R y_R,i - b x_R,i = 0      (n)
        sum x_R = 1,   sum K_i x_R,i = 1                       (2)
        the case's bottom specification                        (1)

    with y_R,i = K_i x_R,i.  The condenser needs no unknown: the liquid
    entering the top is a function of the vapour leaving it (`TopEnd`).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"
#include "RateBasedSegment.H"
#include "solver/NewtonND.H"

#include <cstddef>
#include <functional>
#include <limits>
#include <string>
#include <vector>

namespace Choupo {
namespace rateBased {

//  What the packing model gives for one segment, evaluated on a converged
//  profile and then held fixed through the next Newton.  The kernel reads
//  the first five; the rest is what the unit reports, carried with them so
//  that a published number belongs to the coefficients the rows were solved on.
struct SegmentCoefficients
{
    scalar betaV = 0.0, betaL = 0.0;   // c k a_e A dz / V_ref        [-]
    scalar gamV  = 0.0, gamL  = 0.0;   // h a_e A dz / V_ref          [J/(mol K)]
    scalar dP    = 0.0;                // Pa/m
    scalar m     = 0.0;                // slope of the equilibrium line at xbar
    scalar HG = 0.0, HL = 0.0, HOG = 0.0;  // m, at this segment's own loads
    scalar F  = 0.0, uL = 0.0, aeOverAp = 0.0, holdup = 0.0, flood = 0.0;
    //  The liquid film's properties AS THE PACKAGE GAVE THEM and the state it
    //  was asked at (C398 ruling 7: published, so a property operation at the
    //  same state can be held equal to them).
    scalar DL = 0.0, muL = 0.0, TL = 0.0, P = 0.0, xlk = 0.0;
};

//  The state of a segment's two inlets and its mid-state (the box scheme:
//  the mean of inlet and outlet).
struct Mid
{
    sVector yin, xin, ym, xm;
    scalar TVin = 0.0, TLin = 0.0, vin = 0.0, lin = 0.0;
    scalar TVm = 0.0, TLm = 0.0, vm = 0.0, lm = 0.0;
    scalar PVin = 0.0, PLin = 0.0;           // the faces the inlets are priced at
    //  A segment beside a feed's face: its inlet is a MIXTURE, and carries the
    //  enthalpies of what was mixed [J/mol of the rate's unit], not a price at
    //  a mixed temperature (which is derived from them).
    bool   mixedV = false, mixedL = false;
    scalar HVin = 0.0, HLin = 0.0;
};

//  The liquid entering the top of the bed and the vapour entering its bottom,
//  the rates divided by the reference boil-up.
struct LiquidIn { sVector x; scalar l = 0.0, T = 0.0, P = 0.0; };
struct VapourIn { sVector y; scalar v = 0.0, T = 0.0, P = 0.0; };

//  What a feed adds at the face below a section: its liquid and its vapour
//  part, rates divided by the reference boil-up, each with its composition,
//  temperature and molar enthalpy at the FEED'S OWN state [J/mol].
struct FaceFeed
{
    scalar  l = 0.0, v = 0.0;
    sVector x, y;
    scalar  T = 0.0;
    scalar  hl = 0.0, hv = 0.0;      // read in the rate mode only
};

struct Section { int segments = 0; scalar height = 0.0; };

//  The partial reboiler solved with the bed.  `specification` is the bottom's
//  one row, zero when met: yR, TR, the boil-up v and the bottoms b (both
//  divided by the reference boil-up), and the bottom pressure.
struct ReboilerEnd
{
    bool active = false;
    std::function<scalar(const sVector& yR, scalar TR, scalar v, scalar b, scalar P)> specification;
};

//  Constant-overflow rates the seed of a bed with feeds is marched on, per
//  section (top first), and the two products; divided by the reference boil-up.
struct SeedTraffic { std::vector<scalar> v, l; scalar d = 0.0, b = 0.0; };

//  The liquid entering the top as a function of the vapour leaving it (its
//  composition, rate and temperature): the condenser lives inside block 0.
using TopEnd = std::function<LiquidIn(const sVector& yTop, scalar vTop, scalar TVtop)>;

//  Everything the rows ask of the fluid and of the packing.
struct Physics
{
    std::size_t n  = 2;          // components (this kernel's films are a binary's)
    std::size_t lk = 0;          // the light key, whose film rows are written
    bool   limitMode = false;    // `limit transferUnits;` (RateBasedSegment.H, THE LIMIT)
    scalar lamRef = 1.0;         // J/mol, the scale of the energy rows

    std::function<sVector(scalar T, scalar P, const sVector& x, const sVector& y)> K;
    //- y* and its slope at a liquid of light-key fraction xlk; returns the
    //  bubble point, `Tguess` its first guess.
    std::function<scalar(scalar xlk, scalar P, scalar Tguess, scalar& ystar, scalar& slope)> equilibrium;
    std::function<scalar(const sVector& x, scalar P, scalar Tguess)> bubble;
    //- J/mol of the amounts in z; read in the rate mode only.
    std::function<scalar(const sVector& z, scalar T, scalar P)> hV, hL;
    //- Partial molar enthalpies at the interface, J/mol; rate mode only.
    std::function<sVector(scalar T, scalar P)> partialV;
    std::function<sVector(scalar T, scalar P, const sVector& xI)> partialL;
    //- The films of a segment of height dz at a mid-state.
    std::function<SegmentCoefficients(const sVector& ym, const sVector& xm, scalar TVm, scalar TLm,
                                      scalar vm, scalar lm, scalar Pm, scalar dz)> coefficients;
};

struct SolveReport
{
    int    passes = 0;             // outer passes of this solve
    int    newtonIts = 0;          // Newton iterations of this solve
    int    auditedAt = 0;          // segments of the shape audited here (0: not here)
    int    verifiedEarlierAt = 0;  // segments of a shape an earlier solve of this run audited
    scalar offBand = std::numeric_limits<scalar>::quiet_NaN();
};

//- A bed of segments between a top end and a reboiler (its vapour given, or
//  solved with the bed).
class SegmentedBed
{
public:
    SegmentedBed(const Physics& physics, std::string who);

    //- Cut the bed: M segments over a height [m], every face at Ptop.
    void grid(int M, scalar height, scalar Ptop);
    //- The same with sections, top first, and what enters at the face below
    //  each of them but the last (feeds.size() == sections.size() - 1).
    void grid(const std::vector<Section>& sections, scalar Ptop, std::vector<FaceFeed> feeds);

    //- The two ends.  `bottomAt(P)` is asked again at the bed's bottom
    //  pressure each time that pressure moves.
    TopEnd top;
    std::function<VapourIn(scalar Pbottom)> bottomAt;
    //- With `reboiler.active` the bottom is solved, `bottomAt` is not asked
    //  and the bed starts from `traffic`.
    ReboilerEnd reboiler;
    SeedTraffic traffic;

    //- Seed, then the outer fixed point (films and pressures re-evaluated on
    //  the converged segments) around the block-tridiagonal Newton.  Throws
    //  with `who` when either does not converge.
    SolveReport solve();

    Mid     mid(const sVector& X, int k) const;
    sVector residual(const sVector& X) const;

    int M() const { return M_; }
    scalar dz(int k = 0) const { return dzOf_[k]; }
    int sectionOf(int k) const { return sectionOf_[k]; }
    int firstOf(int section) const { return first_[section]; }     // first_[nSections] = M
    std::size_t nBlocks() const { return static_cast<std::size_t>(M_) + (reboiler.active ? 1u : 0u); }
    std::size_t nUnknowns() const { return nBlocks() * lay_.block(); }
    const SegmentLayout& layout() const { return lay_; }
    const sVector& X() const { return X_; }
    const std::vector<SegmentCoefficients>& coefficients() const { return coef_; }
    const std::vector<scalar>& faceP() const { return Pface_; }
    const VapourIn& bottom() const { return bottom_; }
    //- The solved reboiler's liquid, boil-up and bottoms (reboiler.active).
    struct ReboilerState { sVector x, y; scalar T = 0.0, v = 0.0, b = 0.0; };
    ReboilerState reboilerState(const sVector& X) const;

private:
    sVector composition(scalar zlk) const;
    void    seedTotalReflux();
    void    seedSections();
    void    reboilerRows(const sVector& X, sVector& R) const;
    void    evaluateAll(const sVector& X, std::vector<SegmentCoefficients>& cs,
                        std::vector<scalar>& Pf) const;

    const Physics& ph_;
    std::string    who_;
    SegmentLayout  lay_;
    int    M_  = 0;
    scalar Ptop_ = 0.0;
    std::vector<scalar>   dzOf_;              // per segment
    std::vector<int>      sectionOf_, first_; // per segment; per section, and M at the end
    std::vector<FaceFeed> feeds_;             // at the face below section s
    std::vector<scalar> Pface_;               // M + 1 faces, top to bottom
    std::vector<SegmentCoefficients> coef_;   // the ones the rows are written on
    VapourIn bottom_;
    sVector  X_;
};

//- The Newton's tolerance on the scaled rows; a caller sizing a closure's
//  tolerance reads it here.
constexpr scalar newtonTolerance = 1.0e-11;

} // namespace rateBased
} // namespace Choupo
