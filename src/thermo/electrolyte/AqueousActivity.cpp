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

#include "AqueousActivity.H"

#include "thermo/electrolyte/SolventProperties.H"
#include "thermo/electrolyte/PitzerHMW.H"
//  (bromley and meissner: retired 2026-12-23, see retiredActivityModelRefusal)
#include "thermo/electrolyte/ENRTLActivity.H"
#include "thermo/electrolyte/EdwardsCatalogue.H"
#include "thermo/electrolyte/ExtendedUNIQUAC.H"

#include <cctype>
#include <cmath>
#include <iomanip>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

// ---- the declared validity domain: its three renderings ---------------------
// ONE formatter for the band, so the banner, the advisory and the property
// ops' restatements can never quote two different numbers for one model.
std::string ActivityDomain::band() const
{
    if (!stated()) return "no stated ionic-strength bound";
    std::ostringstream os;
    os << "~" << I_max << " mol/kg " << bandLabel;
    return os.str();
}

std::string ActivityDomain::bannerPhrase() const
{
    if (!stated()) return "no ionic-strength bound stated";
    std::ostringstream os;
    os << "trustworthy to I ~ " << I_max << " mol/kg";
    if (!criterion.empty()) os << " (" << criterion << ")";
    os << ", " << beyondPhrase;
    return os.str();
}

std::string ActivityDomain::sentence(double I) const
{
    std::ostringstream os;
    os << subject << " activity at I = " << std::fixed << std::setprecision(2)
       << I << " mol/kg -- beyond its " << std::defaultfloat << band() << "; "
       << consequence;
    return os.str();
}

// ---- the Davies builtin -----------------------------------------------------
// A VERBATIM move of SpeciationSolver::daviesA / daviesGamma behind the
// interface.  The math is byte-identical to the inline version it replaces:
//   A(T)        = 0.51 * SolventProperties::debyeHuckelFactor(T)  (0.51 at 25 C)
//   log10 g_i   = -A z_i^2 ( sqrt(I)/(1+sqrt(I)) - 0.3 I )
//   neutral     => g = 1 (z == 0 or I <= 0; no Setchenow b*I term in v1)
// Its band (I ~ 0.5 mol/kg, and what "trustworthy" means there -- a measured
// error limit, not a guarantee) is DECLARED in validityDomain() below, and the
// solver announces a state beyond it.
namespace {

class DaviesActivity : public AqueousActivity
{
public:
    //  Davies' own band.  The +0.3 I term is an empirical stretch of the
    //  Debye-Huckel law, fitted by Davies to the mean activity coefficients
    //  of dilute electrolytes and quoted as reliable to I ~ 0.5 mol/kg
    //  (Davies, Ion Association, Butterworths 1962; theoryGuide
    //  \cite{Davies1962}).  The band edge is MEASURED in the tree by
    //  tutorials/props/electrolyte/davies01_band_edge: the gamma_pm error
    //  against PitzerHMW crosses ~2-8 % over m = 0.25-0.5 and grows without
    //  bound beyond it.
    //
    //  WHAT "TRUSTWORTHY" MEANS HERE, MEASURED AGAINST MEASUREMENTS
    //  (2026-11-13, finding EL-09 of the 2026-11-12 electrolyte review).
    //  Stated error limit: 10 % in gamma_pm.  Davies' gamma_pm (A = 0.51,
    //  stoichiometric ionic strength, no ion pairs) against every evaluated
    //  298.15 K table in data/curation/electrolytes/*/constant/experiments
    //  reaches 10 % at (linear interpolation in I between table rows):
    //    1-1 salts (41): median I = 0.52; quartiles 0.28 / 1.19; range 0.14
    //                    (KH2PO4) to beyond 6 (LiBr); KCl 0.40, NaCl 0.60
    //    2-1 salts (18): median I = 0.56; quartiles 0.37 / 0.70; range below
    //                    0.30 (CdNO2, ZnI2: complexing) to 0.88 (MgI2)
    //    1-2 salts (8, sulfates and hydrogen phosphates): already 15-47 %
    //                    off at the first tabulated point, I = 0.30
    //  So the band's NUMBER does not depend on the charge type of the
    //  cation: the median 1-1 and 2-1 salts cross 10 % at the same I, and
    //  the spread WITHIN a type (a factor of 40 for 1-1) dwarfs the
    //  difference between types.  What depends on charge is a 2- ANION:
    //  stoichiometric Davies fails it from the start, and only the ion pair
    //  in the network rescues it (Na2SO4 with the catalogue's NaSO4- is
    //  -2.7 % at I = 0.24 and +2.3 % at 0.43; review table
    //  item3b_davies_with_ion_pairs.tsv).  That is what the criterion says;
    //  the threshold, and therefore every announcement, is unchanged.
    //  check_activity_domain arm (c) recomputes the two medians from the
    //  tables and holds I_max to them.
    ActivityDomain validityDomain() const override
    {
        ActivityDomain d;
        d.I_max        = 0.5;
        d.source       = "Davies, Ion Association (Butterworths, 1962): the "
                         "equation's own ~0.5 mol/kg band; measured against "
                         "the evaluated 298.15 K tables in "
                         "data/curation/electrolytes, the median 1-1 and 2-1 "
                         "salt reach 10 % in gamma_pm at I = 0.52 and 0.56";
        d.criterion    = "gamma_pm within 10 % of measured for the median 1-1 "
                         "or 2-1 salt; some salts exceed it from I ~ 0.15, and "
                         "a 2- anion only with its ion pairs in the network";
        d.subject      = "Davies";
        d.bandLabel    = "trust range";
        d.consequence  = "speciation and SI are INDICATIVE (use Pitzer for "
                         "quantitative work)";
        d.beyondPhrase = "indicative beyond";
        return d;
    }

    const std::string& modelName() const override
    {
        static const std::string n = "davies";
        return n;
    }

    //  Davies gives log10 g_i = -A z_i^2 (...), a function of CHARGE ALONE:
    //  every singly-charged ion gets the same gamma, so g_H = g_Na = g_Cl by
    //  construction.  That IS the single-ion convention, and it is why the pH
    //  below is a FREE-scale activity -- free H+, not total (H+ plus HSO4-,
    //  HF and other proton complexes) and not the operational NBS scale a
    //  meter reports against standard buffers.
    const std::string& pHScale() const override
    {
        static const std::string s =
            "free H+ activity, Davies charge-symmetric single-ion convention";
        return s;
    }

    ActivityResult evaluate(const IonState& st, double T) const override
    {
        // 0.51 at 25 C, scaled in T by the same eps_w(T)/rho_w(T) factor as the
        // Pitzer/eNRTL kernels (byte-identical at 298.15 K).
        const double A = 0.51 * SolventProperties::debyeHuckelFactor(T);
        const double I = st.I;
        ActivityResult r;
        r.A = A;
        // VERBATIM SpeciationSolver::daviesGamma -- same std::pow(10.0, ...)
        // expression (NOT exp(x*ln10), which can differ in the last ULP and
        // would move a golden); byte-for-byte the value the inline call gave.
        r.gamma = [A, I](double z) -> double
        {
            if (z == 0.0 || I <= 0.0) return 1.0;   // neutral: gamma = 1 (no b*I in v1)
            const double s = std::sqrt(I);
            return std::pow(10.0, -A * z * z * (s / (1.0 + s) - 0.3 * I));
        };
        return r;
    }
};

} // namespace

// ---- factory plumbing (the settled explicit pattern) ------------------------

std::map<std::string, AqueousActivity::Factory>& AqueousActivity::registry()
{
    static std::map<std::string, Factory> r;
    return r;
}

void AqueousActivity::registerType(const std::string& name, Factory f)
{
    registry()[name] = std::move(f);
}

std::vector<std::string> AqueousActivity::availableTypes()
{
    std::vector<std::string> names;
    for (const auto& [name, f] : registry()) { (void)f; names.push_back(name); }
    return names;
}

std::string retiredActivityModelRefusal(const std::string& name)
{
    std::string low;
    for (char c : name)
        low += static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    if (low == "extendeduniquac/garcia2006")
        return "the parameter set '" + name + "' is RETIRED (removed from Choupo on"
            " 2026-12-24): its paper is not under an open licence, and Leal et al."
            " (2025, CC BY 4.0) print the same 91 pairs, a few of those on"
            " magnesium with another value.  Nothing is substituted for it."
            "  Declare instead `extendedUNIQUAC/Leal2025`, or"
            " `extendedUNIQUAC/Choupo2026` where the solution holds calcium or"
            " magnesium.  (docs: sec:extended-uniquac)";
    if (low != "bromley" && low != "meissner") return {};
    return "the aqueous activity model '" + name + "' is RETIRED (removed from"
        " Choupo on 2026-12-23): measured on the same NaCl data against Pitzer"
        " and eNRTL it errs several times more in the osmotic coefficient and in"
        " the heat of dilution, and it is not an excess-Gibbs function from"
        " which a heat of mixing and a heat capacity can be derived.  Nothing"
        " is substituted for it.  Declare instead `pitzerHMW` (Pitzer HMW, with"
        " `davies` for dilute water speciation) or an eNRTL set (`eNRTL`,"
        " `eNRTL/<set>`), or a dedicated formulation where the system has one."
        "  (docs: sec:retired-electrolyte-models)";
}

std::unique_ptr<AqueousActivity> AqueousActivity::New(const std::string& name)
{
    const std::string retired = retiredActivityModelRefusal(name);
    if (!retired.empty())
        throw std::runtime_error("AqueousActivity::New: " + retired);
    auto it = registry().find(name);
    if (it == registry().end())
    {
        std::string avail;
        for (const auto& [n, f] : registry()) { (void)f; avail += " " + n; }
        if (avail.empty()) avail = " (none registered -- call "
                                   "AqueousActivity::registerBuiltins() first)";
        throw std::runtime_error("AqueousActivity::New: unknown aqueous activity "
            "model '" + name + "'.  Available:" + avail);
    }
    return it->second();
}

void AqueousActivity::registerBuiltins()
{
    registerType("davies", []{ return std::make_unique<DaviesActivity>(); });
    // S2: the multi-ion Pitzer (Harvie-Moller-Weare) model.  Binaries only --
    // ternary theta/psi land in S3.
    registerType("pitzerHMW", []{ return std::make_unique<PitzerHMW>(); });
    //  Edwards et al. (1978): a DIFFERENT Pitzer truncation from HMW's, and
    //  the one his NH3/CO2/H2S/SO2 parameters were regressed in.  It is here
    //  beside pitzerHMW rather than replacing it because using his numbers
    //  under HMW's equation would be quoting him under someone else's model.
    //  Unlike the other two it extends to MOLECULAR solutes, which is what a
    //  sour-water system needs and what Davies cannot express at all.
    registerType("edwardsPitzer",
                 []{ return std::make_unique<EdwardsPitzerModel>(); });
    //  C715 E4-0d: the Austgen 1989 eNRTL SET, registered under its set-bound
    //  key ONLY.  The bare word `eNRTL` is the single-salt adapter's
    //  (ThermoPackageBuilder) and is never a key here: a caller that names no
    //  set cannot build this model (design note E4-0a section 4, S2-2).
    registerType("eNRTL/Austgen1989",
                 []{ return std::make_unique<ENRTLActivity>("Austgen1989"); });
    registerType("eNRTL/Hessen2010",
                 []{ return std::make_unique<ENRTLActivity>("Hessen2010"); });
    registerType("eNRTL/Zhang2011",
                 []{ return std::make_unique<ENRTLActivity>("Zhang2011"); });
    //  The extended UNIQUAC model of Thomsen and co-workers, registered under
    //  its set-bound key only (the eNRTL shape above): one excess Gibbs
    //  function, ion-specific r, q and u(T), the set's numbers from
    //  parameters/ExtendedUNIQUAC/<set>/ alone.
    registerType("extendedUNIQUAC/Thomsen1996",
                 []{ return std::make_unique<ExtendedUNIQUAC>("Thomsen1996"); });
    registerType("extendedUNIQUAC/Thomsen1999",
                 []{ return std::make_unique<ExtendedUNIQUAC>("Thomsen1999"); });
    registerType("extendedUNIQUAC/Leal2025",
                 []{ return std::make_unique<ExtendedUNIQUAC>("Leal2025"); });
    registerType("extendedUNIQUAC/Choupo2026",
                 []{ return std::make_unique<ExtendedUNIQUAC>("Choupo2026"); });
}

} // namespace electrolyte
} // namespace Choupo
