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
Class
    Choupo::FusionLaw

Description
    The `fusion` anchor of a solid phase (named-phases design sec. 3.1, slice
    S2): the crystal's Gibbs energy is the LIQUID's minus dG_fus(T), and the
    model `murphyKoop2005` writes dG_fus from two vapour-pressure laws the
    RECORD carries (never the code):

        dG_fus = G_liq - G_ice = -R T ln(p_ice/p_liq)
        dS_fus = R ln r + R T d ln r/dT          (r = p_ice/p_liq)
        dH_fus = R T^2 d ln r/dT                 (Gibbs-Helmholtz)
        dCp_fus = d dH_fus/dT

    ln p_ice = a0 + a1/T + a2 ln T + a3 T                       (eq. 7)
    ln p_liq = b0 + b1/T + b2 ln T + b3 T
               + tanh(b4 (T - b5)) (b6 + b7/T + b8 ln T + b9 T)  (eq. 10)

    Murphy & Koop (2005) Q. J. R. Meteorol. Soc. 131, 1539, p. 1542-1543.
    Derivatives are analytic.  Theory Guide sec:ice-enthalpy.
\*---------------------------------------------------------------------------*/
#pragma once

#include "core/Types.H"
#include "core/Constants.H"
#include <cmath>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo
{

class FusionLaw
{
public:
    FusionLaw(const std::string& owner, const std::vector<scalar>& ice,
              const std::vector<scalar>& liq, const std::vector<scalar>& Trange,
              scalar Vs)
        : ice_(ice), liq_(liq), Vs_(Vs)
    {
        if (ice.size() != 4 || liq.size() != 10 || Trange.size() != 2
            || !(Trange[0] < Trange[1]))
            throw std::runtime_error(owner + ": `fusion { model murphyKoop2005; }` needs"
                " `ice` (4 coefficients, eq. 7), `liquid` (10 coefficients, eq. 10) and"
                " `Trange (Tlow Thigh)`");
        Tmin_ = Trange[0];
        Tmax_ = Trange[1];
    }

    bool   inWindow(scalar T) const { return T > Tmin_ && T < Tmax_; }
    scalar Tmin() const { return Tmin_; }
    scalar Tmax() const { return Tmax_; }
    //  Molar volume of the crystal [m3/mol], 0 when the record gives none.
    scalar molarVolume() const { return Vs_; }

    scalar dGfus(scalar T)  const { return -constant::R * T * lnRatio(T); }
    scalar dSfus(scalar T)  const { return constant::R * (lnRatio(T) + T * dlnRatio(T)); }
    scalar dHfus(scalar T)  const { return constant::R * T * T * dlnRatio(T); }
    scalar dCpfus(scalar T) const
    { return constant::R * T * (2.0 * dlnRatio(T) + T * d2lnRatio(T)); }

private:
    scalar lnPice(scalar T) const
    { return ice_[0] + ice_[1] / T + ice_[2] * std::log(T) + ice_[3] * T; }
    scalar dlnPice(scalar T) const
    { return -ice_[1] / (T * T) + ice_[2] / T + ice_[3]; }
    scalar d2lnPice(scalar T) const
    { return 2.0 * ice_[1] / (T * T * T) - ice_[2] / (T * T); }

    scalar F  (scalar T) const { return liq_[6] + liq_[7] / T + liq_[8] * std::log(T) + liq_[9] * T; }
    scalar dF (scalar T) const { return -liq_[7] / (T * T) + liq_[8] / T + liq_[9]; }
    scalar d2F(scalar T) const { return 2.0 * liq_[7] / (T * T * T) - liq_[8] / (T * T); }

    scalar lnPliq(scalar T) const
    {
        return liq_[0] + liq_[1] / T + liq_[2] * std::log(T) + liq_[3] * T
             + std::tanh(liq_[4] * (T - liq_[5])) * F(T);
    }
    scalar dlnPliq(scalar T) const
    {
        const scalar th = std::tanh(liq_[4] * (T - liq_[5]));
        const scalar s2 = 1.0 - th * th;
        return -liq_[1] / (T * T) + liq_[2] / T + liq_[3]
             + liq_[4] * s2 * F(T) + th * dF(T);
    }
    scalar d2lnPliq(scalar T) const
    {
        const scalar c  = liq_[4];
        const scalar th = std::tanh(c * (T - liq_[5]));
        const scalar s2 = 1.0 - th * th;
        return 2.0 * liq_[1] / (T * T * T) - liq_[2] / (T * T)
             - 2.0 * c * c * s2 * th * F(T) + 2.0 * c * s2 * dF(T) + th * d2F(T);
    }
    scalar lnRatio  (scalar T) const { return lnPice(T)   - lnPliq(T);   }
    scalar dlnRatio (scalar T) const { return dlnPice(T)  - dlnPliq(T);  }
    scalar d2lnRatio(scalar T) const { return d2lnPice(T) - d2lnPliq(T); }

    std::vector<scalar> ice_, liq_;
    scalar Tmin_ = 0.0, Tmax_ = 0.0, Vs_ = 0.0;
};

} // namespace Choupo
