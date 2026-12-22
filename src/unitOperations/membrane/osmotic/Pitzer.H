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
    Choupo::Pitzer

Description
    Pitzer ion-interaction osmotic coefficient for a 1:1 electrolyte:

        phi = 1 - A_phi sqrt(I)/(1 + b sqrt(I)) + m B^phi + m^2 C^phi,
        B^phi = beta0 + beta1 exp(-alpha sqrt(I)),
        I ~ m ~ c  (1:1 salt, dilute-molality approximation),

    and the osmotic pressure  pi = phi(I) * nu R T c.

    beta0, beta1 and Cphi belong to the SALT and are REQUIRED: a unit
    operation holds no chemistry, so a case that omits one is refused by
    name (it used to receive NaCl's numbers in silence).  A_phi (the
    Debye-Hueckel slope of water at 25 C), b and alpha (Pitzer's constants
    for 1:1 salts) may be omitted; the value used is then ANNOUNCED through
    the advisory log ("default").
\*---------------------------------------------------------------------------*/

#pragma once

#include "OsmoticModel.H"
#include "core/Advisory.H"

#include <cmath>
#include <sstream>
#include <stdexcept>

namespace Choupo {

class Pitzer : public OsmoticModel
{
public:
    const std::string& type() const override { return type_; }

    void readParameters(const DictPtr& d) override
    {
        const std::string who = locus_.empty() ? std::string("unit") : locus_;
        for (const char* k : { "beta0", "beta1", "Cphi" })
            if (!d->found(k))
                throw std::runtime_error(who + ": `osmotic { model Pitzer; }`"
                    " declares no `" + k + "`.  beta0, beta1 and Cphi are the"
                    " SALT's Pitzer coefficients and are REQUIRED -- the unit"
                    " holds no chemistry and will not assume one.  Declare all"
                    " three in the `osmotic {}` block with their source (for"
                    " NaCl at 25 C, Pitzer & Mayorga 1973: beta0 0.0765;"
                    " beta1 0.2664; Cphi 0.00127;).");
        beta0_ = d->lookupScalar("beta0");
        beta1_ = d->lookupScalar("beta1");
        Cphi_  = d->lookupScalar("Cphi");

        A_phi_ = readOrAnnounce(d, "A_phi", 0.391, who,
            "the Debye-Hueckel osmotic slope of water at 25 C");
        b_     = readOrAnnounce(d, "b",     1.2,   who,
            "Pitzer's constant b for all salts");
        alpha_ = readOrAnnounce(d, "alpha", 2.0,   who,
            "Pitzer's alpha for 1:1 salts");
    }

    scalar osmoticPressure(const OsmoticContext& c) const override
    {
        const scalar m = c.c;            // kmol/m^3 ~ mol/kg (dilute aqueous)
        if (m <= 0.0) return 0.0;
        const scalar sI    = std::sqrt(m);        // I = m for a 1:1 salt
        const scalar Bphi  = beta0_ + beta1_ * std::exp(-alpha_ * sI);
        const scalar phi   = 1.0
            - A_phi_ * sI / (1.0 + b_ * sI)
            + m * Bphi
            + m * m * Cphi_;
        return phi * c.nu * R_Pa_kmol * c.T * c.c;
    }

private:
    static scalar readOrAnnounce(const DictPtr& d, const char* key,
                                 scalar def, const std::string& who,
                                 const char* what)
    {
        if (d->found(key)) return d->lookupScalar(key);
        std::ostringstream m;
        m << "osmotic Pitzer: no `" << key << "` declared -- used " << def
          << " (" << what << ")";
        AdvisoryLog::instance().add("default", "info", who, m.str());
        return def;
    }

    inline static const std::string type_ = "Pitzer";
    scalar A_phi_ = 0.0, b_ = 0.0, alpha_ = 0.0;
    scalar beta0_ = 0.0, beta1_ = 0.0, Cphi_ = 0.0;
};

} // namespace Choupo
