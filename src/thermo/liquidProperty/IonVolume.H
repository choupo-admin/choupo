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
-------------------------------------------------------------------------------
Class
    Choupo::liquidProperty::IonVolume

Description
    THE VOLUME OF A DISSOLVED AQUEOUS SPECIES AS A LEAF (C661 slice V).  A
    component that is an ion (or a neutral aqueous species) of the catalogue's
    `species/<name>.dat` and carries a `volumetric { V0 }` block contributes
    its STANDARD-STATE partial molar volume V0 (Millero 1971, conventional
    scale V0(H+) = 0) as its molar volume:

        v_i = V0_i                    (independent of T inside the record's
                                       Trange, and of P)

    `idealMixing` then gives, for water plus solutes,

        rho = (m_water + sum_i n_i M_i) / (V_water(T,P) + sum_i n_i V0_i)

    which is the dilute-reference law of the stream-level rung
    `standardStateVolumes` (AqueousVolumetric.cpp) on the unit-level door.
    No concentration term: the records carry no Masson slope, so none is
    planted; the omission is the rung's stated approximation (Theory Guide
    section on aqueous density of ions).

    It is the LAST resort for a component: a pure-fluid selection, a
    reference equation, a record `Vliq` (or Tc, Pc) and the declared
    `massWithoutVolume` all come before it, so no case that was priced before
    is priced differently.  A species with no V0 is refused BY NAME; it never
    contributes a neutral volume.
\*---------------------------------------------------------------------------*/

#pragma once

#include "DensityLeaf.H"

namespace Choupo {
namespace liquidProperty {

class IonVolume : public DensityLeaf
{
public:
    explicit IonVolume(const Binding& b) : DensityLeaf(b) {}

    //  True when the component has a species record with V0 and a declared
    //  convention; otherwise false and `why` names what is missing.
    static bool available(const std::string& name, std::string& why);

    //  C661 slice C1: a dissociating strong electrolyte with no species record
    //  of its own (NaOH -> Na + OH), priced as the electroneutral sum of its
    //  bridge species' V0.  The resolver offers it only to a component the
    //  reactive package prices on its ion-derived leg.
    static bool availableByBridge(const Component& c, std::string& why);

    std::string id() const override { return "ionVolume"; }
    scalar      molarVolume(scalar T_K, scalar P_Pa) const override;
    std::string routeKey() const override { return "ionVolume"; }
    int         routeRank() const override { return 20; }
    std::string routeWords(const std::vector<std::string>& statedAt) const override;
    std::string datum() const override { return "25 C"; }
    std::string origin() const override { return "literature"; }
    bool        pressureApplied() const override { return false; }
};

} // namespace liquidProperty
} // namespace Choupo
