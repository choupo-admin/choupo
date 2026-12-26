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

#include "SolubilityParameter.H"
#include "core/PropertySourceLog.H"
#include "core/Advisory.H"
#include "core/Constants.H"
#include "thermo/ThermoPackage.H"

#include "thermo/RecordResolver.H"
#include <atomic>
#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <fstream>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {

namespace {

//  A substance's derived Hildebrand parameter, plus everything a reader needs
//  to see WHERE it came from.  Kept together deliberately: a delta printed
//  without its latent heat and molar volume is a number nobody can check.
struct Derived
{
    std::string name;
    scalar      dHvap = 0;      // J/mol at T
    scalar      Vm    = 0;      // m3/mol
    scalar      delta = 0;      // Pa^0.5
    scalar      ref   = 0;      // the record's declared value, 0 if none
    bool        hasRef = false;
    //  The Hansen triple, when the record declares one.  Pa^0.5.
    bool        hasHansen = false;
    scalar      dD = 0, dP = 0, dH = 0;
};

std::string fmt(scalar v, int prec = 4)
{
    std::ostringstream os;
    os << std::fixed << std::setprecision(prec) << v;
    return os.str();
}

} // namespace


int SolubilityParameter::run(const DictPtr& dict,
                             const ThermoPackage& thermo,
                             int verbosity)
{
    diag_.clear();

    //  THE TEMPERATURE IS PART OF THE ANSWER, not a detail.  Cohesive energy
    //  density falls as a liquid approaches its critical point -- delta goes
    //  to ZERO at Tc, because there is no longer a liquid to pull apart.  A
    //  table of deltas with no temperature beside it is a table of numbers
    //  from unrelated states, so the default is stated and announced rather
    //  than assumed: 25 C, which is what every published compilation uses.
    const scalar T = dict->lookupScalarOrDefault("T", 298.15);
    const bool   Tdefaulted = !dict->found("T");

    if (verbosity >= 2)
    {
        std::cout << "\n  [solubilityParameter]  delta = sqrt( (dHvap(T) - R T)"
                     " / V_m )   at T = " << fmt(T, 2) << " K"
                  << (Tdefaulted ? "   (DEFAULTED -- 25 C, the reference"
                                   " temperature of the published"
                                   " compilations)" : "") << "\n"
                     "                         Hildebrand (1950); the latent"
                     " heat is Component::Hvap_latent, the Watson correlation\n"
                     "                         the enthalpy legs already use"
                     " -- not a second copy of it.\n\n";
    }

    std::vector<Derived> out;
    std::vector<std::string> refused;

    for (const auto& c : thermo.components())
    {
        //  EACH REFUSAL NAMES ITS OWN DATUM.  A component missing one of the
        //  three cannot be given a delta from the other two plus a guess: the
        //  result would be indistinguishable, in the output, from one that
        //  rests on three real numbers.
        if (c.Tc() <= 0)
        {
            refused.push_back(c.name() + ": no critical temperature (Tc) --"
                              " the Watson correlation needs it");
            continue;
        }
        if (c.Hvap_Tb() <= 0)
        {
            refused.push_back(c.name() + ": no latent heat at the normal"
                              " boiling point (HvapTb) -- there is no cohesive"
                              " energy to take the square root of");
            continue;
        }
        //  A stored liquid volume is what the route reads (anchored on Rackett or
        //  held flat); a record with none would be priced by bare Rackett, an
        //  ESTIMATE this bench refuses to put under a cohesive energy (C421: the
        //  question is asked of the package's route, not of the stored datum).
        const auto vRoute = thermo.liquidVolumeRouteOf(
            static_cast<std::size_t>(&c - thermo.components().data()));
        if (vRoute != ThermoPackage::LiquidVolumeRoute::anchoredRackett
            && vRoute != ThermoPackage::LiquidVolumeRoute::flatVliq
            && vRoute != ThermoPackage::LiquidVolumeRoute::recordLaw)
        {
            refused.push_back(c.name() + ": no liquid molar volume (Vliq) --"
                              " a cohesive energy DENSITY needs a volume");
            continue;
        }
        if (T >= c.Tc())
        {
            refused.push_back(c.name() + ": T = " + fmt(T, 2) + " K is at or"
                              " above its critical temperature ("
                              + fmt(c.Tc(), 2) + " K) -- there is no liquid"
                              " there, and delta is not defined");
            continue;
        }

        Derived d;
        d.name  = c.name();
        d.dHvap = c.Hvap_latent(T);              // J/mol, Watson
        //  The volume at T, asked of the one home of the liquid volume
        //  (C421: no stored-datum read here).  At the record's own datum
        //  temperature it returns the stored Vliq; at another T it is the
        //  package's temperature dependence, and a record that states its
        //  datum at another temperature (`VliqT`, C378: a gas whose Vliq is
        //  the volume at its normal boiling point) is carried to T the same
        //  way (reading a boiling-point volume as a 25 C one put Cl2's delta
        //  about 6 % high at 25 C).
        d.Vm    = thermo.liquidMolarVolumeOf(
                      static_cast<std::size_t>(&c - thermo.components().data()), T);   // m3/mol
        { static std::atomic<unsigned> seen{0}; PropertySourceLog::instance().parameterOnce(seen, "Hildebrand solubility parameter", "the molar volume in delta = sqrt((dHvap - RT)/V)"); }

        //  R T is the vaporisation work against the surroundings: what is
        //  left after subtracting it is the ENERGY OF VAPORISATION, which is
        //  the cohesive energy.  Dropping the term is the commonest way to
        //  get a delta that is a few per cent high and looks fine.
        const scalar eCoh = d.dHvap - constant::R * T;
        if (eCoh <= 0)
        {
            refused.push_back(c.name() + ": the cohesive energy dHvap - R T is"
                              " not positive at " + fmt(T, 2) + " K --"
                              " the record's latent heat cannot be right there");
            continue;
        }
        d.delta = std::sqrt(eCoh / d.Vm);        // sqrt(J/m3) = Pa^0.5

        //  The record's own declared value, when it has one.  NOT used in the
        //  derivation -- only compared against it.
        if (c.hasSolubilityParameter())
        {
            d.ref    = c.solubilityParameter();
            d.hasRef = true;
        }
        if (c.hasHansen())
        {
            d.hasHansen = true;
            d.dD = c.hansenD();  d.dP = c.hansenP();  d.dH = c.hansenH();
        }
        out.push_back(d);
    }

    if (out.empty())
    {
        std::cout << "  [solubilityParameter] REFUSED: no component in this"
                     " case carries the three data a Hildebrand parameter is"
                     " derived from.\n";
        for (const auto& r : refused) std::cout << "      - " << r << "\n";
        throw std::runtime_error(
            "solubilityParameter: not one component could be priced."
            "  Each needs Tc, HvapTb and Vliq; the list above says which is"
            " missing where.");
    }

    // ---- the per-substance table ------------------------------------------
    std::cout << "  substance            dHvap(T)      V_m       delta"
                 "      published    dev\n"
                 "                         J/mol    cm3/mol     MPa^0.5"
                 "     MPa^0.5\n"
                 "  ----------------------------------------------------"
                 "----------------------\n";
    scalar worstDev = 0;
    std::size_t nChecked = 0;
    for (const auto& d : out)
    {
        //  MPa^0.5 is the unit every compilation prints, and 1 MPa^0.5 =
        //  1000 Pa^0.5.  Choupo works in SI; the REPORT converts, and the
        //  header says so, because a delta quoted in the wrong one is off by
        //  a factor of 31.6 and still looks like a solubility parameter.
        std::cout << "  " << std::left << std::setw(20) << d.name << std::right
                  << std::setw(10) << fmt(d.dHvap, 0)
                  << std::setw(10) << fmt(d.Vm * 1.0e6, 2)
                  << std::setw(12) << fmt(d.delta / 1.0e3, 4);
        if (d.hasRef)
        {
            const scalar dev = std::fabs(d.delta - d.ref) / d.ref;
            worstDev = std::max(worstDev, dev);
            ++nChecked;
            std::cout << std::setw(12) << fmt(d.ref / 1.0e3, 4)
                      << std::setw(9) << fmt(dev * 100.0, 2) + " %";
            diag_["dev_" + d.name] = dev;
        }
        else
        {
            std::cout << std::setw(12) << "--" << std::setw(9) << "--";
        }
        std::cout << "\n";
        diag_["delta_" + d.name] = d.delta;
    }

    if (nChecked)
    {
        std::cout << "\n  " << nChecked << " of " << out.size()
                  << " carry an independently published delta; worst"
                     " deviation " << fmt(worstDev * 100.0, 2) << " %."
                     "  That column is a CHECK ON THE DERIVATION, not an"
                     " input to it.\n";
        diag_["dev_worst"] = worstDev;
        diag_["n_checked"] = static_cast<scalar>(nChecked);
    }
    else
    {
        std::cout << "\n  No component here declares a published delta, so"
                     " nothing checks this derivation.  The arithmetic is"
                     " visible above; its agreement with a compilation is"
                     " not established for these substances.\n";
    }
    diag_["n_derived"] = static_cast<scalar>(out.size());

    //  OPTIONAL CSV.  The console table is the glass-box surface; this is the
    //  machine-readable one, and the GUI's Explore panel is its consumer.
    //  MPa^0.5 in the file as well as on screen, because that is the unit
    //  every compilation prints and a reader comparing the two must not have
    //  to convert.  `published` and `dev` are EMPTY where no anchor exists --
    //  an empty cell says "nothing checks this", which a 0 would not.
    if (dict->found("output"))
    {
        const std::string file = dict->subDict("output")->lookupWord("file");
        records::refuseStandardsWrite("solubilityParameter", "file", file);
        std::ofstream csv(file);
        if (!csv.is_open())
            throw std::runtime_error("solubilityParameter: cannot open output"
                                     " file '" + file + "'");
        csv << "substance,delta_MPa05,dHvap_J_per_mol,Vm_cm3_per_mol,"
               "published_MPa05,dev_pct\n";
        for (const auto& d : out)
        {
            csv << d.name << ',' << d.delta / 1.0e3 << ',' << d.dHvap << ','
                << d.Vm * 1.0e6 << ',';
            if (d.hasRef)
                csv << d.ref / 1.0e3 << ','
                    << std::fabs(d.delta - d.ref) / d.ref * 100.0;
            else
                csv << ',';
            csv << '\n';
        }
    }

    // ---- the pairwise table, which is what the question actually is -------
    if (out.size() >= 2)
    {
        std::cout << "\n  PAIRWISE |delta_i - delta_j|, MPa^0.5 -- the smaller,"
                     " the more likely to mix\n\n      ";
        for (const auto& d : out)
            std::cout << std::setw(11) << d.name.substr(0, 10);
        std::cout << "\n";
        for (const auto& a : out)
        {
            std::cout << "  " << std::left << std::setw(12)
                      << a.name.substr(0, 11) << std::right;
            for (const auto& b : out)
                std::cout << std::setw(11)
                          << fmt(std::fabs(a.delta - b.delta) / 1.0e3, 2);
            std::cout << "\n";
        }
        //  The widest and narrowest gaps, so the table has a headline that is
        //  recomputed rather than eyeballed.
        scalar lo = 1e30, hi = 0;
        std::string loPair, hiPair;
        for (std::size_t i = 0; i < out.size(); ++i)
            for (std::size_t j = i + 1; j < out.size(); ++j)
            {
                const scalar g = std::fabs(out[i].delta - out[j].delta) / 1.0e3;
                if (g < lo) { lo = g; loPair = out[i].name + "/" + out[j].name; }
                if (g > hi) { hi = g; hiPair = out[i].name + "/" + out[j].name; }
            }
        std::cout << "\n  closest  " << loPair << "  " << fmt(lo, 2)
                  << " MPa^0.5      widest  " << hiPair << "  " << fmt(hi, 2)
                  << " MPa^0.5\n";
        diag_["gap_min"] = lo;
        diag_["gap_max"] = hi;
    }

    // ---- what one number cannot say ---------------------------------------
    //  PRINTED ALWAYS, not only when it goes wrong.  A single-parameter theory
    //  that is right most of the time is exactly the kind that gets trusted
    //  where it is wrong, and the failure is silent: two liquids with equal
    //  delta that do not mix produce a confident, wrong recommendation.
    //
    //  WORDED PRECISELY (2026-10-21, DEV.md 4c C128).  This line used to say
    //  Hildebrand "carries no hydrogen bonding", which is false: the energy
    //  of vaporisation it is the root of INCLUDES the hydrogen bonds broken on
    //  boiling.  What one number cannot do is SEPARATE that part from
    //  dispersion and polarity -- the Explorer lens says the same since C128
    //  slice 1, and the two must not disagree.
    std::cout << "\n  HILDEBRAND IS ONE NUMBER.  The cohesive energy it"
                 " measures INCLUDES hydrogen bonding;\n"
                 "  what one number cannot do is separate it from dispersion"
                 " and polarity, so it cannot\n"
                 "  tell a polar solvent from a hydrogen-bonding one of the"
                 " same cohesive energy density,\n"
                 "  and a close pair here is a CANDIDATE and never a"
                 " verdict.\n";

    // ---- THE HANSEN SPLIT, and the Teas coordinates it is plotted in ------
    //
    //  delta^2 = dD^2 + dP^2 + dH^2, and a Teas diagram plots the FRACTIONS
    //      fd = dD/(dD+dP+dH),  fp = dP/(...),  fh = dH/(...)
    //  which sum to 1 and are therefore a point in a ternary (Teas, J. Paint
    //  Technol. 40 (1968) 19).  That is the picture that separates ethanol
    //  from benzene: they sit far apart on the Hildebrand ladder for the
    //  RIGHT reason, and water sits far from both for a reason the ladder
    //  cannot show at all.
    //
    //  THE SUM RULE IS A REDUNDANT COLUMN, and it is the point of putting
    //  this here rather than in a separate op.  This op DERIVES delta from
    //  the latent heat and the molar volume -- an entirely different route
    //  from wherever the triple came from -- so |delta| computed from the
    //  triple can be compared with it.  A triple mistyped, entered in the
    //  wrong unit, or transcribed off by a row cannot survive that.  It is
    //  the Zc discipline that caught three false findings in the Poling
    //  parse, available free on every triple this catalogue will ever hold.
    std::size_t withHansen = 0;
    for (const auto& d : out) if (d.hasHansen) ++withHansen;

    if (withHansen == 0)
    {
        //  THE HONEST ABSENCE, and it names what is missing rather than
        //  saying the capability does not exist.  The machinery is here; the
        //  DATA is not, and those are different sentences.
        std::cout << "\n  THE THREE-PARAMETER HANSEN SPLIT IS WHAT A CLOSE"
                     " PAIR NEEDS, and no component\n"
                     "  in this run declares one.  The engine reads it from a"
                     " `hansen { dD; dP; dH; Tref; }`\n"
                     "  block on the component record, in Pa^0.5, plots"
                     " the Teas fractions from it, and\n"
                     "  measures a solvent's or a blend's distance from a"
                     " target with it (`hansenMixture`);\n"
                     "  what is absent is the DATA, not the capability."
                     "  Hansen parameters are a\n"
                     "  separate dataset, curated per substance (C428), and"
                     " none is invented here.\n";
        diag_["n_hansen"] = 0;
    }
    else
    {
        std::cout << "\n  HANSEN SPLIT and TEAS COORDINATES (fractions, %),"
                     " with the sum rule audited\n"
                     "  against the delta DERIVED above -- an independent"
                     " route, so a mistyped or\n"
                     "  mis-united triple cannot agree with it:\n\n"
                  << "      " << std::left << std::setw(14) << "substance"
                  << std::right << std::setw(9) << "dD" << std::setw(9) << "dP"
                  << std::setw(9) << "dH" << std::setw(10) << "|d|_trio"
                  << std::setw(10) << "delta" << std::setw(9) << "dev%"
                  << std::setw(8) << "fd" << std::setw(8) << "fp"
                  << std::setw(8) << "fh" << "\n";
        scalar worst = 0;
        std::string worstName;
        for (const auto& d : out)
        {
            if (!d.hasHansen) continue;
            const scalar mag = std::sqrt(d.dD*d.dD + d.dP*d.dP + d.dH*d.dH);
            const scalar sum = d.dD + d.dP + d.dH;
            const scalar dev = d.delta > 0
                             ? std::fabs(mag - d.delta) / d.delta * 100.0 : 0.0;
            if (dev > worst) { worst = dev; worstName = d.name; }
            std::cout << "      " << std::left << std::setw(14)
                      << d.name.substr(0, 13) << std::right
                      << std::setw(9) << fmt(d.dD / 1.0e3, 2)
                      << std::setw(9) << fmt(d.dP / 1.0e3, 2)
                      << std::setw(9) << fmt(d.dH / 1.0e3, 2)
                      << std::setw(10) << fmt(mag / 1.0e3, 2)
                      << std::setw(10) << fmt(d.delta / 1.0e3, 2)
                      << std::setw(9) << fmt(dev, 1)
                      << std::setw(8) << fmt(100.0 * d.dD / sum, 1)
                      << std::setw(8) << fmt(100.0 * d.dP / sum, 1)
                      << std::setw(8) << fmt(100.0 * d.dH / sum, 1) << "\n";
        }
        std::cout << "\n      fd/fp/fh are the TEAS coordinates (Teas, J."
                     " Paint Technol. 40 (1968) 19):\n"
                     "      they sum to 100 and place each solvent as a point"
                     " in a ternary whose\n"
                     "      corners are pure dispersion, pure polar and pure"
                     " hydrogen bonding.\n"
                     "      Worst sum-rule deviation: " << fmt(worst, 1)
                  << " % (" << worstName << ").\n";
        //  SAID EVERY TIME, not only when it is large.  A Teas diagram
        //  normalises the triple away, so two solvents of very different
        //  cohesive strength can land on the SAME point -- the fractions
        //  carry direction and discard magnitude.  A reader who forgets that
        //  reads the picture as a miscibility map, which it is not.
        std::cout << "      THE TEAS FRACTIONS DISCARD MAGNITUDE: two solvents"
                     " with the same balance\n"
                     "      of forces and very different total cohesive energy"
                     " plot at the SAME point.\n"
                     "      The triangle shows the CHARACTER of the"
                     " interaction, never its strength;\n"
                     "      read it beside the |d|_trio column, never instead"
                     " of it.\n";
        diag_["n_hansen"] = static_cast<scalar>(withHansen);
        diag_["hansen_sumrule_worst_pct"] = worst;
        if (withHansen < out.size())
            std::cout << "\n      " << (out.size() - withHansen)
                      << " substance(s) in this run declare NO `hansen {}`"
                         " block and are absent from\n      the table above --"
                         " an absence, not a zero.\n";
    }

    if (!refused.empty())
    {
        std::cout << "\n  NOT PRICED (" << refused.size() << "), each naming"
                     " its own missing datum:\n";
        for (const auto& r : refused) std::cout << "      - " << r << "\n";
    }

    (void)verbosity;
    return 0;
}

} // namespace Choupo
