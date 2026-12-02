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
Application
    _mixingOverrideProbe  (a curation probe, not a shipped binary)

Description
    THE SCOPED TRIAL VALUES OF THE HMW MIXING TERMS (C570 S1).

    PitzerHMW::ScopedMixingOverride is the seam through which a fit prices its
    residual with the engine itself.  Three things must hold or the fit is
    wrong without saying so, and each is measured here on Na 2, K 1, Cl 3
    mol/kg at 298.15 K (like charges: E_theta vanishes, F is untouched):

      (a) THE TRIAL IS READ, AND BY THE ENGINE'S OWN LONGHAND.  With theta and
          psi moved by (dTheta, dPsi) the ion activity coefficients move by
              d ln gamma_K  = 2 m_Na dTheta + m_Na m_Cl dPsi
              d ln gamma_Na = 2 m_K  dTheta + m_K  m_Cl dPsi
              d ln gamma_Cl =                 m_K  m_Na dPsi
          exactly (the closed form the regression's linearity rests on).  The
          trial is set with the like-sign ions in the OTHER order than the
          record's file name, so the order independence is in the test.
      (b) NOTHING SURVIVES THE SCOPE.  The gammas after the scope are the
          gammas before it, bit for bit; the readers' memos never held a trial.
      (c) ONE SCOPE AT A TIME: a second construction on the thread throws.

    Output: one JSON object between <<<JSON and JSON>>>.
\*---------------------------------------------------------------------------*/

#include "thermo/Database.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/PitzerHMW.H"

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <stdexcept>
#include <string>
#include <vector>

using namespace Choupo;
using namespace Choupo::electrolyte;

namespace
{

IonState state()
{
    IonState st;
    st.name     = {"Na", "K", "Cl"};
    st.charge   = {1.0, 1.0, -1.0};
    st.molality = {2.0, 1.0, 3.0};
    st.I = 3.0;
    st.T = 298.15;
    return st;
}

std::vector<double> lnGammas(const PitzerHMW& model, const IonState& st)
{
    const ActivityResult r = model.evaluate(st, st.T);
    std::vector<double> out;
    for (std::size_t i = 0; i < st.name.size(); ++i)
        out.push_back(std::log(r.gammaNamed(st.name[i], st.charge[i])));
    return out;
}

std::string num(double v)
{
    char b[40];
    std::snprintf(b, sizeof b, "%.17g", v);
    return b;
}

}   // namespace

int main()
{
    try
    {
        // The catalogue root (the records are resolved against it).
        const char* home = std::getenv("CHOUPO_HOME");
        const Database db(std::string(home ? home : ".") + "/data");

        const PitzerHMW model;
        const IonState  st = state();
        const double mNa = st.molality[0], mK = st.molality[1], mCl = st.molality[2];

        const std::vector<double> before = lnGammas(model, st);

        // The record values, recovered through the seam itself: a trial of 0
        // for both removes exactly the record's contribution.
        std::vector<double> zeroed;
        {
            PitzerHMW::ScopedMixingOverride scope;
            scope.setTheta("Na", "K", 0.0);
            scope.setPsi("Na", "K", "Cl", 0.0);
            zeroed = lnGammas(model, st);
        }
        const double psiRec   = (before[2] - zeroed[2]) / (mK * mNa);
        const double thetaRec = ((before[1] - zeroed[1]) - mNa * mCl * psiRec) / (2.0 * mNa);

        const double thetaTrial = 0.031, psiTrial = -0.0074;
        std::vector<double> inside;
        bool activeInside = false, nestedThrew = false;
        {
            PitzerHMW::ScopedMixingOverride scope;
            scope.setTheta("Na", "K", thetaTrial);       // the record is K-Na
            scope.setPsi("Na", "K", "Cl", psiTrial);     // the record is K-Na-Cl
            activeInside = PitzerHMW::ScopedMixingOverride::active();
            inside = lnGammas(model, st);
            try { PitzerHMW::ScopedMixingOverride second; }
            catch (const std::runtime_error&) { nestedThrew = true; }
        }
        const bool activeAfter = PitzerHMW::ScopedMixingOverride::active();
        const std::vector<double> after = lnGammas(model, st);

        const double dTh = thetaTrial - thetaRec, dPs = psiTrial - psiRec;
        const double expect[3] = { 2.0 * mK  * dTh + mK  * mCl * dPs,     // Na
                                   2.0 * mNa * dTh + mNa * mCl * dPs,     // K
                                   mK * mNa * dPs };                      // Cl
        double worstClosed = 0.0, smallestMove = 1e300;
        bool restored = true;
        for (int i = 0; i < 3; ++i)
        {
            const double moved = inside[i] - before[i];
            worstClosed  = std::max(worstClosed, std::fabs(moved - expect[i]));
            smallestMove = std::min(smallestMove, std::fabs(moved));
            if (after[i] != before[i]) restored = false;      // bit for bit
        }

        std::cout << "<<<JSON\n{"
                  << "\"thetaRecord\": " << num(thetaRec)
                  << ", \"psiRecord\": " << num(psiRec)
                  << ", \"thetaTrial\": " << num(thetaTrial)
                  << ", \"psiTrial\": " << num(psiTrial)
                  << ", \"smallestMove\": " << num(smallestMove)
                  << ", \"closedFormError\": " << num(worstClosed)
                  << ", \"restored\": " << (restored ? "true" : "false")
                  << ", \"activeInside\": " << (activeInside ? "true" : "false")
                  << ", \"activeAfter\": " << (activeAfter ? "true" : "false")
                  << ", \"nestedThrew\": " << (nestedThrew ? "true" : "false")
                  << "}\nJSON>>>\n";
        return 0;
    }
    catch (const std::exception& e)
    {
        std::cerr << "_mixingOverrideProbe: " << e.what() << "\n";
        return 1;
    }
}
