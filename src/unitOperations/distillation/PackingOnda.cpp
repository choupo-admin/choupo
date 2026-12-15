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
    Choupo::PackingOnda -- see PackingOnda.H for every equation and its source.
\*---------------------------------------------------------------------------*/

#include "PackingOnda.H"

#include <cmath>
#include <sstream>
#include <stdexcept>

namespace Choupo
{

namespace
{
    constexpr scalar g_acc = 9.80665;

    void requirePositive(scalar v, const char* what)
    {
        if (!(v > 0.0) || !std::isfinite(v))
        {
            std::ostringstream o;
            o << "PackingOnda: " << what << " = " << v << " must be positive and finite";
            throw std::runtime_error(o.str());
        }
    }
}

scalar PackingOnda::kGconstantFor(scalar dp)
{
    return dp < 0.015 ? 2.00 : 5.23;
}

PackingOnda::Result PackingOnda::evaluate(const Geometry& g, const PackingRBF::State& s)
{
    requirePositive(g.ap, "the specific area a_t");
    requirePositive(g.dp, "the nominal size d_p");
    requirePositive(g.sigmaC, "the critical surface tension sigma_c");
    requirePositive(s.UGs, "the superficial gas velocity");
    requirePositive(s.ULs, "the superficial liquid velocity");
    requirePositive(s.rhoG, "the gas density");
    requirePositive(s.rhoL, "the liquid density");
    requirePositive(s.muG, "the gas viscosity");
    requirePositive(s.muL, "the liquid viscosity");
    requirePositive(s.sigma, "the surface tension");
    requirePositive(s.DG, "the gas diffusivity");
    requirePositive(s.DL, "the liquid diffusivity");

    Result r;
    const scalar at = g.ap;
    const scalar L = s.ULs * s.rhoL, G = s.UGs * s.rhoG;       // kg/m2 s

    //  (1)
    const scalar x = 1.45 * std::pow(g.sigmaC / s.sigma, 0.75)
        * std::pow(L / (at * s.muL), 0.1)
        * std::pow(L * L * at / (s.rhoL * s.rhoL * g_acc), -0.05)
        * std::pow(L * L / (s.rhoL * s.sigma * at), 0.2);
    r.aw = at * (1.0 - std::exp(-x));
    requirePositive(r.aw, "the wetted area a_w");

    //  (2)
    r.ReL = L / (r.aw * s.muL);
    r.kL = 0.0051 * std::pow(r.ReL, 2.0 / 3.0)
        * std::pow(s.muL / (s.rhoL * s.DL), -0.5) * std::pow(at * g.dp, 0.4)
        * std::cbrt(s.muL * g_acc / s.rhoL);

    //  (3)
    r.kGconstant = kGconstantFor(g.dp);
    r.kG = r.kGconstant * at * s.DG * std::pow(G / (at * s.muG), 0.7)
        * std::cbrt(s.muG / (s.rhoG * s.DG)) * std::pow(at * g.dp, -2.0);
    return r;
}

} // namespace Choupo
