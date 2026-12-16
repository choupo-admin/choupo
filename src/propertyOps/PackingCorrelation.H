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
    This file is part of Choupo.  GPL-3.0-or-later; see AUTHORS and NOTICE.

    SPDX-License-Identifier: GPL-3.0-or-later
-------------------------------------------------------------------------------
Class
    Choupo::PackingCorrelation

Description
    A choupoProps op that evaluates the packed-bed correlations of a packing
    (a `record` of the assets home or inline geometry, with the same law
    words as a unit's `packing {}` block: model, effectiveArea,
    filmCoefficients, hydraulics) at a LIST OF POINTS (L, u_G or F, T, P),
    with the liquid and gas properties of the case's package through the same
    doors the packed units use (liquidProperty::evaluate, the gas viscosity,
    density and diffusivity of the package).  Per point it publishes
    a_e, k_L, k_G, k_L a, k_G a, H_G, H_L, H_OG, holdup, pressure drop and
    flood fraction; where a point carries MEASURED values (inline, or read by
    column from a data file) it publishes the deviation per point and the AAD
    per quantity.  Given lambda (or m, G, L) it publishes the transfer-unit
    quantities H_OG = H_G + lambda H_L, HETP = H_OG ln(lambda)/(lambda - 1)
    (the limit H_OG at lambda -> 1) and the liquid-film share lambda H_L/H_OG,
    and, with `lambdaSweep`, a table over lambda.  Theory Guide
    sec:packing-correlation-op; Props Guide op:packingCorrelation.
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>

namespace Choupo {

class PackingCorrelation : public PropertyOperation
{
public:
    const std::string& type() const override { return type_; }

    int run(const DictPtr& dict,
            const ThermoPackage& thermo,
            int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }

private:
    inline static const std::string type_ = "packingCorrelation";
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
