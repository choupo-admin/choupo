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

//  C566 S3: moved VERBATIM out of DistillationColumn.cpp; the shared declarations are in ColumnInternal.H.

#include "unitOperations/distillation/ColumnInternal.H"
#include <sstream>
#include <iomanip>

namespace Choupo
{
namespace columnInternal
{

//  THE CONDENSER DUTY HAS ONE HOME FOR EVERY METHOD (C123), because the
//  column's two solver paths each wrote it out for themselves and it is the
//  condenser TYPE that decides what it is.  [kW; negative = heat removed]
//
//    total    the condenser takes the vapour leaving stage 1, V_top of y_1 at
//             T_1, and returns all of it as a liquid of the same composition
//             at T_cond:
//                 Q = -V_top [ h_V(y_1, T_1) - h_L(y_1, T_cond) ]
//             (one composition on both sides, so the enthalpy datum cancels).
//    partial  stage 1 IS the condenser, and its duty closes ITS OWN envelope:
//             the vapour V_in of y_2 rising from stage 2 in, the reflux L_1
//             of x_1 and the vapour distillate D of y_1 out, both at T_1:
//                 Q = -[ V_in h_V(y_2, T_2) - L_1 h_L(x_1, T_1) - D h_V(y_1, T_1) ]
//             (the component flows balance across it, so the datum cancels).
//
//  Q_reboiler is then the plug that closes the column, as it always was.
//
//  AND THE PLUG IS NOT EVIDENCE (DEV.md 4c C174).  Because Q_reboiler is
//  dH - Q_condenser, the column's first law over its boundary is zero for ANY
//  condenser duty: the closure sees only the SUM of the two duties, which is
//  how a condenser priced on the wrong surface on every column of the corpus
//  went past a green `check_energy_closure` (C169).  So the column publishes
//  the plug as a CLOSURE VARIABLE (result/ClosureVariable.H) and, beside it,
//  the reboiler's OWN envelope -- the vapour V_N it boils up and the bottoms
//  B leaving, against the liquid L_{N-1} falling into it and any feed on its
//  stage -- on the same surface:
//
//      Q_own = V_N h_V(y_N, T_N) + B h_L(x_N, T_N) [+ draws]
//            - L_{N-1} h_L(x_{N-1}, T_{N-1}) - H(feeds on N)
//
//  Q_plug - Q_own is the sum of every OTHER envelope's energy residual (the
//  stages and the condenser; the condenser's is zero by its own definition).
//  Under the FULL MESH every stage row is an energy balance solved to 1e-9,
//  so the two must agree, and the record says `verified` only then.  Under
//  CMO no stage carries an energy balance -- that is the approximation the
//  model declares -- so the gap is the energy CMO does not conserve inside
//  the column, all of it landing in the reboiler.  It is published, and it
//  is never a verification.
ClosureVariable reboilerClosure(scalar Q_plug, std::optional<scalar> Q_own,
                                bool fullMesh, scalar termsMagnitude,
                                const std::string& whyNoRoute)
{
    ClosureVariable c;
    c.balance  = "energy";
    c.variable = "Q_reboiler_kW";
    c.rule     = "Q_reboiler = dH(streams) - Q_condenser: the column's whole"
                 " first law, closed by the reboiler";
    c.blindTo  = "the split between the condenser and the reboiler duties --"
                 " the closure over the column holds for ANY Q_condenser";
    if (!Q_own)
    {
        c.note = "no second route: " + whyNoRoute;
        return c;
    }
    c.check      = "the reboiler's own envelope on the solver's stage traffic:"
                   " V_N h_V + B h_L - L_(N-1) h_L - H(feeds on N)";
    c.hasCheck   = true;
    c.checkValue = *Q_own;
    c.gap        = Q_plug - *Q_own;
    //  The full MESH solves each energy row to 1e-9 of the feed times the
    //  stages' mean latent heat, and the result JSON carries 12 figures of
    //  formation enthalpies of order 1e5 kJ/kmol: 1e-5 kW plus 1e-9 of the
    //  envelope's own terms (the sum of their magnitudes) sits above both and
    //  four orders below the 3.9 kW the C169 audit found on one stage.
    c.tolerance  = 1.0e-5 + 1.0e-9 * termsMagnitude;
    if (!fullMesh)
    {
        std::ostringstream m;
        m << std::scientific << std::setprecision(6)
          << "CMO solves no stage energy balance (the approximation it"
             " declares), so the reboiler's own envelope on the CMO traffic"
             " is not a route that can agree: it reads " << *Q_own
          << " kW against the plug's " << Q_plug << " kW, and the gap is the"
             " energy the CMO approximation does not conserve inside the"
             " column, all of it carried by the reboiler.  The condenser duty"
             " is held by check_column_thermo_consistency arm (a)";
        c.note = m.str();
        return c;
    }
    c.mustAgree = true;
    c.verified = std::abs(c.gap) <= c.tolerance;
    if (!c.verified)
    {
        std::ostringstream m;
        m << std::scientific << std::setprecision(6)
          << "the full MESH's reboiler envelope reads " << *Q_own
          << " kW against the plug's " << Q_plug << " kW (gap " << c.gap
          << " kW > " << c.tolerance << "): some envelope inside the column"
             " does not close on the surface its streams are priced on";
        c.note = m.str();
    }
    return c;
}

//  Which surface this column computes on, decided ONCE per solve from the
//  compositions that enter it (every species the column can hold enters in
//  a feed), and announced when it is the fallback.  Every column path calls
//  this one function, so the downgrade cannot be worded -- or decided --
//  two ways.
ColumnEnthalpy columnEnthalpySurface(const ThermoPackage& thermo, scalar P,
                                     const std::vector<std::pair<scalar, sVector>>& feeds)
{
    ColumnEnthalpy h;
    h.thermo = &thermo;
    h.P      = P;
    try
    {
        for (const auto& f : feeds)
        {
            (void)thermo.H_stream_formation(f.first, P, 0.0, f.second);
            (void)thermo.H_stream_formation(f.first, P, 1.0, f.second);
        }
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
        h.formation = false;
        //  LOUD DOWNGRADE (AS3).  This catch used to be EMPTY, and on a
        //  REACTIVE column that is not a lost decimal: the elements datum is
        //  what carries the heat of reaction, so dropping to the sensible
        //  datum DELETES it from the reboiler duty.  The column converged,
        //  printed a duty, and exited 0.
        //
        //  Flowsheet.cpp answers the identical question correctly, and the
        //  wording here is deliberately ITS wording -- same channel, same
        //  once-per-cause suppression -- because the two are ONE decision
        //  ("what does a missing formation datum mean?") and a reader must
        //  not have to learn two vocabularies for it.  They still perform
        //  DIFFERENT fallbacks (blend there, sensible here), so this is an
        //  announcement made consistent, NOT a shared home; the shared home
        //  is the open half of AS9 and is recorded rather than pretended.
        if (AdvisoryLog::instance().add("thermo", "warning",
                                        "enthalpy-gap", e.what()))
            std::cerr << "[thermo] enthalpy GAP (formation datum): "
                      << e.what()
                      << "\n          -> the column's energy items fall back"
                         " to the SENSIBLE datum -- its duties and, under a"
                         " full MESH, its stage energy balances (Hliquid /"
                         " Hvapour: a degraded datum, not the one its streams"
                         " are priced on; it drifts from the canonical"
                         " surface and never enters a closed balance).\n"
                         "          -> IF THIS COLUMN REACTS, the heat of"
                         " reaction is NOT in the reboiler duty reported"
                         " below; fix the species data to close it.\n";
    }
    return h;
}

//  THE REFLUX ENTHALPY, ONE HOME (C566 S15).  Per mole of reflux, priced on the
//  surface `h`.  The decanter's two returns: the whole phase (fraction aW, at
//  T_whole) and the split phase (1 - aW, at T_split); the residual calls it with
//  each liquid's own return temperature, `condenserDuty` with the condenser
//  temperature.  The single-liquid form is the decanter's one reflux at ITS
//  temperature.  The total condenser WITHOUT a decanter keeps its own
//  expression in the residual (the reflux heater: an inner bubble point of the
//  vapour, `Q_refluxHeater_kW`), named there.
scalar refluxEnthalpy(const ColumnEnthalpy& h, const sVector& xWhole, const sVector& xSplit,
                      scalar aW, scalar T_whole, scalar T_split)
{
    return aW * h.hL(xWhole, T_whole) + (1.0 - aW) * h.hL(xSplit, T_split);
}

scalar refluxEnthalpy(const ColumnEnthalpy& h, const sVector& x, scalar T)
{
    return h.hL(x, T);
}

scalar condenserDuty(const ColumnEnthalpy& h, CondenserType condenser,
                     const CondenserTop& t)
{
    if (condenser == CondenserType::partial)
        return -( t.Vin * h.hV(t.y2, t.T2)
                - t.L1  * h.hL(t.x1, t.T1)
                - t.D   * h.hV(t.yD, t.T1));
    if (t.decanter && t.decParts)     //  the two liquids of the reflux priced each as itself
        return -( t.Vtop * h.hV(t.yD, t.T1)
                - t.Lr * refluxEnthalpy(h, t.xW, t.xS, t.aW, t.Tcond, t.Tcond)
                - t.D  * h.hL(t.xDist, t.Tcond));
    if (t.decanter)       //  the liquids leave at the decanter T: reflux and distillate
        return -( t.Vtop * h.hV(t.yD, t.T1)
                - t.Lr * refluxEnthalpy(h, t.xR, t.Tcond)
                - t.D  * h.hL(t.xDist, t.Tcond));
    if (t.distillateCarried)
        return -( t.Vtop * h.hV(t.yD, t.T1)
                - (t.Vtop - t.D) * h.hL(t.yD, t.Tcond)
                - t.Hdist);
    return -t.Vtop * (h.hV(t.yD, t.T1) - h.hL(t.yD, t.Tcond));
}

//  THE DISTILLATE IS PRICED ON THE STATE IT CARRIES (DEV.md 4c C201 item 3).
//  A distillate whose bubble point was SOLVED is a declared liquid
//  (`makeDistillate` pins it), and its quality blend at vf = 0 is that
//  liquid's own enthalpy -- unchanged.  One whose bubble point was NOT solved
//  (it did not converge, or the package resolves reactive equilibrium) is
//  published UNPINNED at the top tray's temperature, which with a total
//  condenser is its DEW point; an unpinned (T, P, z) MEANS its own
//  equilibrium (R-E2), and the energy report prices it so.  The column used
//  to price that same stream as a LIQUID at that temperature -- in its
//  product enthalpy and in the condensate its condenser duty removes -- so
//  the unit's balance and the report's parted by the distillate's latent
//  heat (aceticAcid02_plant's lightsColumn: a distillate carrying 7 % CO
//  that no liquid at 1.5 bar can hold, 6.43 kW unattributed).  Here it goes
//  through the ONE home the report's rule lives in, `flashState::priceState`;
//  the sensible fallback surface keeps the blend, as every term does there.
scalar distillateEnthalpy(const ProcessStream& d, const ColumnEnthalpy& hs,
                          const ThermoPackage& thermo)
{
    if (d.phasePinned || !hs.formation)
        return d.F * hs.hQuality(d.vf, d.z, d.T);
    return flashState::priceState(d.T, d.P, d.z, d.F, false, d.vf, thermo,
                                  "distillationColumn distillate", nullptr);
}

} // namespace columnInternal
} // namespace Choupo
