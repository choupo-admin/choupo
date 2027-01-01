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

#include "SpeciationSolver.H"
#include "thermo/VapourAssociation.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/Dictionary.H"
#include <array>
#include <memory>
#include <set>
#include "solver/NewtonND.H"
#include "thermo/ComponentIndex.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/ENRTLActivity.H"
#include "thermo/electrolyte/PitzerHMW.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/electrolyte/SolventProperties.H"

#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <algorithm>
#include <cctype>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

// ---- catalogue loading -------------------------------------------------------

namespace {

// How to obtain the catalogue when neither the case nor the standards tree has
// it -- the data import runs as its own curation act; never fail cryptically.
const char* howToObtain =
    " -- the electrolyte speciation catalogue is not imported yet.  Generate it"
    " from the USGS PHREEQC databases (public domain,"
    " https://github.com/usgs-coupled/phreeqc3 -> database/phreeqc.dat:"
    " SOLUTION_SPECIES log_k/delta_h -> speciation.dat, PHASES -> minerals.dat),"
    " or copy the minimal hand-curated set from"
    " tutorials/props/electrolyte/scaling_ro_brackish/constant/electrolyte/"
    " into this case's constant/electrolyte/.";

std::vector<std::pair<std::string, double>> readMasters(const DictPtr& e)
{
    std::vector<std::pair<std::string, double>> v;
    for (const auto& m : e->lookupDictList("masters"))
        v.emplace_back(m->lookupWord("ion"), m->lookupScalar("nu"));
    return v;
}

//  C1015: the `solvent { component; species; lyonium; lyate; }` block of an
//  autoprotolysis record, read into `out` (the one SolventIdentity of the
//  network).  `from` names the record that gave it; a second record with a
//  DIFFERENT block is two identities for one solvent, refused naming both.
void readSolventBlock(const Dictionary& e, const std::string& where,
                      SolventIdentity& out, std::string& from)
{
    if (!e.found("solvent")) return;
    const DictPtr b = e.subDict("solvent");
    SolventIdentity s;
    s.component = b->lookupWord("component");
    s.species   = b->lookupWord("species");
    s.lyonium   = b->lookupWord("lyonium");
    s.lyate     = b->lookupWord("lyate");
    if (!from.empty())
    {
        if (s.component == out.component && s.species == out.species
         && s.lyonium == out.lyonium && s.lyate == out.lyate)
            return;
        throw std::runtime_error("speciation: two records state the solvent's"
            " identity differently:\n    " + from + "\n    " + where
            + "\nA network has one solvent; keep one `solvent { ... }` block"
              " (on its autoprotolysis record) or make the two agree.");
    }
    out = s;
    from = where;
}

//  C1015: the refusal when the network's autoprotolysis record carries no
//  `solvent` block -- the identity the engine needs is not stated anywhere.
[[noreturn]] void refuseNoSolventBlock(const std::string& candidate)
{
    const std::string remedy =
        "  Add to that record, beside its reaction, the block that states the"
        " solvent it belongs to:\n"
        "    solvent { component water; species H2O; lyonium H; lyate OH; }\n"
        "(the component record in components/, the name the solvent carries in"
        " speciation states, and its own two ions; the catalogue's"
        " chemistry/water-dissociation.dat carries it).  A sealed case re-claims"
        " its edited copy with bin/curate/reclaim_sealed_record.py.";
    if (!candidate.empty())
        throw std::runtime_error("speciation: " + candidate + " is the network's"
            " autoprotolysis record (the solvent is its only reactant) and states"
            " no `solvent { ... }` block -- the engine knows the solvent and its"
            " ions only from that record (C1015)." + remedy);
    throw std::runtime_error("speciation: no record of the loaded chemistry is an"
        " autoprotolysis record with a `solvent { ... }` block -- the engine knows"
        " the solvent and its ions only from that record (C1015)." + remedy);
}

//  C1015: THE ONE READER of the `solvent` block, over the records of one
//  network as (where, record).  Every record that states the block must
//  agree with the others and describe its own reaction; a network where none
//  states it is refused, naming its autoprotolysis record when one is
//  recognisable (a tree record: the solvent its only reactant, every master
//  consumed; a set row: one species on the left of its reaction).
SolventIdentity readSolventIdentity(
    const std::vector<std::pair<std::string, DictPtr>>& recs)
{
    SolventIdentity s;
    std::string from, autoprotolysis;
    for (const auto& [where, e] : recs)
    {
        readSolventBlock(*e, where, s, from);
        if (e->found("species"))                        // a tree (molal) record
        {
            //  (a record with no `masters` is refused by name by the loader that reads it)
            const auto ms = e->found("masters") ? readMasters(e)
                                               : std::vector<std::pair<std::string, double>>{};
            if (e->found("solvent")
             && (e->lookupWord("species") != s.lyate
              || ms.size() != 1 || ms.front().first != s.lyonium))
                throw std::runtime_error("speciation: " + where + " states the solvent's"
                    " ions as lyonium " + s.lyonium + ", lyate " + s.lyate
                    + ", but its own reaction forms '" + e->lookupWord("species")
                    + "' from other masters -- the block must describe the record it sits"
                      " in (C1015).");
            if (e->lookupScalarOrDefault("nuWater", 0.0) > 0.0 && !ms.empty()
             && std::all_of(ms.begin(), ms.end(), [](const auto& m) { return m.second < 0.0; }))
                autoprotolysis = where;
        }
        else if (e->found("reaction"))                  // a set row
        {
            std::string r = e->lookupWord("reaction");
            const auto colon = r.find(':');
            if (colon != std::string::npos) r = r.substr(colon + 1);
            std::istringstream is(r.substr(0, r.find('=')));
            std::string tok;
            int named = 0;
            while (is >> tok)
                if (tok != "+" && !std::isdigit(static_cast<unsigned char>(tok[0]))) ++named;
            if (named == 1) autoprotolysis = where;
        }
    }
    if (from.empty()) refuseNoSolventBlock(autoprotolysis);
    return s;
}

/*---------------------------------------------------------------------------*\
  CHARGE CONSERVATION of a curated reaction -- ASSERTED, never assumed.

  Two identities hold for every record in this layer, and the whole
  electroneutrality closure is DERIVED from them:

      complex :  z_s = sum_j nu_sj z_j          (+ nu_sH, H+ carried in masters)
      mineral :  0   = sum_j nu_pj z_j          (the crystal is NEUTRAL)

  Until 2026-07-28 they were used everywhere and checked nowhere.  An MIT
  audit proved the cost: editing calcite's dissolution to `{ ion H; nu -2; }`
  -- a "solid" of charge -1, which is not a crystal -- converged, exited 0,
  moved the solved pH by 2.7 units, and passed every gate, because the charge
  row it corrupts is exactly the row that was derived from the identity it
  broke.  The engine polices its equations and, until now, not the
  stoichiometry those equations are derived from.

  The check is at LOAD time, where both numbers are already in memory, and it
  refuses by name with the arithmetic shown.  Water contributes no charge, so
  nuWater never enters.
\*---------------------------------------------------------------------------*/
namespace {

//  Charge of any ion or species NAME: its identity record if it owns one,
//  else the inline `z` of the reaction that forms it (a derived neutral or
//  complex declares its identity there -- identity has one home, either way).
//  Returns false when neither exists, which is not this check's business to
//  refuse: the loaders above already do, by name.
bool chargeOfName(const std::string& nm,
                  const std::vector<SpeciationReaction>& known,
                  double& z)
{
    if (DictPtr rec = rawSpeciesRecord(nm))
    { z = rec->lookupScalar("charge"); return true; }
    for (const auto& r : known)
        if (r.species == nm) { z = r.z; return true; }
    return false;
}

//  `expect` is the reaction's own charge: z_s for a complex, 0 for a solid.
void refuseUnlessChargeBalanced(
        const std::string&                                  what,
        const std::string&                                  name,
        const std::vector<std::pair<std::string, double>>&   masters,
        double                                              expect,
        const std::vector<SpeciationReaction>&              known)
{
    double sum = 0.0;
    std::ostringstream terms;
    for (const auto& [ion, nu] : masters)
    {
        double z = 0.0;
        if (!chargeOfName(ion, known, z)) return;    // unknown ion: not ours
        sum += nu * z;
        terms << (terms.tellp() > 0 ? "  " : "") << std::showpos << nu
              << std::noshowpos << "*(" << ion << " " << std::showpos << z
              << std::noshowpos << ")";
    }
    if (std::fabs(sum - expect) < 1.0e-9) return;
    std::ostringstream msg;
    msg << what << " '" << name << "' does not CONSERVE CHARGE: "
        << terms.str() << " = " << std::showpos << sum << std::noshowpos
        << ", expected " << std::showpos << expect << std::noshowpos << ".  ";
    if (expect == 0.0)
        msg << "A crystal is neutral, so its dissolution reaction is"
               " charge-balanced by construction -- a non-zero sum means the"
               " record dissolves a charged solid, which does not exist.";
    else
        msg << "A formation reaction cannot create or destroy charge, so the"
               " species' declared charge must equal the sum its masters"
               " release.";
    msg << "  Fix the stoichiometry (or the declared charge) in the curated"
           " record; the electroneutrality closure is DERIVED from this"
           " identity and is silently wrong without it.";
    throw std::runtime_error(msg.str());
}

} // namespace

// Read the optional analytic K(T) block (`analytic ( A1 .. A5 );` + an optional
// `validC ( lo hi );`).  Absence-tolerant -- an entry without it keeps the dH /
// flat path unchanged.  FAILS LOUDLY on a malformed coefficient count.
// The record-level `provenance { dH { origin; method; } }` of a reaction
// record (ES-01).  Absence-tolerant: a record without it reads as no mark.
DatumMark readDHMark(const DictPtr& e)
{
    DatumMark m;
    if (!e->found("provenance")) return m;
    auto pv = e->subDict("provenance");
    if (!pv->found("dH")) return m;
    auto d = pv->subDict("dH");
    m.origin = d->lookupWordOrDefault("origin", "");
    m.method = d->lookupWordOrDefault("method", "");
    return m;
}

KTcorrection readKT(const DictPtr& e)
{
    KTcorrection kt;
    if (e->found("analytic"))
    {
        const auto v = e->lookupList("analytic");
        if (v.size() < 1 || v.size() > 6)
            throw std::runtime_error("speciation: `analytic ( ... )` needs 1..6 "
                "coefficients (A1..A6 of log_k(T) = A1 + A2 T + A3/T + A4 log10 T"
                " + A5/T^2 + A6 T^2), got " + std::to_string(v.size()));
        kt.hasAnalytic = true;
        for (std::size_t i = 0; i < v.size(); ++i) kt.a[i] = v[i];
    }
    if (e->found("validC"))
    {
        const auto r = e->lookupList("validC");
        if (r.size() != 2)
            throw std::runtime_error("speciation: `validC ( lo hi )` needs exactly"
                " two values (the analytic K(T) validity range in Celsius)");
        kt.hasRange = true; kt.Tlo_C = r[0]; kt.Thi_C = r[1];
    }
    return kt;
}

} // namespace

// ---- C715 E4-0d: the SET-OWNED network (design note E4-0a 2.2, 2.3, 4) -----
namespace {

const char* const kTreeConvention = "PHREEQC-molal-v1";   // an aqueousSpeciation
                                                          // record with NO convention

//  THE x -> m SHIFT, ONE FUNCTION.  A set row's ln K on the mole-fraction
//  basis of the paper (ln K = C1 + C2/T + C3 ln T + C4 T), taken with the
//  sign `s` (+1 as printed, -1 reversed), becomes the engine's analytic
//  log10 K (A1 + A2 T + A3/T + A4 log10 T) plus `shiftLog10`, a constant
//  in log10: dnu_unsym log10(1000/M_w) for a formation (each unsymmetric
//  species' rational activity is its molal one over 1000/M_w), and
//  log10(1000/M_w) + log10(101325) for a Henry constant in Pa (design 2.2).
//  logK25 is the curve's own value at 298.15 K, so the anchored form
//  (logK25 + ana(T) - ana(298.15)) IS the paper's curve.
void setAnalyticK(const std::vector<double>& C, double s, double shiftLog10,
                  const std::vector<double>& TrangeK, KTcorrection& kt, double& logK25)
{
    if (C.size() != 4)
        throw std::runtime_error("set record: ln K needs four coefficients (C1 C2 C3 C4)");
    const double l10 = std::log(10.0);
    kt.hasAnalytic = true;
    kt.a = { s * C[0] / l10 + shiftLog10, s * C[3] / l10, s * C[1] / l10, s * C[2], 0.0, 0.0 };
    if (TrangeK.size() == 2)
    {
        kt.hasRange = true;
        kt.Tlo_C = TrangeK[0] - 273.15;
        kt.Thi_C = TrangeK[1] - 273.15;
    }
    logK25 = SpeciationSolver::analyticLogK(kt.a, 298.15);
}

} // namespace

//  THE EQ-32 LOADER (low-T D6; declared and derived in SpeciationSolver.H).
//  Toner's Q(T) is ln K on the anchored deviation form at Tr = 298.15 K; the
//  engine's analytic is log10 K on absolute bases.  Term by term, exact:
//  a1 (1/T - 1/Tr) -> A3 = a1/ln10; a2 ln(T/Tr) = a2 ln10 log10 T - const ->
//  A4 = a2; a3 (T - Tr) -> A2 = a3/ln10; a4 (T^2 - Tr^2) -> A6 = a4/ln10;
//  a5 (1/T^2 - 1/Tr^2) -> A5 = a5/ln10; every Tr constant goes into A1.
void toner32ToAnalytic(const std::vector<double>& a, KTcorrection& kt, double& logK25)
{
    if (a.size() != 6)
        throw std::runtime_error("toner2017eq32: needs six coefficients a0..a5 as printed");
    const double l10 = std::log(10.0);
    const double Tr  = 298.15;
    kt.hasAnalytic = true;
    kt.a = { (a[0] - a[1] / Tr - a[2] * std::log(Tr) - a[3] * Tr - a[4] * Tr * Tr
              - a[5] / (Tr * Tr)) / l10,
             a[3] / l10, a[1] / l10, a[2], a[5] / l10, a[4] / l10 };
    logK25 = a[0] / l10;
}

void setSolidToAnalytic(const SetSolids& set, const SetSolid& s,
                        const std::vector<std::pair<std::string, double>>& masters,
                        double nuWater, KTcorrection& kt, double& logK25)
{
    if (s.form == "phreeqcAnalytic")
    {
        //  log10 K = A1 + A2 T + A3/T + A4 log10 T + A5/T^2 + A6 T^2, the
        //  engine's analytic form term for term; logK25 is the curve's own
        //  value at 298.15 K (the anchored form then IS the printed curve).
        if (s.coefficients.size() != 6)
            throw std::runtime_error("phreeqcAnalytic: needs six coefficients A1..A6");
        kt.hasAnalytic = true;
        for (std::size_t i = 0; i < 6; ++i) kt.a[i] = s.coefficients[i];
        logK25 = SpeciationSolver::analyticLogK(kt.a, 298.15);
        return;
    }
    if (s.form != "formationProperties")
    {
        toner32ToAnalytic(s.coefficients, kt, logK25);
        return;
    }
    FormationState d;              // the reaction's change
    auto add = [&](const FormationState& f, double nu)
    {
        d.G += nu * f.G;  d.H += nu * f.H;
        d.a += nu * f.a;  d.b += nu * f.b;  d.c += nu * f.c;
    };
    auto state = [&](const std::string& name) -> const FormationState&
    {
        const auto it = set.states.find(name);
        if (it == set.states.end())
            throw std::runtime_error("speciation: " + set.label() + " solid '" + s.name
                + "' dissolves into " + name + ", and the set's solids.dat carries no"
                  " standard state for it -- the constant cannot be formed.");
        return it->second;
    };
    add(s.state, -1.0);
    for (const auto& [ion, nu] : masters) add(state(ion), nu);
    if (nuWater != 0.0) add(state(set.water), nuWater);

    constexpr double R = constant::R;
    const double l10 = std::log(10.0);
    const double Tr = set.Tref, th = set.theta;
    logK25 = -1.0e3 * d.G / (R * Tr * l10);
    if (s.hasCheck && std::fabs(logK25 - s.checkLogK25) > s.checkTol)
    {
        std::ostringstream os;
        os << "speciation: " << set.label() << " solid '" << s.name << "': its numbers"
              " give log K " << std::setprecision(6) << logK25 << " at " << Tr
           << " K, its `check` says " << s.checkLogK25 << " +- " << s.checkTol
           << " -- a transcription or the reaction is wrong.";
        throw std::runtime_error(os.str());
    }
    const double A2 = d.b / (2.0 * R * l10);
    const double A3 = -(1.0e3 * d.H - d.a * Tr - 0.5 * d.b * Tr * Tr) / (R * l10);
    const double A4 = d.a / R;
    kt.hasAnalytic = true;
    kt.a = { logK25 - A2 * Tr - A3 / Tr - A4 * std::log10(Tr), A2, A3, A4, 0.0, 0.0 };
    if (d.c != 0.0)
        kt.extraLog10 = [k = d.c / (R * l10), Tr, th](double T)
        {
            const double L = std::log((T - th) / (Tr - th));
            return k * (L / th - L / T - std::log(T / Tr) / th);
        };
    if (set.Trange.size() == 2)
    {
        kt.hasRange = true;
        kt.Tlo_C = set.Trange[0] - 273.15;
        kt.Thi_C = set.Trange[1] - 273.15;
    }
}

namespace {

//  "6a: MEAH+ + H2O = MEA + H3O+" -> species -> net nu (products +).
//  H3O+ is the engine's bare H plus one H2O (design 2.2).
std::map<std::string, double> parseSetReaction(const std::string& text,
                                               const std::string& solventSpecies)
{
    std::string r = text;
    const auto colon = r.find(':');
    if (colon != std::string::npos) r = r.substr(colon + 1);
    const auto eq = r.find('=');
    if (eq == std::string::npos)
        throw std::runtime_error("set record: reaction '" + text + "' has no '='");
    std::map<std::string, double> nu;
    auto side = [&](const std::string& part, double sign)
    {
        std::istringstream is(part);
        std::string tok;
        double coef = 1.0;
        while (is >> tok)
        {
            if (tok == "+") continue;
            if (std::isdigit(static_cast<unsigned char>(tok[0])))
            { coef = std::stod(tok); continue; }
            std::string bare = tok;
            while (!bare.empty() && (bare.back() == '+' || bare.back() == '-'))
                bare.pop_back();
            const std::string sp = setLabelSpecies(tok);
            nu[sp] += sign * coef;
            if (bare == "H3O") nu[solventSpecies] += sign * coef;
            coef = 1.0;
        }
    };
    side(r.substr(0, eq), -1.0);
    side(r.substr(eq + 1), +1.0);
    for (auto it = nu.begin(); it != nu.end();)
        it = (it->second == 0.0) ? nu.erase(it) : std::next(it);
    return nu;
}

struct SetNetwork
{
    std::vector<SpeciationReaction> reactions;
    std::vector<GasEntry>           gases;
    std::vector<std::string>        admits;
    std::vector<std::string>        serves;
    std::string                     convention;
};

double speciesCharge(const std::string& sp, const SolventIdentity& sv)
{
    if (sp == sv.lyonium) return 1.0;
    if (sp == sv.species) return 0.0;
    DictPtr r = rawSpeciesRecord(sp);
    if (!r) throw std::runtime_error("set network: species '" + sp + "' owns no species record");
    return r->lookupScalar("charge");
}

SetNetwork loadSetNetwork(const std::string& set,
                          std::function<double(const std::string&, double)> lnGammaInf,
                          const SolventIdentity& sv)
{
    SetNetwork net;
    const std::string dir = "parameters/eNRTL/" + set;
    const fs::path sp = records::resolveRecord(dir + "/set.dat");
    if (sp.empty() || !fs::exists(sp))
        throw std::runtime_error("speciation: set '" + set + "' -- " + dir
                                 + "/set.dat not found.");
    DictPtr sd = Dictionary::fromFile(sp.string());
    net.convention = sd->lookupWord("convention");
    net.admits = sd->lookupWordList("admitsTreeRecords");
    net.serves = sd->lookupWordList("serves");
    std::set<std::string> solvents;
    for (const auto& w : sd->lookupWordList("solvents")) solvents.insert(setLabelSpecies(w));
    auto unsym = [&](const std::string& s) { return !solvents.count(s); };   // H counts (as H3O+)

    struct Row { std::string stem, text; std::map<std::string, double> nu;
                 std::vector<double> C, Tr; std::string source;
                 std::vector<std::string> infDil; };
    std::vector<Row> rows;
    //  C1015: the solvent's identity `sv` (SolventIdentity::load, called by
    //  the solver before this) names a row's H3O+ as the lyonium plus one
    //  solvent molecule.
    std::vector<std::pair<fs::path, DictPtr>> files;
    for (const auto& f : records::scanRecordDir(dir))
        files.emplace_back(f, Dictionary::fromFile(f.string()));
    for (const auto& [f, e] : files)
    {
        //  R-A3: every record the set loader reads carries the set's convention,
        //  a case-local file shadowing a set file by name included.
        const std::string conv = e->lookupWordOrDefault("convention", "");
        if (conv != net.convention)
            throw std::runtime_error("speciation [R-A3]: " + f.string() + " is read as part of"
                " the set " + set + " but carries convention '"
                + (conv.empty() ? std::string("(none: ") + kTreeConvention + ")" : conv)
                + "', not '" + net.convention + "'.  A set is ONE regression: a record of"
                  " another convention (a case-local shadow included) would mix two"
                  " reference states.  Remedy: delete the shadow, or give it `convention "
                + net.convention + ";` if it is a transcription of the same paper.");
        const std::string type = e->lookupWordOrDefault("recordType", "");
        const std::string stem = f.stem().string();
        if (type == "aqueousSpeciation")
        {
            Row r;
            r.stem = stem;
            r.text = e->lookupWord("reaction");
            r.nu = parseSetReaction(r.text, sv.species);
            r.C = e->lookupList("lnK");
            if (e->found("Trange")) r.Tr = e->lookupList("Trange");
            if (e->found("infiniteDilutionReference"))
                r.infDil = e->lookupWordList("infiniteDilutionReference");
            r.source = "set " + set + ", " + r.text;
            rows.push_back(std::move(r));
        }
        else if (type == "gasLiquidEquilibrium")
        {
            GasEntry g;
            g.gas = e->lookupWord("gasSpecies");
            g.species = setLabelSpecies(e->lookupWord("dissolvedSpecies"));
            g.source = "set " + set + ", " + stem;
            if (e->found("fromComponent"))
                g.fromComponent = e->lookupWord("fromComponent");
            else
            {
                std::vector<double> Tr;
                if (e->found("Trange")) Tr = e->lookupList("Trange");
                //  a = K p[atm]: x gamma* H[Pa] = p[Pa]  =>  a_m = (1000/M_w) p[Pa]/H
                setAnalyticK(e->lookupList("lnH"), -1.0,
                             std::log10(1000.0 / ENRTLActivity::Mw) + std::log10(101325.0),
                             Tr, g.kt, g.logK25);
            }
            net.gases.push_back(std::move(g));
        }
    }
    //  The species a row FORMS is the one (water aside) no other row names;
    //  the others are the network's masters.  Exactly one per row, or refuse.
    std::map<std::string, int> seen;
    for (const auto& r : rows) for (const auto& [s, v] : r.nu) { (void)v; ++seen[s]; }
    for (const auto& r : rows)
    {
        std::string formed;
        for (const auto& [s, v] : r.nu)
        {
            (void)v;
            if (s == sv.species || s == sv.lyonium || seen[s] != 1) continue;
            if (!formed.empty())
                throw std::runtime_error("set " + set + ": row '" + r.text + "' forms two species ("
                                         + formed + ", " + s + ")");
            formed = s;
        }
        if (formed.empty())
            throw std::runtime_error("set " + set + ": row '" + r.text + "' forms no species of its own");
        const double cf = r.nu.at(formed);
        SpeciationReaction x;
        x.species = formed;
        x.record  = r.stem;
        x.source  = r.source;
        x.z = speciesCharge(formed, sv);
        double dnu = unsym(formed) ? 1.0 : 0.0, zSum = 0.0;
        for (const auto& [s, v] : r.nu)
        {
            if (s == formed) continue;
            const double nuF = -v / cf;
            if (s == sv.species) { x.nuWater = nuF; continue; }
            x.masters.emplace_back(s, nuF);
            if (unsym(s)) dnu -= nuF;
            zSum += nuF * speciesCharge(s, sv);
        }
        if (std::fabs(zSum - x.z) > 1e-12)
            throw std::runtime_error("set " + set + ": row '" + r.text + "' is not charge-balanced");
        setAnalyticK(r.C, 1.0 / cf, dnu * std::log10(1000.0 / ENRTLActivity::Mw), r.Tr,
                     x.kt, x.logK25);
        //  A K printed with a set SOLVENT on its infinite-dilution reference
        //  (Hessen et al. 2010 Table 1 footnote a): ln K_sym = ln K_printed +
        //  sum_s nu_s ln gamma_s^inf(T), products +, then the row's own sign 1/cf.
        if (!r.infDil.empty())
        {
            if (!lnGammaInf)
                throw std::runtime_error("set " + set + ": row '" + r.text + "' declares"
                    " infiniteDilutionReference but the set's activity model gives no"
                    " infinite-dilution gamma.");
            std::vector<std::pair<std::string, double>> terms;
            for (const auto& lab : r.infDil)
            {
                const std::string sp = setLabelSpecies(lab);
                auto it = r.nu.find(sp);
                if (it == r.nu.end() || unsym(sp))
                    throw std::runtime_error("set " + set + ": row '" + r.text + "' names "
                        + lab + " in infiniteDilutionReference but it is not a set solvent"
                          " taking part in the row.");
                terms.emplace_back(lab, it->second / cf);
            }
            auto f = lnGammaInf;
            x.kt.extraLog10 = [f, terms](double T)
            {
                double v = 0.0;
                for (const auto& [lab, nu] : terms) v += nu * f(lab, T);
                return v / std::log(10.0);
            };
            x.logK25 += x.kt.extraLog10(298.15);
        }
        net.reactions.push_back(std::move(x));
    }
    return net;
}

//  Oxygen atoms in a species, from its record's formula (one home of
//  identity); H and H2O are known.  Cached.
double oxygenOf(const std::string& sp)
{
    static std::map<std::string, double> cache;
    auto it = cache.find(sp);
    if (it != cache.end()) return it->second;
    double o = 0.0;
    if (sp == "H") o = 0.0;
    else if (sp == "H2O") o = 1.0;
    else
    {
        DictPtr r = rawSpeciesRecord(sp);
        if (!r || !r->found("formula"))
            throw std::runtime_error("speciation: species '" + sp + "' has no formula in"
                " species/" + sp + ".dat -- the true-water oxygen balance needs it.");
        const std::string f = r->lookupWord("formula");
        for (std::size_t i = 0; i < f.size(); ++i)
        {
            if (f[i] != 'O' || (i + 1 < f.size() && std::islower(static_cast<unsigned char>(f[i + 1]))))
                continue;
            std::size_t j = i + 1;
            double c = 1.0;
            if (j < f.size() && std::isdigit(static_cast<unsigned char>(f[j])))
            { c = 0.0; while (j < f.size() && std::isdigit(static_cast<unsigned char>(f[j]))) c = 10 * c + (f[j++] - '0'); }
            o += c;
        }
    }
    cache[sp] = o;
    return o;
}

bool isStandardsFile(const fs::path& f, const std::string& sub)
{
    const fs::path root = records::standardsRecord(sub);
    return !root.empty() && f.parent_path() == root;
}

} // namespace

//  C1015: THE ONE LOADER of the solvent's identity.  It resolves the records
//  the network will be built from -- the set's own aqueousSpeciation records
//  plus the tree records its set.dat admits, or the tree's chemistry/ -- and
//  hands them to the block's one reader.  Callable before any solver exists
//  (the package builder), and called by the solver itself.
SolventIdentity SolventIdentity::load(const std::string& set)
{
    std::vector<std::pair<std::string, DictPtr>> recs;
    auto speciation = [](const DictPtr& e)
    { return e->lookupWordOrDefault("recordType", "") == "aqueousSpeciation"; };
    std::vector<std::string> admits;
    if (!set.empty())
    {
        const std::string dir = "parameters/eNRTL/" + set;
        const fs::path sp = records::resolveRecord(dir + "/set.dat");
        if (sp.empty() || !fs::exists(sp))
            throw std::runtime_error("speciation: set '" + set + "' -- " + dir
                                     + "/set.dat not found.");
        admits = Dictionary::fromFile(sp.string())->lookupWordList("admitsTreeRecords");
        for (const auto& f : records::scanRecordDir(dir))
        {
            auto e = Dictionary::fromFile(f.string());
            if (speciation(e)) recs.emplace_back(f.string(), e);
        }
    }
    for (const auto& f : Choupo::records::scanRecordDir("chemistry"))
    {
        if (!set.empty()
         && std::find(admits.begin(), admits.end(), f.stem().string()) == admits.end())
            continue;
        auto e = Dictionary::fromFile(f.string());
        if (speciation(e)) recs.emplace_back(f.string(), e);
    }
    return readSolventIdentity(recs);
}

SpeciationSolver::SpeciationSolver(const std::string& activityModel,
                                   const std::string& set,
                                   const std::string& setReason)
    : set_(set)
{
    //  Low-T L1a: a PITZER set is a parameter family of the pitzerHMW model,
    //  not a registered key and not a set-owned network (C715's eNRTL): load
    //  it (R-P4, R-P2), select it once (R-P3, `reason` required), and keep the
    //  tree network (set_ cleared, so the eNRTL legs below never see it).
    //  A name that is a registered set of ANOTHER model (Austgen1989 is eNRTL's)
    //  is not a Pitzer set: it falls through to R-A7 below, as before L1a.
    bool otherModelsSet = false;
    if (activityModel == "pitzerHMW" && !set.empty())
    {
        AqueousActivity::registerBuiltins();
        for (const auto& k : AqueousActivity::availableTypes())
            if (k.size() > set.size() + 1
                && k.compare(k.size() - set.size() - 1, std::string::npos, "/" + set) == 0)
                otherModelsSet = true;
    }
    if (activityModel == "pitzerHMW" && !set.empty() && !otherModelsSet)
    {
        pitzerSet_ = PitzerSet::select(set, setReason, "speciation (activityModel pitzerHMW)");
        set_.clear();
    }
    // The aqueous per-ion gamma model.  Selected by name (default "davies",
    // the only S1 builtin); AqueousActivity::New refuses an unknown name with
    // the available list.  The registry is filled by the explicit
    // AqueousActivity::registerBuiltins() call in main.cpp -- but register
    // defensively here too, so a solver built before that call (or in a tool
    // that forgot it) still finds Davies (idempotent: re-registering "davies"
    // just rebinds the same factory).
    AqueousActivity::registerBuiltins();
    //  C715 E4-0d: the model key.  A set-owned model exists only under
    //  `<model>/<set>`; the bare word is never composed into a set key here.
    std::string modelKey = activityModel;
    if (set_.empty())
    {
        if (activityModel == "eNRTL")
            throw std::runtime_error("speciation [R-A1]: activity model eNRTL with no `set` --"
                " there is no default eNRTL set.  The multicomponent eNRTL is a set-owned"
                " model: declare `activityModel { ionic eNRTL; set Austgen1989; }`.  (The"
                " single-salt `model eNRTL;` package is a different adapter and does not"
                " reach the speciation solver.)");
    }
    else
    {
        modelKey = activityModel + "/" + set_;
        const auto avail = AqueousActivity::availableTypes();
        if (std::find(avail.begin(), avail.end(), modelKey) == avail.end())
        {
            for (const auto& k : avail)
                if (k.size() > set_.size() + 1
                    && k.compare(k.size() - set_.size() - 1, std::string::npos, "/" + set_) == 0)
                    throw std::runtime_error("speciation [R-A7]: set " + set_ + " is a parameter"
                        " set of the model '" + k.substr(0, k.size() - set_.size() - 1)
                        + "', not of '" + activityModel + "'.  A set's parameters were"
                          " regressed with its own model; declare `ionic "
                        + k.substr(0, k.size() - set_.size() - 1) + "; set " + set_ + ";`.");
            throw std::runtime_error("speciation: no parameter set '" + set_ + "' is registered"
                " for the activity model '" + activityModel + "'.");
        }
    }
    //  C1015: the solvent's identity, from its one loader, before the
    //  activity model and the network (the set loader names H3O+ with it).
    solvent_ = SolventIdentity::load(set_);
    if (pitzerSet_)
        activity_ = std::make_unique<PitzerHMW>(pitzerSet_);
    else
        activity_ = AqueousActivity::New(modelKey);
    activityName_ = activity_->modelName();

    // Pitzer HMW: run the TIER-1 self-check ONCE (mirrors IF97::verify() in the
    // steam tables) -- the multi-ion model reduced to a single salt MUST equal
    // the closed PitzerSingleSalt kernel to floating point, for EVERY binary in
    // pairs.dat, plus the I -> 0 Debye-Huckel limiting law.  A Pitzer built on a
    // wrong summation is worse than no Pitzer: REFUSE the run on a failed check
    // (do not loosen the tolerance).
    // (Codex seal-audit 2026-07-18) the PitzerHMW single-salt oracle moved
    // from HERE (a construction-time sweep of EVERY catalogue pair -- it made
    // all 55 binaries a runtime dependency of any Pitzer case) into solve(),
    // restricted to the CASE's own ions.  The FULL catalogue sweep lives in
    // the dedicated validation case (verifyGlobal in its speciate op).

    // Speciation network -- per-file under standards/chemistry/ (recordType aqueousSpeciation) .
    // A case-local constant/electrolyte/speciation.dat carries the case DELTA and
    // its `speciationMode` decides how it meets the tree:
    //   extend (DEFAULT) -- case reactions MERGE over the tree (override same-species,
    //           ADD new); the case ships only what it introduces (e.g. an organic acid
    //           on top of the inorganic catalogue).
    //   replace          -- the case network ECLIPSES the tree entirely (a self-
    //           contained coherent model, e.g. the HMW verification's restricted set).
    // The `gases` sidecar rides on the case file either way.
    //  C715 E4-0d: a set-owned network is loaded from the set's directory;
    //  the tree contributes ONLY the stems set.dat admits (design 2.3).
    SetNetwork setNet;
    std::set<std::string> setSpecies;
    if (!set_.empty())
    {
        std::function<double(const std::string&, double)> lnInf;
        if (auto ea = std::dynamic_pointer_cast<ENRTLActivity>(activity_))
            lnInf = [ea](const std::string& lab, double T)
                    { return ea->lnGammaInfiniteDilution(lab, T); };
        setNet = loadSetNetwork(set_, lnInf, solvent_);
        for (const auto& r : setNet.reactions) setSpecies.insert(r.species);
    }
    //  Whether a TREE record enters this network.  Tree path (no set): every
    //  record, except one of a set's convention (R-A3, the other side).
    //  Set path: only an admitted stem, and never a hybrid (R-A2 a-d).
    auto admitTreeRecord = [&](const fs::path& f, const Dictionary& e) -> bool
    {
        const std::string conv = e.lookupWordOrDefault("convention", "");
        const std::string stem = f.stem().string();
        if (conv.find("Austgen1989") != std::string::npos)
            throw std::runtime_error("speciation [R-A3]: " + f.string() + " carries convention "
                + conv + " (a mole-fraction set record) and is read by the molal tree"
                  " loader.  A set's records are read only through their set"
                  " (`activityModel { ionic eNRTL; set Austgen1989; }`); move the file to"
                  " constant/parameters/eNRTL/<set>/ or delete it.");
        if (set_.empty()) return true;
        const bool admitted = std::find(setNet.admits.begin(), setNet.admits.end(), stem)
                              != setNet.admits.end();
        if (!admitted)
        {
            if (isStandardsFile(f, "chemistry")) return false;   // not in this network
            throw std::runtime_error("speciation [R-A2 d]: " + f.string() + " is a case-local"
                " record beside the set " + set_ + ", which admits only ( "
                + [&]{ std::string l; for (const auto& a : setNet.admits) l += a + " "; return l; }()
                + ").  Mixing a record of another reference state into a set's regression"
                  " is a hybrid; remove the record or run without the set.");
        }
        //  an admitted stem must still not be a hybrid
        std::vector<std::string> named;
        if (e.found("species")) named.push_back(e.lookupWord("species"));
        if (e.found("masters"))
            for (const auto& m : e.lookupDictList("masters")) named.push_back(m->lookupWord("ion"));
        for (const char* k : { "gasSpecies", "dissolvedSpecies", "gas", "dissolved" })
            if (e.found(k)) named.push_back(e.lookupWord(k));
        for (const auto& n : named)
        {
            std::string why;
            if (setSpecies.count(n)) why = "(a) it names the set species " + n;
            else if (n == "MEA" || n == "HMEA" || n == "monoethanolamine")
                why = "(b) it names the amine " + n + " on the molal reference";
            else if (n == "CO2" && (e.found("gasSpecies") || e.found("gas")))
                why = "(c) it is a gas record for CO2 from outside the set";
            if (!why.empty())
                throw std::runtime_error("speciation [R-A2]: " + f.string() + " is admitted by"
                    " the set " + set_ + " but is a hybrid: " + why + ".  The set carries its"
                    " own; remove the stem from admitsTreeRecords.");
        }
        return true;
    };
    {
        std::vector<DictPtr> records;
        // Where each record came from, index-parallel to `records` -- a
        // Dictionary does not remember its file, and a duplicate-species
        // refusal that cannot name the two files is not actionable.
        std::vector<std::string> recordSource;
        const fs::path cl = caseElectrolytePath("speciation.dat");
        if (!cl.empty())
        {
            //  THE WHOLE SIDECAR IS RETIRED (2026-08-02).  `extend` fell
            //  first (constant/chemistry/ already does that merge, aloud);
            //  `replace` -- declaring a deliberately RESTRICTED network --
            //  survived only until the restriction had a canonical home.
            //  It has one now (D-R1, approved 2026-08-02): the case's own
            //  speciation block declares
            //      networkScope restricted;
            //      network      ( <chemistry record stems> ... );
            //      reason       "...";
            //  which admits CURATED records by name instead of restating a
            //  reaction inline, and which bin/choupo-import can READ (the
            //  sidecar was invisible to its reachability closure -- a
            //  re-import silently un-restricted the physics).
            throw std::runtime_error("speciation: " + cl.string()
                + " -- the constant/electrolyte/speciation.dat sidecar is"
                  " RETIRED.  To ADD reactions: one file per reaction under"
                  " constant/chemistry/ (recordType aqueousSpeciation)."
                  "  To RESTRICT the network: declare\n"
                  "    networkScope restricted;\n"
                  "    network      ( <record stem> ... );   // e.g."
                  " water-dissociation\n"
                  "    reason       \"...\";\n"
                  " in the case's speciation block (the props speciate op, or"
                  " equilibrium { aqueous { speciation {} } }) and delete this"
                  " file.  tutorials/props/electrolyte/pitzer_seawater_verify"
                  " shows the converted shape.");
        }
        // Base = the standards tree (the sidecar that could replace it is
        // retired; a restriction is DECLARED and filters after the load).
        {
            // Migration 5: chemistry/ is ONE flat home; each record's
            // recordType names its family (aqueousSpeciation /
            // gasLiquidEquilibrium / ionExchangeEquilibrium) -- filter, never
            // guess from a subdirectory.  ONE resolver (sealing redesign):
            // Choupo::records::scanRecordDir merges the nearest case-local
            // constant/chemistry/ over the catalogue by filename (local wins);
            // a strictly sealed case reads exclusively its local closure.
            const auto files = Choupo::records::scanRecordDir("chemistry");
            if (files.empty())
            {
                if (cl.empty())
                    throw std::runtime_error(
                        "speciation: no case-local speciation.dat and no standards "
                        "chemistry/ (recordType aqueousSpeciation)" + std::string(howToObtain));
            }
            else
            {
                for (const auto& f : files)
                {
                    auto rec = Dictionary::fromFile(f.string());
                    if (rec->lookupWordOrDefault("recordType", "")
                        != "aqueousSpeciation") continue;
                    if (!admitTreeRecord(f, *rec)) continue;
                    records.push_back(std::move(rec));
                    recordSource.push_back(f.string());
                }
            }
        }
        // ONE FORMATION REACTION PER SPECIES.  The constant/chemistry/ merge
        // shadows in place, so a species reached twice HERE means two catalogue
        // records both form it -- and the network would carry the species
        // twice, two equations for one unknown, on whichever K the last file
        // happened to bring.  There is no defensible answer between two K's;
        // refuse, naming both records.
        {
            std::map<std::string, std::string> formedBy;
            for (std::size_t i = 0; i < records.size(); ++i)
            {
                const std::string sp = records[i]->lookupWord("species");
                const std::string src = i < recordSource.size()
                                      ? recordSource[i] : std::string("(unknown)");
                auto [it, fresh] = formedBy.emplace(sp, src);
                if (!fresh)
                    throw std::runtime_error(
                        "speciation: two records both declare the formation of"
                        " '" + sp + "':\n    " + it->second + "\n    " + src
                        + "\nA species is formed by exactly one reaction; keep"
                          " the curated record and delete or rename the other"
                          " (a case delta belongs in constant/chemistry/,"
                          " where a file of the SAME NAME shadows the"
                          " catalogue record instead of duplicating it).");
            }
        }
        for (std::size_t ri = 0; ri < records.size(); ++ri)
        {
            const auto& e = records[ri];
            SpeciationReaction r;
            //  The record FILE STEM is the D-R1 admitted-list key
            //  (`network ( water-dissociation ... )` names records, not
            //  species -- the F2 files are named by REACTION).
            if (ri < recordSource.size())
                r.record = fs::path(recordSource[ri]).stem().string();
            r.species = e->lookupWord("species");
            // IDENTITY HAS ONE HOME (F2 commit 1).  A species that owns its
            // own species/<id>.dat carries charge/formula THERE; its reaction
            // record only refers to it.  A derived species with no identity
            // file declares `z` (and `ion`) inline -- that inline block IS its
            // identity.  Both present (legacy sealed copies) is tolerated but
            // VERIFIED: a mismatch is the arity failure, refused by name.
            if (e->found("z"))
            {
                r.z = e->lookupScalar("z");
                if (DictPtr rec = rawSpeciesRecord(r.species))
                {
                    const double zOwn = rec->lookupScalar("charge");
                    if (static_cast<int>(zOwn) != static_cast<int>(r.z))
                        throw std::runtime_error("speciation: '" + r.species
                            + "' declares z " + std::to_string(int(r.z))
                            + " in its reaction record but its identity file"
                              " says " + std::to_string(int(zOwn))
                            + " -- one fact, two homes, now inconsistent.");
                }
            }
            else
            {
                DictPtr rec = rawSpeciesRecord(r.species);
                if (!rec)
                    throw std::runtime_error("speciation: '" + r.species
                        + "' declares no `z` and owns no identity record"
                          " (species/" + r.species + ".dat) -- a species"
                          " needs exactly one identity home.");
                r.z = rec->lookupScalar("charge");
            }
            r.masters = readMasters(e);
            r.nuWater = e->lookupScalarOrDefault("nuWater", 0.0);
            r.logK25  = e->lookupScalar("logK25");
            r.hasDH   = e->found("dH");
            if (r.hasDH) r.dH = e->lookupScalar("dH");
            r.dHmark  = readDHMark(e);
            r.kt      = readKT(e);
            r.source  = e->lookupWordOrDefault("source", "undeclared");
            refuseUnlessChargeBalanced("speciation: formation reaction",
                                       r.species, r.masters, r.z, reactions_);
            reactions_.push_back(std::move(r));
        }
        //  C715 E4-0d: the set's own formations, converted in setAnalyticK.
        for (auto& r : setNet.reactions)
        {
            for (const auto& t : reactions_)
                if (t.species == r.species)
                    throw std::runtime_error("speciation [R-A2 a]: " + r.species
                        + " is formed by the set " + set_ + " and by the tree record "
                        + t.record + ".");
            reactions_.push_back(r);
        }
        //  THE NETWORK OF A PITZER SET (low-T D4).  A set declaring
        //  `complexes ( ... );` owns its network: a network species it does
        //  not name is not formed (every association it fitted is in its
        //  virial terms), except the trace ions it admits (OH from water
        //  dissociation: H and OH stay, with zero interaction terms).  Each
        //  dropped complex is said once in the run header.
        if (pitzerSet_ && pitzerSet_->complexesDeclared)
        {
            std::vector<SpeciationReaction> kept;
            for (auto& r : reactions_)
            {
                const auto& c = pitzerSet_->complexes;
                if (std::find(c.begin(), c.end(), r.species) != c.end()
                    || pitzerSet_->admitsIon(r.species))
                    kept.push_back(std::move(r));
                else
                    setDroppedComplexes_.push_back(r.species);
            }
            reactions_ = std::move(kept);
        }
        //  ONE ASSOCIATION, ONE HOME (C697).  A virial parameter set fitted
        //  on complete dissociation holds a cation-anion pair's association in
        //  its coefficients (Harvie, Moller & Weare 1984 treat CaSO4, MgSO4,
        //  Na2SO4, K2SO4 so; their only complexes are HSO4-, MgOH+, CaCO3(aq)
        //  and MgCO3(aq)).  The curated network also holds CaSO4(aq), NaSO4-,
        //  ... from an ion-pairing database, and activating both counts the
        //  association twice: gypsum on a seawater evaporation path appeared
        //  at 0.907 of the water removed instead of 0.721.  So a complex made
        //  of exactly the two members of a pair the set has a record for is
        //  activated only when that record names it (`complexes ( ... );`).
        //  A member may itself be a network species (Ca + HSO4 -> CaHSO4+ is
        //  written on the masters Ca, H, SO4).  A model with no pair records
        //  (Davies) answers "no record" to every question: nothing changes.
        {
            auto positiveSet = [](const SpeciationReaction& r,
                                  std::set<std::string>& out)
            {
                for (const auto& [ion, nu] : r.masters)
                {
                    if (nu <= 0.0) return false;
                    out.insert(ion);
                }
                return !out.empty();
            };
            //  The units a pair's member can be: a master, or a network
            //  species written on positive masters only.
            std::map<std::string, std::set<std::string>> unitOf;
            for (const auto& r : reactions_)
            {
                std::set<std::string> s;
                if (positiveSet(r, s)) unitOf[r.species] = s;
            }
            std::vector<SpeciationReaction> kept;
            std::set<std::string> undeclared;
            for (auto& r : reactions_)
            {
                std::set<std::string> S;
                if (!positiveSet(r, S)) { kept.push_back(std::move(r)); continue; }
                std::vector<std::pair<std::string, std::set<std::string>>> units;
                for (const auto& m : S) units.push_back({m, {m}});
                for (const auto& [name, set] : unitOf)
                    if (name != r.species && set.size() < S.size()
                        && std::includes(S.begin(), S.end(),
                                         set.begin(), set.end()))
                        units.push_back({name, set});
                bool met = false, named = false, legacy = false;
                std::string by;
                for (const auto& u : units)
                    for (const auto& v : units)
                    {
                        if (u.first == v.first) continue;
                        std::set<std::string> uni = u.second;
                        uni.insert(v.second.begin(), v.second.end());
                        if (uni != S
                            || uni.size() != u.second.size() + v.second.size())
                            continue;
                        const auto pc =
                            activity_->pairComplexes(u.first, v.first);
                        if (!pc.hasRecord) continue;
                        const std::string pairName = u.first + "-" + v.first;
                        if (!pc.declared)
                        {
                            legacy = true;
                            undeclared.insert(pairName);
                            continue;
                        }
                        met = true;
                        if (by.empty()) by = pairName;
                        if (std::find(pc.complexes.begin(), pc.complexes.end(),
                                      r.species) != pc.complexes.end())
                            named = true;
                    }
                if (met && !named && !legacy)
                {
                    VirialCarried vc;
                    vc.record  = r.record;
                    vc.species = r.species;
                    vc.pair    = by;
                    vc.masters.assign(S.begin(), S.end());
                    virialCarried_.push_back(std::move(vc));
                    continue;
                }
                kept.push_back(std::move(r));
            }
            //  A closed set that declares its complexes answers for every other
            //  one of its ions too: CaOH+, written Ca - H + water, is the
            //  Ca-OH association the pair rule above cannot read as a pair.
            //  With an ion foreign to the set the reaction stays, and the set
            //  refuses that ion by name.
            const SetSolids* const net = activity_->setSolids();
            reactions_.clear();
            for (auto& r : kept)
            {
                bool inside = net && activity_->leavesOut(r.species);
                VirialCarried vc;
                for (const auto& [ion, nu] : r.masters)
                {
                    if (!inside) break;
                    inside = net->admitsIon(ion);
                    vc.masters.push_back(ion);
                    vc.pair += (vc.pair.empty() ? "" : "-")
                             + (nu < 0.0 && ion == solvent_.lyonium ? solvent_.lyate : ion);
                }
                if (!inside) { reactions_.push_back(std::move(r)); continue; }
                vc.record  = r.record;
                vc.species = r.species;
                virialCarried_.push_back(std::move(vc));
            }
            undeclaredPairs_.assign(undeclared.begin(), undeclared.end());
        }
        // Gas dissolution (Henry) constants for the OPEN-system option
        // (absence-tolerant -- a closed-only catalogue is complete without
        // it).  The retired sidecar's `gases` section died with it; the
        // per-file records below are the one home.
        {
            // Standards tier: gas dissolution (Henry) constants live per-file under
            // chemistry/ (recordType gasLiquidEquilibrium)  (the monolith speciation.dat `gases` sidecar is
            // gone).  Each record's `dissolved` is an ION label (e.g. "CO2"); link it
            // to the network species whose `ion` matches (CO2 -> CO2aq), fallback the
            // label itself.  The analytic K(T) carried here is the re-baselined value.
            // ONE resolver (sealing redesign): same merged scan as above.
            const auto gfiles = Choupo::records::scanRecordDir("chemistry");
            {
                for (const auto& f : gfiles)
                {
                    auto e = Dictionary::fromFile(f.string());
                    if (e->lookupWordOrDefault("recordType", "")
                        != "gasLiquidEquilibrium") continue;
                    if (!admitTreeRecord(f, *e)) continue;
                    if (!checkHenryStamp(*e, f.string())) continue;
                    GasEntry g;
                    //  Canonical schema (D2 identity wave, 2026-07-26):
                    //  gasSpecies / dissolvedSpecies / solvent / convention.
                    //  The pre-identity keys (gas / dissolved) are accepted
                    //  at THIS boundary only -- converted to the canonical
                    //  in-memory representation, announced, never written
                    //  back.  Legacy schema accepted for migration only.
                    const bool legacyKeys = !e->found("gasSpecies");
                    if (legacyKeys)
                        std::cerr << "[legacy] " << f.string()
                                  << ": pre-identity gas-liquid schema"
                                     " (gas/dissolved) -- legacy record"
                                     " converted in memory; re-import"
                                     " recommended.\n";
                    g.gas = legacyKeys ? e->lookupWord("gas")
                                       : e->lookupWord("gasSpecies");
                    if (e->found("vapourDimerisation"))
                    {
                        auto vd = e->subDict("vapourDimerisation");
                        //  ONE parse (thermo/VapourAssociation.H) shared with
                        //  the component's liquid-to-datum bridge.
                        const auto dm = vapourAssociation::dimerisationFrom(vd);
                        g.hasDimer  = true;
                        g.dimLogK25 = dm.logK25;
                        g.dimDH     = dm.dH;
                        g.dimSource = dm.source;
                    }
                    const std::string dissolved = legacyKeys
                        ? e->lookupWord("dissolved")
                        : e->lookupWord("dissolvedSpecies");
                    g.species = dissolved;
                    for (const auto& rec : records)
                        if (rec->lookupWordOrDefault("ion", "") == dissolved)
                        { g.species = rec->lookupWord("species"); break; }
                    //  IDENTITY HAS ONE HOME (F2): a species promoted to its
                    //  own species/<id>.dat no longer carries `ion` inline in
                    //  its reaction record, so the gas alias resolves through
                    //  the identity file's own `formula` (species/CO2aq.dat
                    //  says formula "CO2") -- the same one-home route the
                    //  z-lookup below already follows.  The reduced-identity
                    //  rule, one field later: a fact moved to its one home
                    //  must still reach every reader that read the old copy.
                    if (g.species == dissolved)
                        for (const auto& rec : records)
                        {
                            const std::string sp =
                                rec->lookupWordOrDefault("species", "");
                            if (sp.empty() || rec->found("ion")) continue;
                            if (DictPtr idr = rawSpeciesRecord(sp))
                                if (idr->lookupWordOrDefault("formula", "")
                                        == dissolved
                                    && static_cast<int>(idr->
                                        lookupScalarOrDefault("charge", 1.0))
                                        == 0)
                                { g.species = sp; break; }
                        }
                    g.logK25  = e->lookupScalar("logK25");
                    g.hasDH   = e->found("dH");
                    if (g.hasDH) g.dH = e->lookupScalar("dH");
                    g.dHmark  = readDHMark(e);
                    g.kt      = readKT(e);
                    g.source  = e->lookupWordOrDefault("source", "undeclared");
                    gases_.push_back(std::move(g));
                }
            }
            for (auto& g : setNet.gases) gases_.push_back(std::move(g));   // C715 E4-0d
        }
    }

    //  The activity model's parameter set and its solids (null: the tree).
    const SetSolids* const own = activity_->setSolids();
    {
        // The mineral kind is now per-file under standards/chemistry/mineralSolubility/
        // (the monolith electrolyte/minerals.dat is gone).  Dual leg, mirroring the
        // pitzer/mixing migrations: case-local constant/electrolyte/minerals.dat list
        // read WHOLE (overlay XOR, eclipses standard) ELSE a sorted *.dat directory
        // listing -- the DIRECTORY is the authoritative set (no index, arity-1 safe).
        // Each per-file's top-level dict IS one mineral record (same readMasters/readKT).
        std::vector<DictPtr> records;
        const fs::path cl = caseElectrolytePath("minerals.dat");
        const bool caseLocal = !cl.empty();
        if (caseLocal)
        {
            auto d = Dictionary::fromFile(cl.string());
            for (const auto& e : d->lookupDictList("minerals")) records.push_back(e);
        }
        else
        {
            // The legacy per-kind home is RETIRED (Phase D): minerals now live as
            // solidPhases in standards/components/ (scanned below).  Read the legacy
            // chemistry/mineralSolubility/ dir ONLY if it still exists -- absent is
            // fine (the components/ scan provides the catalogue).
            const fs::path dir = fs::path(Database::currentRoot())
                               / "standards" / "chemistry" / "mineralSolubility";
            if (fs::exists(dir))
            {
                std::vector<fs::path> files;
                for (const auto& f : fs::directory_iterator(dir))
                    if (f.path().extension() == ".dat") files.push_back(f.path());
                std::sort(files.begin(), files.end());
                for (const auto& f : files)
                    records.push_back(Dictionary::fromFile(f.string()));
            }
        }
        for (const auto& e : records)
        {
            MineralEntry m;
            m.mineral = e->lookupWord("mineral");
            m.formula = e->lookupWordOrDefault("formula", "");
            m.masters = readMasters(e);
            m.nuWater = e->lookupScalarOrDefault("nuWater", 0.0);
            m.logK25  = e->lookupScalar("logK25");
            m.hasDH   = e->found("dH");
            if (m.hasDH) m.dH = e->lookupScalar("dH");
            m.dHmark  = readDHMark(e);
            m.kt      = readKT(e);
            m.source  = e->lookupWordOrDefault("source", "undeclared");
            refuseUnlessChargeBalanced("speciation: mineral dissolution",
                                       m.mineral, m.masters, 0.0, reactions_);
            minerals_.push_back(std::move(m));
        }
        // UNIFIED substance files: a component in standards/components/ may declare
        // solidPhases{}, each concrete phase being a mineral (dissolution reaction +
        // equilibrium Ksp).  Scan them alongside the legacy mineralSolubility/ home.
        if (!caseLocal)
        {
            // ONE resolver (sealing redesign): the components sweep keeps the
            // component doctrine -- unsealed, the catalogue is the set (the
            // per-file case overlay is applied below); sealed / legacy
            // snapshot, the case's own components dir is the set.
            const fs::path cdir = Choupo::records::componentsScanDir();
            if (!cdir.empty() && fs::exists(cdir))
            {
                std::vector<fs::path> cfiles;
                //  The catalogue's solids are named by its index; a case's own
                //  folder holds a handful of records and is read whole.
                if (cdir == fs::path(Database::currentRoot()) / "standards" / "components"
                    && !componentIndex(Database::currentRoot()).empty())
                {
                    for (const auto& r : componentIndex(Database::currentRoot()))
                        if (r.carries("solidPhases")) cfiles.push_back(cdir / (r.name + ".dat"));
                }
                else
                    for (const auto& f : fs::directory_iterator(cdir))
                        if (f.path().extension() == ".dat") cfiles.push_back(f.path());
                std::sort(cfiles.begin(), cfiles.end());
                for (const auto& f : cfiles)
                {
                    // UNIFIED overlay (roadmap Phase A): the ONE shared entry point
                    // deep-merges a case-local `overlayOf` partial over the standard.
                    auto rc = Database::applyCaseOverlay(
                        f.stem().string(), Dictionary::fromFile(f.string()), f.string());
                    auto d = rc.dict;
                    if (thermoAnnounce() && !rc.overlaidPaths.empty())
                    {
                        std::cerr << "[overlay] " << f.stem().string()
                                  << ": deep-merge of " << rc.overlaidPaths.size()
                                  << " leaf(s) from caseOverlay " << rc.overlayFile
                                  << " (all other values from standard " << rc.baseFile
                                  << "):";
                        for (const auto& pth : rc.overlaidPaths) std::cerr << " " << pth;
                        std::cerr << "\n";
                    }
                    if (!d->found("solidPhases")) continue;
                    auto sps = d->subDict("solidPhases");
                    for (const auto& phase : sps->keys())
                    {
                        auto ph = sps->subDict(phase);
                        //  A phase with no `equilibrium` is IDENTITY ONLY
                        //  (low-T D3: a hydrate whose constant only a parameter
                        //  set holds): a mineral only under a set that owns
                        //  it, so a default run never sees it.
                        const bool setOwns = own && own->solid(phase);
                        if (!ph->found("equilibrium") && !setOwns) continue;
                        const DictPtr rxn = ph->found("dissolutionReaction")
                            ? ph->subDict("dissolutionReaction") : ph;
                        MineralEntry m;
                        m.mineral = phase;
                        m.formula = d->lookupWordOrDefault("formula", "");
                        m.masters = readMasters(rxn);
                        m.nuWater = rxn->lookupScalarOrDefault("nuWater", 0.0);
                        if (ph->found("equilibrium"))
                        {
                            auto eq = ph->subDict("equilibrium");
                            m.logK25  = eq->lookupScalar("logK25");
                            m.hasDH   = eq->found("dH");
                            if (m.hasDH) m.dH = eq->lookupScalar("dH");
                            m.kt      = readKT(eq);
                            m.source  = eq->lookupWordOrDefault("source", "undeclared");
                        }
                        else
                        {
                            m.source       = "identity only";
                            m.identityOnly = true;   // its constant: the set's (below)
                        }
                        m.sameSolidAs =
                            ph->lookupWordOrDefault("sameSolidAs", "");
                        refuseUnlessChargeBalanced(
                            "speciation: mineral dissolution",
                            m.mineral, m.masters, 0.0, reactions_);
                        minerals_.push_back(std::move(m));
                    }
                }
            }
        }
        //  ONE SOLID, ONE CONSTANT PER RUN (C697).  A phase declaring
        //  `sameSolidAs <solid>;` is a second solubility constant of the same
        //  solid, valid only with the parameter set it was fitted with.  The
        //  set says which it owns: the pair record of the phase's two ions
        //  names it in `solidPhases ( ... );`.  Named -> the solid takes that
        //  constant (K, dH, K(T), source); not named (Davies has no pair
        //  records) -> the solid keeps the catalogue's.  Either way the run
        //  prints ONE saturation index for the solid, under the solid's name.
        for (const auto& v : minerals_)
        {
            //  Any number of masters (low-T D3: before, a phase without
            //  exactly two was skipped in silence): every ordered pair of its
            //  masters is asked whether its record names the phase.
            if (v.sameSolidAs.empty() || v.masters.size() < 2) continue;
            std::string pair;
            for (std::size_t i = 0; i < v.masters.size() && pair.empty(); ++i)
                for (std::size_t j = 0; j < v.masters.size() && pair.empty(); ++j)
                {
                    if (i == j) continue;
                    const std::string& a = v.masters[i].first;
                    const std::string& b = v.masters[j].first;
                    const auto pc = activity_->pairComplexes(a, b);
                    if (std::find(pc.solidPhases.begin(), pc.solidPhases.end(),
                                  v.mineral) != pc.solidPhases.end())
                        pair = a + "-" + b;
                }
            if (pair.empty()) continue;
            MineralEntry* base = nullptr;
            for (auto& m : minerals_)
                if (m.mineral == v.sameSolidAs) { base = &m; break; }
            if (!base)
                throw std::runtime_error("speciation: solid phase '" + v.mineral
                    + "' declares sameSolidAs " + v.sameSolidAs
                    + " but no solid phase of that name is in the catalogue.");
            if (base->masters != v.masters || base->nuWater != v.nuWater)
                throw std::runtime_error("speciation: solid phase '" + v.mineral
                    + "' declares sameSolidAs " + v.sameSolidAs
                    + " but its dissolution reaction differs -- it is not"
                      " the same solid.");
            SetConstant sc;
            sc.solid = base->mineral;  sc.phase = v.mineral;  sc.pair = pair;
            sc.logK = v.logK25;        sc.logKcatalogue = base->logK25;
            for (const auto& mm : v.masters) sc.masters.push_back(mm.first);
            setConstants_.push_back(std::move(sc));
            base->logK25 = v.logK25;   base->hasDH  = v.hasDH;
            base->dH     = v.dH;       base->dHmark = v.dHmark;
            base->kt     = v.kt;       base->source = v.source;
            base->constantOf = v.mineral;
        }
        //  A SET OWNS ITS SOLIDS' CONSTANTS (low-T D3; one rule for every
        //  activity model, SetSolids.H).  The model answers setSolids().  Null:
        //  it reads the catalogue tree, and nothing below runs.  Else every
        //  solid of the set's solids.dat, whatever its number of masters, takes
        //  the set's constant: keyed by the catalogue's phase name or by an
        //  alias (the set's own name, starkeyite for leonhardite).  The
        //  stoichiometry stays the catalogue component's.  A set solid with no
        //  catalogue phase has no stoichiometry and refuses.  A CLOSED set is
        //  closed over solids: a catalogue solid it does not own, and every
        //  one when it declares no solids.dat, leaves the run (said once): no
        //  catalogue constant is priced against its liquid.
        for (const auto& m : minerals_)
            for (const auto& mm : m.masters) dissolutionMasters_.insert(mm.first);
        if (own)
        {
            std::set<std::string> found;
            for (auto& m : minerals_)
            {
                const SetSolid* ss = own->solid(m.mineral);
                if (!ss || !m.sameSolidAs.empty()) continue;
                if (!found.insert(ss->name).second)
                    throw std::runtime_error("speciation: " + own->label()
                        + " solid '" + ss->name + "' matches two"
                          " catalogue phases (by name and by alias); one solid, one"
                          " constant -- remove the alias or the duplicate phase.");
                SetConstant sc;
                sc.solid = m.mineral;   sc.phase = ss->name;
                sc.set   = own->label();
                sc.alias = (ss->name != m.mineral) ? ss->name : std::string();
                if (sc.alias.empty())
                    for (const auto& al : ss->aliases)
                        sc.alias += (sc.alias.empty() ? "" : ", ") + al;
                sc.logKcatalogue = m.logK25;
                sc.catalogueHad  = !m.identityOnly;
                for (const auto& mm : m.masters) sc.masters.push_back(mm.first);
                m.hasDH = false;  m.dH = 0.0;  m.dHmark = DatumMark{};
                m.kt    = KTcorrection{};
                setSolidToAnalytic(*own, *ss, m.masters, m.nuWater, m.kt, m.logK25);
                sc.form = ss->form;
                m.source     = own->label() + " solids.dat"
                             + (ss->source.empty() ? "" : ": " + ss->source);
                m.constantOf = own->set;
                sc.logK      = m.logK25;
                setConstants_.push_back(std::move(sc));
            }
            for (const auto& [k, ss] : own->solids)
                if (!found.count(k))
                    throw std::runtime_error("speciation: " + own->label()
                        + " owns the solid '" + k + "', but no"
                          " catalogue component has a solid phase of that name or of"
                          " its aliases -- the set holds the constant, the component"
                          " holds the stoichiometry (an identity-only record:"
                          " formula and `dissolutionReaction`, no `equilibrium`).");
            if (own->closed)
            {
                std::vector<MineralEntry> kept;
                for (auto& m : minerals_)
                {
                    if (own->solid(m.mineral) && m.sameSolidAs.empty())
                    {
                        kept.push_back(std::move(m));
                        continue;
                    }
                    bool inside = m.sameSolidAs.empty();
                    for (const auto& mm : m.masters)
                        if (!own->admitsIon(mm.first)) { inside = false; break; }
                    if (inside) setExcludedSolids_.push_back(m.mineral);
                    else        ++setExcludedForeign_;
                }
                minerals_ = std::move(kept);
            }
        }
        if (caseLocal && thermoAnnounce())
            std::cerr << "[overlay] minerals: case-local " << cl.string()
                      << " ECLIPSES the standard catalogue (taken whole, "
                      << minerals_.size() << " minerals)\n";
    }
}

// Out-of-line dtor: activity_ is a shared_ptr to the forward-declared
// AqueousActivity, so the destructor must live where the type is complete.
SpeciationSolver::~SpeciationSolver() = default;

std::vector<ExchangeReaction> SpeciationSolver::loadExchangeNetwork() const
{
    // Same nearest-wins-WHOLE rule as speciation.dat: a case-local exchange.dat
    // ECLIPSES the standard one entirely (a half-reaction network is one
    // coherent model -- half-merged selectivities are not a model).
    // The exchange kind is now per-file under standards/chemistry/ (recordType ionExchangeEquilibrium) 
    // (the monolith electrolyte/exchange.dat is gone).  Dual leg, mirroring the
    // mineral migration: case-local constant/electrolyte/exchange.dat list read
    // WHOLE (overlay XOR -- a half-reaction network is one coherent model) else a
    // sorted *.dat directory listing of chemistry/ (recordType ionExchangeEquilibrium) .
    std::vector<DictPtr> records;
    const fs::path cl = caseElectrolytePath("exchange.dat");
    if (!cl.empty())
    {
        auto d = Dictionary::fromFile(cl.string());
        for (const auto& e : d->lookupDictList("exchange")) records.push_back(e);
    }
    else
    {
        // ONE resolver (sealing redesign): the same merged chemistry/ scan as
        // the speciation network (local over standards; sealed local-only).
        const auto files = Choupo::records::scanRecordDir("chemistry");
        if (files.empty())
            throw std::runtime_error(
                "exchange: no case-local exchange.dat and no standards "
                "chemistry/ (recordType ionExchangeEquilibrium) -- generate it "
                "(USGS PHREEQC EXCHANGE_SPECIES, "
                "public domain) or copy a softener tutorial's snapshot into this case.");
        for (const auto& f : files)
        {
            auto rec = Dictionary::fromFile(f.string());
            if (rec->lookupWordOrDefault("recordType", "")
                != "ionExchangeEquilibrium") continue;
            records.push_back(std::move(rec));
        }
    }
    std::vector<ExchangeReaction> net;
    for (const auto& e : records)
    {
        ExchangeReaction r;
        r.species   = e->lookupWord("species");
        r.reference = e->lookupWordOrDefault("reference", "false") == "true";
        // exactly two legs: one { ion ...; } (the binding cation) + one
        // { site X; nu z; } (the conserved-capacity leg).  The site leg is the
        // NEW kind that flags "consumes exchange capacity".
        bool haveIon = false, haveSite = false;
        for (const auto& m : e->lookupDictList("masters"))
        {
            if (m->found("ion"))
            {
                if (haveIon)
                    throw std::runtime_error("exchange: species '" + r.species
                        + "' has more than one { ion ...; } leg (a half-reaction "
                          "binds exactly one aqueous cation)");
                r.ion = m->lookupWord("ion");
                haveIon = true;
            }
            else if (m->found("site"))
            {
                r.nuSite = m->lookupScalar("nu");
                haveSite = true;
            }
            else
                throw std::runtime_error("exchange: species '" + r.species
                    + "' has a leg that is neither { ion ...; } nor { site X; "
                      "nu n; }");
        }
        if (!haveIon || !haveSite)
            throw std::runtime_error("exchange: species '" + r.species
                + "' needs one { ion ...; } leg AND one { site X; nu n; } leg");
        r.logK25 = e->lookupScalar("logK25");
        r.hasDH  = e->found("dH");
        if (r.hasDH) r.dH = e->lookupScalar("dH");
        r.source = e->lookupWordOrDefault("source", "undeclared");
        net.push_back(std::move(r));
    }
    if (!cl.empty() && thermoAnnounce())
        std::cerr << "[overlay] exchange: case-local " << cl.string()
                  << " ECLIPSES the standard catalogue (network taken whole, "
                  << net.size() << " half-reactions)\n";
    return net;
}

std::string SpeciationSolver::whyNotPriced(const std::string& mineral) const
{
    const SetSolids* own = activity_->setSolids();
    if (!own || !own->closed || own->solid(mineral)) return {};
    return own->whyNotPriced(mineral);
}

double SpeciationSolver::mineralMW(const std::string& mineral) const
{
    const MineralEntry* me = nullptr;
    for (const auto& m : minerals_) if (m.mineral == mineral) { me = &m; break; }
    if (!me)
        throw std::runtime_error("mineralMW: '" + mineral + "' not in minerals.dat");
    double mw = me->nuWater * 18.015;
    for (const auto& [ion, nu] : me->masters)
    {
        if (ion == solvent_.lyonium) { mw += nu * 1.008; continue; }
        // A master is an aqueous species, charged or not (H4SiO4 is neutral):
        // weigh it through the generic lookup, never the ion-only one.
        const double m = aqueousSpeciesMW(ion);
        if (m <= 0.0)
            throw std::runtime_error("mineralMW: master species '" + ion + "' (in " + mineral
                + ") has no MW in its species record (species/<name>.dat) -- add `MW { value <g/mol>; unit g/mol; }` to it");
        mw += nu * m;
    }
    return mw;
}

double SpeciationSolver::mineralLogK_T(const std::string& mineral, double T,
                                       bool& hasEntry) const
{
    const MineralEntry* me = nullptr;
    for (const auto& m : minerals_) if (m.mineral == mineral) { me = &m; break; }
    if (!me) { hasEntry = false; return 0.0; }
    hasEntry = true;
    if (me->hasDH && !me->kt.hasAnalytic && T != 298.15)
        electrolyte::announceEstimatedReactionEnthalpy(
            me->mineral, me->dHmark.origin, me->dHmark.method);
    return logK_T(me->logK25, me->hasDH, me->dH, me->kt, T);
}

double SpeciationSolver::chargeOf(const std::string& master) const
{
    auto it = masterCharge_.find(master);
    if (it != masterCharge_.end()) return it->second;
    auto ion = findAqueousSpecies(master);
    if (!ion)
        throw std::runtime_error("speciation: master ion '" + master
            + "' has no model-species record (case constant/species/<name>.dat"
              " / ions.dat overlay / standards species/<name>.dat).");
    const double z = ion->lookupScalar("z");
    masterCharge_[master] = z;
    return z;
}

std::vector<std::string> SpeciationSolver::setSolventComponents(const std::string& set)
{
    const std::string dir = "parameters/eNRTL/" + set;
    const fs::path sp = records::resolveRecord(dir + "/set.dat");
    if (sp.empty() || !fs::exists(sp))
        throw std::runtime_error("speciation: set '" + set + "' -- " + dir
                                 + "/set.dat not found.");
    return Dictionary::fromFile(sp.string())->lookupWordList("solvents");
}

std::string SpeciationSolver::formulaOfSpecies(const std::string& species)
{
    if (species == "H") return "H+";
    if (species == "H2O") return "H2O";
    DictPtr r = rawSpeciesRecord(species);
    if (!r || !r->found("formula")) return "";
    return r->lookupWord("formula");
}

double SpeciationSolver::oxygenOfSpecies(const std::string& species)
{
    return oxygenOf(species);
}

void SpeciationSolver::setSolventDensity(const std::string& solvent,
                                         std::function<double(double)> rho)
{
    solventDensity_[solvent] = rho;
    activity_->setSolventDensity(solvent, std::move(rho));
}

// ---- the three small model functions (each one teachable line) --------------

double SpeciationSolver::daviesA(double T)
{
    // 0.51 at 25 C (log10 base; = 3 A_phi / ln 10 with A_phi = 0.3915), scaled
    // in T by the same eps_w(T)/rho_w(T) factor as the Pitzer/eNRTL kernels.
    return 0.51 * SolventProperties::debyeHuckelFactor(T);
}

double SpeciationSolver::logK_T(double logK25, bool hasDH, double dH_Jmol, double T)
{
    if (!hasDH || T == 298.15) return logK25;
    // van't Hoff, dH constant: log10 K(T) = log10 K(25C) + dH/(R ln10) (1/T25 - 1/T)
    constexpr double ln10 = 2.302585092994046;
    return logK25 + dH_Jmol / (constant::R * ln10) * (1.0 / 298.15 - 1.0 / T);
}

double SpeciationSolver::analyticLogK(const std::array<double,6>& a, double T)
{
    // PHREEQC analytic log_k(T):  A1 + A2 T + A3/T + A4 log10 T + A5/T^2 + A6 T^2
    return a[0] + a[1] * T + a[2] / T + a[3] * std::log10(T)
         + a[4] / (T * T) + a[5] * T * T;
}

double SpeciationSolver::logK_T(double logK25, bool hasDH, double dH_Jmol,
                                const KTcorrection& kt, double T)
{
    // Priority analytic > dH > flat, ALL anchored on logK25.
    if (kt.hasAnalytic)
    {
        if (T == 298.15) return logK25;          // byte-stable at 25 C by design
        // anchored correction: the absolute offset of the published fit cancels,
        // so logK(298.15) == logK25 EXACTLY (even if the fit does not reproduce
        // logK25 perfectly); only the analytic T-SHAPE is borrowed.
        double v = logK25 + (analyticLogK(kt.a, T) - analyticLogK(kt.a, 298.15));
        if (kt.extraLog10) v += kt.extraLog10(T) - kt.extraLog10(298.15);
        return v;
    }
    return logK_T(logK25, hasDH, dH_Jmol, T);    // dH path (unchanged) or flat
}

double SpeciationSolver::dH_T(bool hasDH, double dH_Jmol,
                              const KTcorrection& kt, double T)
{
    if (kt.hasAnalytic)
    {
        constexpr double ln10 = 2.302585092994046;
        const auto& a = kt.a;
        double dadT = a[1] - a[2] / (T * T) + a[3] / (T * ln10)
                    - 2.0 * a[4] / (T * T * T) + 2.0 * a[5] * T;
        //  the set-reference term: central difference, h = 1e-3 K (a smooth
        //  ln gamma^inf(T); truncation ~1e-9 of the term)
        if (kt.extraLog10)
            dadT += (kt.extraLog10(T + 1.0e-3) - kt.extraLog10(T - 1.0e-3)) / 2.0e-3;
        return constant::R * T * T * ln10 * dadT;
    }
    return hasDH ? dH_Jmol : 0.0;
}

// ---- solve -------------------------------------------------------------------

// ---------------------------------------------------------------------------
//  Work counters of solve() (C695), printed once at exit when the environment
//  carries CHOUPO_SPEC_STATS: calls, how many were seeded, gamma passes,
//  Newton steps, and where the wall time went (set-up of the network, the
//  fixed point, the activity model inside it, the report tail).  Counters
//  only: they read the clock and never touch a number of the solve.
// ---------------------------------------------------------------------------
namespace {
struct SpecStats
{
    bool   on = std::getenv("CHOUPO_SPEC_STATS") != nullptr;
    long   calls = 0, seeded = 0, gamma = 0, newton = 0, evals = 0;
    double tSetup = 0, tSolve = 0, tTail = 0, tActivity = 0;
    static double now()
    {
        return std::chrono::duration<double>(
            std::chrono::steady_clock::now().time_since_epoch()).count();
    }
    ~SpecStats()
    {
        if (!on || calls == 0) return;
        std::fprintf(stderr,
            "[specStats] calls %ld  seeded %ld  gammaPasses %ld (%.2f/call)"
            "  newtonSteps %ld (%.2f/call)  activityEvals %ld\n"
            "[specStats] seconds: setup %.3f  fixedPoint %.3f  tail %.3f"
            "  (activity model inside all three: %.3f)\n",
            calls, seeded, gamma, double(gamma) / calls, newton,
            double(newton) / calls, evals, tSetup, tSolve, tTail, tActivity);
    }
};
SpecStats specStats;
} // namespace

SpeciationResult SpeciationSolver::solve(const SpeciationInput& in, int verbosity) const
{
    const double tStat0 = specStats.on ? SpecStats::now() : 0.0;
    // Manipulator hygiene: this function prints with setprecision/fixed --
    // restore the caller's stream state on every exit path (the structured
    // JSON emitter downstream must not inherit our formatting).
    struct CoutGuard
    {
        std::ios state{nullptr};
        CoutGuard()  { state.copyfmt(std::cout); }
        ~CoutGuard() { std::cout.copyfmt(state); }
    } coutGuard;

    SpeciationResult out;
    out.restrictedNetwork = restricted_;         // D-R1 label: the result says
    out.restrictionReason = restrictionReason_;  // it ran on a reduced model
    const double T      = in.T;
    const bool   solveH = in.solvePH;            // H+ an unknown, electroneutrality closes
    const double a_H = std::pow(10.0, -in.pH);   // used only when pH is GIVEN

    // The aqueous per-ion gamma model (default Davies).  `A` is the model's
    // Debye-Huckel slope at T (Davies: 0.51*debyeHuckelFactor(T) -- byte-identical
    // to the old daviesA(T)).  `gammaZ(z)` (defined below, once the live ionic
    // strength I exists) returns gamma_i at the CURRENT I so every call site sees
    // the same value the inline Davies formula gave.
    const double A   = activity_->evaluate(IonState{}, T).A;
    out.A = A;

    // K(T) with the full priority (analytic > dH > flat), CLASSIFYING each entry
    // into the right announce-bucket and flagging any analytic used beyond its
    // fitted range (no silent extrapolation).  At 25 C every path returns logK25
    // and NO bucket is touched (the off-25 guard) -- so the run is byte-identical
    // at 298.15 K BY CONSTRUCTION (every existing golden lives there).
    const bool offT = std::fabs(T - 298.15) > 0.01;
    //  ES-01: a dH whose record marks it as not measured is announced where
    //  the van 't Hoff term is applied -- the same condition logK_T applies it
    //  under (dH present, no analytic, T other than 298.15 K) -- so a run at
    //  exactly 25 C, which never moves log K with it, says nothing.
    auto kT = [&](const std::string& name, double logK25, bool hasDH, double dH,
                  const KTcorrection& kt, const DatumMark* mark,
                  const std::string& record) -> double
    {
        if (mark && hasDH && !kt.hasAnalytic && T != 298.15)
            electrolyte::announceEstimatedReactionEnthalpy(
                record.empty() ? name : record, mark->origin, mark->method);
        const double v = logK_T(logK25, hasDH, dH, kt, T);
        if (!offT) return v;                     // at 25 C: classify nothing
        if (kt.hasAnalytic)
        {
            out.analyticK.push_back(name);
            if (kt.hasRange)
            {
                const double TC = T - 273.15;
                if (TC < kt.Tlo_C - 1e-9 || TC > kt.Thi_C + 1e-9)
                {
                    out.extrapolated.push_back(name);
                    //  C715 E4-0d: a SET's windows reach the user at every
                    //  verbosity (design 5); the tree path is unchanged.
                    if (!set_.empty())
                    {
                        std::ostringstream w;
                        w << "set " << set_ << ": " << (record.empty() ? name : record)
                          << " evaluated at " << std::fixed << std::setprecision(1) << TC
                          << " C, beyond its window " << kt.Tlo_C << "-" << kt.Thi_C
                          << " C (Austgen 1989 Table I) -- extrapolated";
                        AdvisoryLog::instance().add("model", "warning", "speciation", w.str());
                    }
                }
            }
        }
        else if (hasDH) out.vantHoffK.push_back(name);
        else            out.flatK.push_back(name);
        return v;
    };

    // -- unknown masters: the totals with something in them --------------------
    std::vector<std::string> mast;        // names (std::map order: deterministic)
    std::vector<double>      mtot, mz;    // totals + charges
    for (const auto& [id, tot] : in.totals)
    {
        const std::string& name = id.key;   // typed boundary -> internal key
        if (tot <= 0.0)
        {
            if (verbosity >= 2)
                std::cout << "  speciation: master '" << name
                          << "' total <= 0 -- excluded\n";
            continue;
        }
        mast.push_back(name);
        mtot.push_back(tot);
        mz.push_back(chargeOf(name));
    }
    const std::size_t n = mast.size();
    // -- cation exchange: ONE extra master (the free site X-) + the bound
    //    half-reaction species, ALL gated on a non-empty exchange spec.  X- is
    //    a pseudo-master: it joins the ln-unknowns and gets a CEC capacity
    //    balance (an EQUALITY, NOT the mineral active-set complementarity), but
    //    it is EXCLUDED from I / a_w / electroneutrality (it lives on the resin,
    //    not in the aqueous phase) and its activity is the equivalent fraction
    //    beta_X = m_X/CEC, never Davies.  Empty spec => doExchange false =>
    //    every branch below is skipped => byte-identical to the no-exchange path.
    const bool   doExchange = !in.exchange.empty();
    const double CEC        = in.exchange.CEC;        // [eq/kg water]
    const std::size_t nUnk = n + (solveH ? 1 : 0)     // +1: ln m_H
                               + (doExchange ? 1 : 0); // +1: ln m_X (free site)
    const std::size_t iH   = n;                        // index of the H+ unknown
    const std::size_t iX   = n + (solveH ? 1 : 0);     // index of the free-site X-
    auto masterIndex = [&](const std::string& name) -> int
    {
        for (std::size_t j = 0; j < n; ++j) if (mast[j] == name) return int(j);
        return -1;
    };

    // -- resin INITIAL LOADING: a softener resin ships / is regenerated in a
    //    fixed ionic `form` (Na), so it starts holding CEC equivalents of that
    //    ion.  The conserved total of the form ion = FEED aqueous + CEC; the
    //    excess over what stays bound is RELEASED to the water eq-for-eq (the
    //    salt penalty).  We augment the form-ion mole balance and remember the
    //    pristine feed total so the ledger can report aqueous before -> after.
    std::vector<double> mtotFeed = mtot;               // pristine feed (reporting)
    int formIdx = -1;
    if (doExchange && !in.exchange.form.empty())
    {
        formIdx = masterIndex(in.exchange.form);
        if (formIdx < 0)
            throw std::runtime_error("exchange: resin form ion '"
                + in.exchange.form + "' is not in the water analysis totals -- a "
                "resin regenerated in the " + in.exchange.form + " form releases "
                + in.exchange.form + ", so the analysis must carry a "
                + in.exchange.form + " total (even if small)");
        const double zForm = std::fabs(mz[std::size_t(formIdx)]);
        mtot[std::size_t(formIdx)] += CEC / zForm;     // eq -> mol of the form ion
    }

    // -- feed charge imbalance, ANNOUNCED before solving (solve-pH mode) --------
    //    The input analysis is rarely perfectly balanced; the solved pH ABSORBS
    //    whatever imbalance the lab sheet carries.  PHREEQC percent-error
    //    convention: 200 |S+ - S-| / (S+ + S-)  over the master totals
    //    (equivalents; H/OH are not part of a water analysis).  A master whose
    //    total is PINNED by the atmosphere is NOT analysis -- it is an initial
    //    guess (its mole balance is replaced by the Henry pin), so it stays
    //    OUT of the imbalance sums (announced).
    std::vector<bool> pinnedGuess(n, false);
    for (const auto& [gasName, pAtm] : in.atmosphere)
    {
        (void)pAtm;
        const GasEntry* gas = nullptr;
        for (const auto& g : gases_) if (g.gas == gasName) { gas = &g; break; }
        if (!gas) continue;                    // unknown gas: refused below
        int j = masterIndex(gas->species);
        if (j < 0)
            for (const auto& r : reactions_)
                if (r.species == gas->species)
                {
                    for (const auto& [ion, nu] : r.masters)
                    {
                        (void)nu;
                        if (ion != solvent_.lyonium && masterIndex(ion) >= 0)
                            j = masterIndex(ion);
                    }
                    break;
                }
        if (j >= 0) pinnedGuess[std::size_t(j)] = true;
    }
    if (solveH && in.stoichiometricTotals)
    {
        // Stoichiometric totals (the ReactiveVLE bridge's component-derived
        // ones, or an op's declared `totalsBasis stoichiometric;`): the feed
        // is neutral molecules, so charge balance holds by construction and
        // the water-analysis imbalance convention (which excludes H/OH) would
        // fabricate an imbalance out of the conjugate base.  Not an error to
        // absorb -- the electroneutrality equation IS the weak-acid/base pH.
        if (verbosity >= 3)
            std::cout << "  speciation: totals are stoichiometric"
                         " (neutral-molecule feeds on the master basis) -- the"
                         " water-analysis charge imbalance check does not"
                         " apply\n";
    }
    else if (solveH)
    {
        double sumPos = 0.0, sumNeg = 0.0;            // [eq/kg water]
        std::string pinnedNote;
        for (std::size_t j = 0; j < n; ++j)
        {
            if (pinnedGuess[j])
            {
                if (mz[j] != 0.0) pinnedNote += " " + mast[j];
                continue;
            }
            (mz[j] > 0.0 ? sumPos : sumNeg) += std::fabs(mz[j]) * mtot[j];
        }
        if (sumPos + sumNeg > 0.0)
        {
            out.imbalancePct =
                200.0 * std::fabs(sumPos - sumNeg) / (sumPos + sumNeg);
            if (verbosity >= 2)
                std::cout << "  speciation: feed charge imbalance "
                          << std::fixed << std::setprecision(2)
                          << out.imbalancePct << "% (S+ = " << std::scientific
                          << std::setprecision(4) << sumPos << ", S- = " << sumNeg
                          << " eq/kg; PHREEQC convention 200|S+ - S-|/(S+ + S-))"
                             " -- the SOLVED pH absorbs this analysis error"
                          << (pinnedNote.empty() ? "" :
                              "\n  (pinned-by-atmosphere guesses excluded:"
                              + pinnedNote + ")")
                          << "\n" << std::defaultfloat;
            if (out.imbalancePct > 5.0 && pinnedNote.empty())
            {
                std::ostringstream msg;
                msg << "feed charge imbalance " << std::fixed
                    << std::setprecision(1) << out.imbalancePct
                    << "% is above ~5% -- the analysis is inconsistent and the "
                       "SOLVED pH is NOT trustworthy (it absorbs the lab error); "
                       "re-check the reported totals";
                if (AdvisoryLog::instance().add("model", "warning", "speciation",
                                                msg.str())
                    && verbosity >= 1)
                    std::cout << "  [advisory] " << msg.str() << "\n";
            }
            else if (out.imbalancePct > 5.0)
            {
                //  A CHARGED master left the sums because the atmosphere pin
                //  replaced its balance -- the remainder's imbalance is then
                //  NOT evidence of lab error: the pinned family's dissolved
                //  charge is an open-system OUTCOME that supplies the
                //  counter-ions (pb82_calcite_open_co2: a perfectly balanced
                //  Ca(HCO3)2 seed read as "200% imbalanced, pH NOT
                //  trustworthy" because its only anion was the pinned
                //  carbonate).  A false distrust label is as wrong as false
                //  trust, so this branch INFORMS instead of warning.
                std::ostringstream msg;
                msg << "feed imbalance check not applicable: the charged "
                       "master(s)" << pinnedNote << " are pinned by the "
                       "atmosphere, so their dissolved charge is an "
                       "open-system outcome, not analysis -- the remainder's "
                    << std::fixed << std::setprecision(1) << out.imbalancePct
                    << "% is expected, and the solved pH stands on "
                       "electroneutrality as usual";
                if (AdvisoryLog::instance().add("model", "info", "speciation",
                                                msg.str())
                    && verbosity >= 2)
                    std::cout << "  [advisory] " << msg.str() << "\n";
            }
        }
    }

    // -- active reactions: every master present (or the fixed H) ---------------
    // An Active is an aqueous complex (rxn != nullptr) OR a bound exchange
    // species (isExch true, rxn nullptr).  An exchange species reuses the SAME
    // mass-action / Jacobian machinery: its idx carries (Me_master, 1) and
    // (X_master, z), its activity is its EQUIVALENT FRACTION (gamma forced to 1,
    // the CEC constant folded into logK at build time so speciesM returns m_sX),
    // and it is EXCLUDED from I / a_w / electroneutrality (it lives on the resin).
    struct Active
    {
        const SpeciationReaction* rxn = nullptr;   // nullptr for exchange species
        std::vector<std::pair<int, double>> idx;  // (master index, nu), excl. H
        double nuH = 0.0;                          // stoichiometry on the fixed H+
        double logK = 0.0;                         // at the run T (CEC folded if exch)
        double m = 0.0, gamma = 1.0;
        // exchange-species fields (isExch == true):
        bool        isExch = false;
        std::string exchName;                      // NaX, CaX2, ... (display)
        std::string exchIon;                       // the aqueous cation it binds
        int         exchIonIdx = -1;               // its master index
        double      nuSite = 0.0;                  // z = sites consumed
        // rxn-or-exchange uniform accessors (an exchange species has charge 0
        // for the aqueous balances -- it is NOT in the aqueous phase):
        double      z()       const { return isExch ? 0.0 : rxn->z; }
        double      nuWater() const { return isExch ? 0.0 : rxn->nuWater; }
        const std::string& species() const { return isExch ? exchName : rxn->species; }
    };
    std::vector<Active> act;
    //  ACTIVATION TRACE (2026-07-27): the closure assembles the system from
    //  what the case fed -- so it must show its work, or the assembly is
    //  magic.  For every curated reaction we record whether it entered the
    //  problem and WHY: which master species made it reachable, or which one
    //  was missing.  A reaction is never in the problem because the catalogue
    //  happens to hold it; only because a path exists from this feed.
    struct Trace { std::string species, why; bool on; };
    std::vector<Trace> trace;
    for (const auto& r : reactions_)
    {
        Active a; a.rxn = &r;
        bool ok = true;
        std::string need, missing;
        for (const auto& [ion, nu] : r.masters)
        {
            if (ion == solvent_.lyonium) { a.nuH += nu; continue; }
            const int j = masterIndex(ion);
            if (j < 0) { ok = false; missing = ion; break; } // master absent: off
            need += (need.empty() ? "" : " + ") + ion;
            a.idx.emplace_back(j, nu);
        }
        if (!ok)
        {
            //  A NON-MASTER MEMBER DECLARED AS A TOTAL (2026-12-13).  A
            //  reaction switched off because ITS master is absent, whose
            //  PRODUCT species the case declared as a master of its own, is
            //  a family member declared on the wrong name: `CO3 0.3;` with no
            //  HCO3 left CO3 an inert master -- no carbonate chemistry, pH 7,
            //  exit 0, and the "one name, two quantities" refusal below never
            //  fired because this very reaction was off.  Refuse by name.
            //  The inverse-record pattern (H2Tart declared, Tart-formation on
            //  from it) is NOT this: there a record from the declared species
            //  back to the missing master exists, so the declared name is the
            //  family's master.
            if (masterIndex(r.species) >= 0)
            {
                bool inverse = false;
                for (const auto& q : reactions_)
                    if (q.species == missing)
                        for (const auto& [qion, qnu] : q.masters)
                            if (qion == r.species) inverse = true;
                if (!inverse)
                    throw std::runtime_error("speciation: '" + r.species
                        + "' is DECLARED in totals as a master, but it is a"
                        " computed member of the '" + missing + "' family"
                        " (curated reaction " + r.species + " from "
                        + missing + "), and '" + missing + "' is not in this"
                        " system -- the chemistry for '" + r.species
                        + "' is OFF, so it would be carried inert (no"
                        " equilibrium, no pH effect).  Declare the total on"
                        " the family's master '" + missing + "' instead (with"
                        " `totalsBasis stoichiometric;` the amount is the"
                        " family total) and drop the '" + r.species
                        + "' entry; its amount is then a solved outcome.");
            }
            trace.push_back({r.species,
                "master '" + missing + "' not present in this system", false});
            continue;
        }
        //  ONE NAME MAY NOT BE TWO QUANTITIES.  A species the active network
        //  COMPUTES (this reaction is reachable) that is ALSO a declared
        //  master would put two rows with one name in the answer: the
        //  master's own closed inventory (which conserves whatever the totals
        //  entry guessed) beside the network's solved value.  Every reader
        //  then gets whichever row comes first -- the 2026-08-23 LLM
        //  benchmark's case D published its authored CO2aq GUESS as the
        //  m_CO2aq diagnostic this way, at exit 0, beside a CSV holding both.
        //  The tartaric pattern shows the honest resolution already exists:
        //  curate the INVERSE record and the reachability closure picks one
        //  direction (declare H2Tart and Tart-formation activates while
        //  H2Tart-formation stays off).  So a live collision is refused with
        //  both remedies, never carried in silence.
        if (masterIndex(r.species) >= 0)
            throw std::runtime_error("speciation: '" + r.species + "' is"
                " DECLARED in totals (a master with its own conserved"
                " inventory) AND is computed by the active network ("
                + r.species + " from " + (need.empty() ? "the solvent" : need)
                + ") -- one name, two different quantities.  If the totals"
                " entry meant the FAMILY total, declare it on the family's"
                " master (" + (need.empty() ? "see the formation record" : need)
                + ") and drop the '" + r.species + "' entry -- its amount is"
                " a solved outcome.  If this species' inventory is genuinely"
                " independent here, curate the inverse formation record so"
                " the network direction matches the declared basis (the"
                " H2Tart/Tart pattern).");
        // solve-pH mode: H+ is unknown number iH -- fold its stoichiometry
        // into the idx machinery so the mass action / Jacobian see it like
        // any other unknown (a.nuH stays authoritative for the given-pH path).
        if (solveH && a.nuH != 0.0) a.idx.emplace_back(int(iH), a.nuH);
        a.logK = kT(r.species, r.logK25, r.hasDH, r.dH, r.kt, &r.dHmark, r.record);
        {
            std::ostringstream w;
            w << "reachable from " << (need.empty() ? "the solvent" : need)
              << (r.nuWater != 0.0 ? " + H2O" : "")
              << ";  log K(T) = " << std::setprecision(5) << a.logK
              << " (25 C: " << r.logK25
              << (r.kt.hasAnalytic ? ", analytic" : (r.hasDH ? ", van't Hoff"
                                                             : ", FLAT in T"))
              << ")";
            trace.push_back({r.species, w.str(), true});
        }
        act.push_back(std::move(a));
    }
    //  D-R1 rule 3: every ADMITTED record must be reachable from this feed's
    //  masters.  A restriction that admits an unreachable record restricts
    //  nothing on that name -- a false claim about the model, refused (the
    //  author either mis-spelt the record or the feed changed under the
    //  declaration).
    if (restricted_)
        for (const auto& t : trace)
            if (!t.on)
                throw std::runtime_error("speciation: networkScope restricted"
                    " admits '" + t.species + "' but it is unreachable from"
                    " this feed (" + t.why + ").  An admitted record the"
                    " closure can never activate is a false claim about the"
                    " model -- drop it from `network ( ... )` or fix the"
                    " analysis.");
    if (verbosity >= 2 && in.announceClosure && restricted_)
        std::cout << "  [chemistry] RESTRICTED network (networkScope"
                     " restricted): " << reactions_.size()
                  << " admitted record(s), the reachable curated closure is"
                     " deliberately NOT used.\n  [chemistry]   reason: "
                  << restrictionReason_ << "\n";
    //  C697: say which reachable complexes stay off because the parameter
    //  set already holds their association, and which pair records could not
    //  answer the question.
    if (verbosity >= 2 && in.announceClosure)
    {
        std::string off;
        for (const auto& vc : virialCarried_)
        {
            bool here = true;
            for (const auto& m : vc.masters)
                if (m != solvent_.lyonium && masterIndex(m) < 0) { here = false; break; }
            if (here)
                off += (off.empty() ? "" : ", ") + vc.species
                     + " (" + vc.pair + ")";
        }
        if (!off.empty())
            std::cout << "  [chemistry] not activated, the association is"
                         " in the " << activityName_ << " pair coefficients"
                         " (the pair record names the complexes its fit"
                         " assumed): " << off << "\n";
        if (pitzerSet_ && pitzerSet_->complexesDeclared)
        {
            std::cout << "  [chemistry] Pitzer set " << pitzerSet_->name
                      << " owns its network (`complexes ( ... );` in set.dat): ";
            if (pitzerSet_->complexes.empty())
                std::cout << "no complex is formed, every association is in its"
                             " virial terms";
            else
                for (std::size_t i = 0; i < pitzerSet_->complexes.size(); ++i)
                    std::cout << (i ? ", " : "the complexes it names: ")
                              << pitzerSet_->complexes[i];
            std::cout << "; trace ions admitted with zero terms:";
            for (const std::string& t : { solvent_.lyonium, solvent_.lyate })
                if (pitzerSet_->admitsIon(t)) std::cout << " " << t;
            std::cout << "\n";
            if (!setDroppedComplexes_.empty())
            {
                std::cout << "  [chemistry] not formed under " << pitzerSet_->name
                          << " (network records the set does not name):";
                for (std::size_t i = 0; i < setDroppedComplexes_.size(); ++i)
                    std::cout << (i ? ", " : " ") << setDroppedComplexes_[i];
                std::cout << "\n";
            }
        }
        if (const SetSolids* own = activity_->setSolids(); own && own->closed
            && (!setExcludedSolids_.empty() || setExcludedForeign_ > 0))
        {
            std::cout << "  [chemistry] " << own->label()
                      << " is closed over solids: "
                      << (own->declared ? "a catalogue solid it does not own"
                                                : "it declares no solids.dat, so a"
                                                  " catalogue solid")
                      << " is not priced against its liquid";
            if (!setExcludedSolids_.empty())
            {
                std::cout << "; within its ions:";
                for (std::size_t i = 0; i < setExcludedSolids_.size(); ++i)
                    std::cout << (i ? ", " : " ") << setExcludedSolids_[i];
            }
            std::cout << " (" << setExcludedForeign_
                      << " other catalogue solid(s) carry an ion foreign to the set)\n";
        }
        std::string unpressed;      // solids whose pressure term is carried only
        for (const auto& sc : setConstants_)
        {
            bool here = true;
            for (const auto& m : sc.masters)
                if (masterIndex(m) < 0) { here = false; break; }
            if (!here) continue;
            if (!sc.set.empty())
            {
                std::ostringstream os;
                os << std::fixed << std::setprecision(4)
                   << "  [chemistry] SI_" << sc.solid << " is on the constant of the "
                   << sc.set
                   << (sc.alias.empty() ? std::string()
                                        : " (the set's name: " + sc.alias + ")")
                   << ": log K(25 C) " << sc.logK
                   << (sc.form == "formationProperties"
                           ? ", from the formation G, H and Cp(T) of its solids.dat; "
                           : sc.form == "phreeqcAnalytic"
                           ? ", the printed six-term log10 K(T) of its solids.dat; "
                           : ", eq 32 through toner32ToAnalytic; ");
                const SetSolid* ss = activity_->setSolids()->solid(sc.solid);
                if (ss && (ss->alpha != 0.0 || ss->beta != 0.0))
                    unpressed += (unpressed.empty() ? "" : ", ") + sc.solid;
                if (sc.catalogueHad)
                    os << "not the catalogue's " << sc.logKcatalogue << ".\n";
                else
                    os << "the catalogue holds its identity only.\n";
                std::cout << os.str();
                continue;
            }
            std::ostringstream os;
            os << std::fixed << std::setprecision(4)
               << "  [chemistry] SI_" << sc.solid << " is on the constant"
                  " fitted with the " << activityName_ << " " << sc.pair
               << " coefficients: log K(25 C) " << sc.logK << " (phase "
               << sc.phase << "), not the catalogue's " << sc.logKcatalogue
               << " (the pair record names the solid phases of its set).\n";
            std::cout << os.str();
        }
        if (!unpressed.empty())
            std::cout << "  [chemistry] every solubility constant is at 1 bar: the"
                         " pressure terms (alpha, beta) the set prints for " << unpressed
                      << " are carried and NOT applied, the speciation has no"
                         " pressure.\n";
        for (const auto& p : undeclaredPairs_)
            std::cout << "  [chemistry] pair record " << p << " declares no"
                         " `complexes ( ... );` -- the network's complexes of"
                         " this pair stay active beside its coefficients"
                         " (the association may be counted twice); add the"
                         " declaration or re-import the record.\n";
    }
    if (verbosity >= 2 && in.announceClosure && !trace.empty())
    {
        std::size_t on = 0;
        for (const auto& t : trace) if (t.on) ++on;
        std::cout << "  [chemistry] closure over the curated network: "
                  << on << " equilibria activated, "
                  << (trace.size() - on) << " unreachable from this feed\n";
        for (const auto& t : trace)
            if (t.on)
                std::cout << "  [chemistry]   " << t.species << ": "
                          << t.why << "\n";
        if (verbosity >= 4)
            for (const auto& t : trace)
                if (!t.on)
                    std::cout << "  [chemistry]   (off) " << t.species << ": "
                              << t.why << "\n";
    }

    // -- exchange species: Me(z+) + z X- = MeX, Gaines-Thomas equivalent
    //    fraction.  Mass action  beta_MeX = K * a_Me * beta_X^z  with
    //    beta_MeX = z*m_sX/CEC, a_Me = gamma_Me*m_Me, beta_X = m_X/CEC.  Taking
    //    logs and solving for ln m_sX:
    //       ln m_sX = ln10*logK + ln(gamma_Me) + x_Me + z*x_X
    //               + [ ln(CEC/z) - z*ln(CEC) ]   <- the CEC CONSTANT, folded
    //    so speciesM (which computes logK*ln10 - ln(gamma=1) + sum nu*(lnG+x))
    //    returns m_sX exactly when idx = {(Me,1),(X,z)} and the constant is
    //    folded into the effective logK.  gamma is forced to 1 (the bound
    //    species is NOT a Davies ion).  An exchange species whose binding cation
    //    is ABSENT from the analysis is skipped (no master to bind).
    constexpr double ln10c = 2.302585092994046;
    if (doExchange)
    {
        for (const auto& xr : in.exchange.network)
        {
            const int j = masterIndex(xr.ion);
            if (j < 0) continue;                  // its cation is absent: off
            Active a;
            a.isExch     = true;
            a.exchName   = xr.species;
            a.exchIon    = xr.ion;
            a.exchIonIdx = j;
            a.nuSite     = xr.nuSite;
            a.idx.emplace_back(j, 1.0);           // Me leg (gamma_Me*m_Me)
            a.idx.emplace_back(int(iX), xr.nuSite); // X leg (z * x_X)
            // exchange half-reactions carry no analytic in phreeqc.dat (the dH /
            // flat path is unchanged); pass an empty KTcorrection.
            const double lk = kT(xr.species, xr.logK25, xr.hasDH, xr.dH,
                                 KTcorrection{}, nullptr, std::string());
            // fold the CEC constant into logK (as a ln10-scaled equivalent):
            //   effective logK*ln10 = ln10*lk + ln(CEC/z) - z*ln(CEC)
            a.logK = lk + (std::log(CEC / xr.nuSite) - xr.nuSite * std::log(CEC)) / ln10c;
            act.push_back(std::move(a));
        }
    }

    // -- PitzerHMW per-run oracle (Codex seal-audit 2026-07-18): the single-
    //    salt reduction MUST equal the closed PitzerSingleSalt kernel -- but
    //    only for the pairs THIS state can form (masters + active computed
    //    species + H/OH).  An NaCl run depends on Na-Cl, never on the other
    //    54 catalogue binaries; the FULL sweep is the dedicated validation
    //    case's job (verifyGlobal).  Run ONCE per solver (static-free: cheap,
    //    a handful of pairs).  REFUSE on failure -- never loosen.
    std::set<std::string> stateIons(mast.begin(), mast.end());
    stateIons.insert(solvent_.lyonium); stateIons.insert(solvent_.lyate);
    for (const auto& a : act)
        stateIons.insert(a.isExch ? a.exchName : a.rxn->species);
    //  ONCE per solver AND per ion set (C695): the check is a pure function of
    //  the set (it runs at 298.15 K on the records' parameters, prints nothing
    //  at verbosity 0), so a set that passed is remembered.  Before, every
    //  call repeated it: two thirds of the time of a membrane march that
    //  speciates at each node (swro01: 8.5 ms of 13 ms per call).  A fit's
    //  trial theta / psi cannot move it: a single-salt solution has no pair of
    //  like-sign ions for a mixing term to act on.
    if (activityName_ == "pitzerHMW"
        && pitzerVerified_.find(stateIons) == pitzerVerified_.end())
    {
        const double dev = PitzerHMW::verify(0, &stateIons, pitzerSet_.get());
        if (!(dev < 1.0e-9))
            throw std::runtime_error("speciation: PitzerHMW self-check FAILED "
                "(single-salt reduction vs PitzerSingleSalt, max rel deviation"
                " of gamma_pm and phi, "
                + std::to_string(dev) + " > 1e-9) -- the multi-ion summation has "
                "a bug; fix the index/sum, do not loosen the tolerance");
        pitzerVerified_.insert(stateIons);
    }

    // -- OPEN-system gas pins: per listed gas, resolve the GasEntry, the pinned
    //    dissolved species, and the master row whose mole balance the pin
    //    REPLACES.  Two shapes: (a) computed species with exactly one non-H
    //    master (CO2aq -> the HCO3 row); (b) the dissolved species IS a master
    //    itself (inert neutrals O2aq / N2aq: its own row).  pinOfRow[j] >= 0
    //    marks row j as pinned everywhere downstream (residual, Jacobian,
    //    mineral-sink columns, exhaustion guard).
    struct GasPin
    {
        const GasEntry* gas = nullptr;
        double p     = 0.0;                 // partial pressure [atm]
        int    row   = -1;                  // master row the pin replaces
        int    actIdx = -1;                 // act index when species is computed
        double logKT = 0.0;                 // Henry logK at the run T
    };
    std::vector<GasPin> pins;
    std::vector<int> pinOfRow(n, -1);       // master row -> pins index (or -1)
    for (const auto& [gasName, p] : in.atmosphere)
    {
        if (p <= 0.0)
            throw std::runtime_error("speciation: atmosphere partial pressure "
                "of " + gasName + " must be > 0");
        GasPin pin; pin.p = p;
        for (const auto& g : gases_) if (g.gas == gasName) { pin.gas = &g; break; }
        if (!pin.gas)
        {
            std::ostringstream avail;
            for (const auto& g : gases_) avail << " " << g.gas;
            throw std::runtime_error("speciation: `atmosphere { " + gasName
                + " ... }` given but the gas catalogue in use has no entry for "
                + gasName + ".  Available:" + avail.str()
                + "\n(standards tier: data/standards/chemistry/ (recordType gasLiquidEquilibrium) , "
                "USGS PHREEQC PHASES, public domain)");
        }
        // A dissolution spanning several aqueous legs at once (H2S(g) =
        // H+ + HS-: no neutral H2Saq species curated yet) cannot pin ONE
        // species -- refuse as a NAMED GAP, never pin approximately.
        if (pin.gas->species.find(' ') != std::string::npos)
            throw std::runtime_error("speciation: " + gasName + "(g) dissolves "
                "into several aqueous legs at once (" + pin.gas->species
                + ") -- the Henry pin needs ONE dissolved species.  Curate the "
                "single neutral dissolved species first (a named gap).");
        // (a) computed species: pin the unique non-H master of its formation
        for (std::size_t s = 0; s < act.size(); ++s)
            if (act[s].species() == pin.gas->species) { pin.actIdx = int(s); break; }
        if (pin.actIdx >= 0)
        {
            int nonH = 0;
            for (const auto& [j, nu] : act[std::size_t(pin.actIdx)].idx)
                if (j < int(n)) { pin.row = j; ++nonH; (void)nu; }
            if (nonH != 1)
                throw std::runtime_error("speciation: the gas pin needs exactly "
                    "one non-H master in the formation of '" + pin.gas->species
                    + "' (found " + std::to_string(nonH) + ") -- " + gasName
                    + "(g) dissolution spans several aqueous legs; curate the "
                    "single neutral dissolved species first (a named gap)");
        }
        else
        {
            // (b) the dissolved species is a master itself (inert neutral)
            pin.row = masterIndex(pin.gas->species);
            if (pin.row < 0)
            {
                //  THE REMEDY MUST NAME THE RIGHT KEY.  This message used to
                //  demand a totals entry for the SPECIES unconditionally --
                //  and when a formation record exists but its family master
                //  is absent (case D of the 2026-08-23 benchmark: open CO2
                //  with no HCO3 in the totals), obeying it plants exactly
                //  the master/computed-species collision the activation loop
                //  now refuses.  The species-entry remedy is right ONLY for
                //  an inert gas with no formation record (O2, N2); when a
                //  formation exists, the remedy is the family's master.
                std::string viaMasters;
                for (const auto& r : reactions_)
                    if (r.species == pin.gas->species)
                    {
                        for (const auto& [ion, nu] : r.masters)
                        { (void)nu; if (ion != solvent_.lyonium)
                              viaMasters += (viaMasters.empty()?"":" + ") + ion; }
                        break;
                    }
                if (!viaMasters.empty())
                    throw std::runtime_error("speciation: open-" + gasName
                        + " pins '" + pin.gas->species + "', which the"
                        " curated network COMPUTES from " + viaMasters
                        + " -- but that family's master is not in `totals`,"
                        " so the network is unreachable from this feed."
                        "  Add the master (e.g. `" + viaMasters
                        + " 1.0e-5 mol/kg;` -- tiny is fine, it is a solved"
                        " outcome) to activate it.  Do NOT add a '"
                        + pin.gas->species + "' entry instead: that declares"
                        " a second, independent inventory under the computed"
                        " species' own name, which is refused.");
                throw std::runtime_error("speciation: open-" + gasName
                    + " needs the pinned species '" + pin.gas->species
                    + "' active -- give a " + pin.gas->species + " entry in "
                    "`totals` (in an OPEN system it is only the initial "
                    "guess; the dissolved amount is a solved outcome)");
            }
        }
        if (pinOfRow[std::size_t(pin.row)] >= 0)
            throw std::runtime_error("speciation: atmosphere gases " + gasName
                + " and " + pins[std::size_t(pinOfRow[std::size_t(pin.row)])]
                  .gas->gas + " both pin the master '" + mast[std::size_t(pin.row)]
                + "' -- one master mole balance cannot serve two gas pins");
        pin.logKT = kT(gasName + "(g)", pin.gas->logK25, pin.gas->hasDH,
                       pin.gas->dH, pin.gas->kt,
                       &pin.gas->dHmark, pin.gas->gas);
        pinOfRow[std::size_t(pin.row)] = int(pins.size());
        pins.push_back(pin);
    }

    // -- ALLOWED minerals (the equilibrate set) --------------------------------
    //    Each allowed mineral becomes a candidate for the active set.  The
    //    augmented-Newton unknown is n_p [mol transferred to the solid per kg
    //    water], appended AFTER the ln-block as a RAW LINEAR coordinate (NOT a
    //    log): it must be able to reach and CROSS 0 -- the sign of n_p drives
    //    eviction (n_p < 0 = the phase wants to redissolve, so it leaves the
    //    active set).  This DELIBERATE mixed-space break (ln for molalities,
    //    raw for n_p) is the price of complementarity; the ln-damp cap below
    //    applies to the ln-block ONLY.
    struct Allowed
    {
        const MineralEntry* min = nullptr;
        // dissolution stoichiometry resolved onto the MASTER mole balances:
        // a mineral may reference a master ion directly OR a computed species
        // (which chains through mass action: d ln a_species/dx_k = nu_species,k).
        // nuPj[masterIndex] = net moles of that master RELEASED per mol
        // dissolved (so precipitation, n_p > 0, SINKS -nu_pj * n_p from the
        // master balance).  Built once, constant across passes.
        std::vector<double> nuPj;          // size n, the sink coefficients
        double nuH = 0.0;                   // net H+ released per mol dissolved
        double logK = 0.0;                  // at the run T
        bool   hasHleg = false;            // carbonate { ion H; nu -1; } leg present
        //  STRUCTURALLY IMPOSSIBLE on THIS stream: a formation leg needs a
        //  conserved quantity whose total inventory is exactly zero, so the
        //  mineral is dropped from the active set (announced) rather than
        //  refused.  `impossibleWhy` names the ion, for the announcement.
        bool        impossible = false;
        std::string impossibleWhy;
    };
    std::vector<Allowed> allowed;
    if (!in.equilibrate.empty() || !in.sinksFor.empty())
    {
        // map species name -> the Active reaction that computes it (for chaining
        // a mineral that references a computed species, e.g. CO3).
        auto activeForSpecies = [&](const std::string& nm) -> const Active*
        {
            for (const auto& a : act) if (a.species() == nm) return &a;
            return nullptr;
        };
        //  ONE resolution for both consumers (S2a): the internal equilibrate
        //  path below AND the report-only `sinksFor` provider surface the
        //  SolidEquilibriumService reads.  Two copies of this chaining would
        //  be two authorities on the transfer stoichiometry.
        auto resolveOne = [&](const std::string& nm) -> Allowed
        {
            const MineralEntry* me = nullptr;
            for (const auto& m : minerals_) if (m.mineral == nm) { me = &m; break; }
            if (!me)
            {
                if (const std::string why = whyNotPriced(nm); !why.empty())
                    throw std::runtime_error("equilibrate: " + why + ".");
                std::ostringstream avail;
                for (const auto& m : minerals_) avail << " " << m.mineral;
                throw std::runtime_error("equilibrate: mineral '" + nm
                    + "' is not in minerals.dat.  Available:" + avail.str());
            }
            Allowed al; al.min = me;
            al.nuPj.assign(n, 0.0);
            //  STRUCTURALLY IMPOSSIBLE IS NOT AN ERROR -- IT IS AN EMPTY SET.
            //  (Vítor's correction, 2026-08-09: distinguish PHYSICAL INVENTORY
            //  from NUMERICAL INITIALISATION.)  A mineral whose formation needs
            //  a conserved quantity of which the stream holds EXACTLY ZERO
            //  cannot form, at any temperature, by any path: it is removed from
            //  the active equilibrium problem, ANNOUNCED, and the solve
            //  proceeds on the rest.  Refusing instead made a declared mineral
            //  set unusable on any stream that legitimately lacks one of its
            //  ions -- flash19's vapour outlet carries no Ca, and calcite in
            //  the case's chemistry killed the whole speciation of a stream
            //  whose answer is simply "no calcite here".
            //
            //  ZERO INVENTORY, not "absent from the inlet": a species the
            //  stream could FORM from quantities it does hold stays an unknown
            //  (the seeding of such an unknown is the solver's business, and
            //  must never be a literal zero -- see the ln-domain unknowns
            //  below, which cannot represent one).
            al.impossible = false;
            for (const auto& [ion, nu] : me->masters)
            {
                if (ion == solvent_.lyonium) continue;
                (void)nu;
                const int j = masterIndex(ion);
                const bool noRoute = (j < 0 && !activeForSpecies(ion));
                const bool zeroTot = (j >= 0 && !(mtot[std::size_t(j)] > 0.0));
                if (noRoute || zeroTot)
                {
                    al.impossible = true;
                    al.impossibleWhy = ion;
                    break;
                }
            }
            if (al.impossible) return al;
            // distribute each formation leg onto the master balances
            auto addLeg = [&](const std::string& ion, double nu)
            {
                if (ion == solvent_.lyonium) { al.nuH += nu; if (nu < 0.0) al.hasHleg = true; return; }
                const int j = masterIndex(ion);
                if (j >= 0) { al.nuPj[std::size_t(j)] += nu; return; }
                // not a master: chain through the species that forms it
                const Active* sp = activeForSpecies(ion);
                for (const auto& [k, nuk] : sp->idx)
                {
                    if (std::size_t(k) == iH) { al.nuH += nu * nuk; continue; }
                    al.nuPj[std::size_t(k)] += nu * nuk;
                }
                if (!solveH) al.nuH += nu * sp->nuH;  // H folded into nuH (given-pH)
            };
            for (const auto& [ion, nu] : me->masters) addLeg(ion, nu);
            // classify-once: the form/extrapolation announce for minerals happens
            // in the final SI loop (which covers ALL minerals); here we only need
            // the value, so call the pure overload (no double-bucketing).
            al.logK = logK_T(me->logK25, me->hasDH, me->dH, me->kt, T);
            return al;
        };
        for (const auto& nm : in.equilibrate)
        {
            Allowed al = resolveOne(nm);
            if (al.impossible)
            {
                //  DIAGNOSTIC-VISIBLE, never silent: the case declared this
                //  mineral and the engine is telling the reader why it is not
                //  in the answer.  A dropped candidate is a CONCLUSION about
                //  the stream, not a defect in the declaration.
                if (verbosity >= 1)
                    std::cout << "  [solids] '" << nm << "' is structurally "
                                 "impossible on this stream: its formation "
                                 "needs " << al.impossibleWhy << ", whose "
                                 "total inventory here is exactly zero.  "
                                 "Removed from the active equilibrium set "
                                 "(the declaration stands; this stream simply "
                                 "cannot form it).\n";
                AdvisoryLog::instance().add(
                    "solids", "info", "mineral '" + nm + "'",
                    "structurally impossible on this stream (no "
                    + al.impossibleWhy + " inventory) -- removed from the "
                    "active equilibrium set, not refused");
                continue;
            }
            allowed.push_back(std::move(al));
        }
        //  The report-only surface: same resolution, master NAMES instead of
        //  indices, no Allowed pushed -- nothing downstream of here changes.
        for (const auto& nm : in.sinksFor)
        {
            const Allowed al = resolveOne(nm);
            //  The report-only surface reports what EXISTS: a structurally
            //  impossible mineral has no transfer stoichiometry to echo.
            if (al.impossible) continue;
            MineralSinks ms;
            ms.mineral = nm;
            ms.nuH     = al.nuH;
            ms.hasHleg = al.hasHleg;
            ms.logK    = al.logK;
            for (std::size_t j = 0; j < al.nuPj.size(); ++j)
                if (al.nuPj[j] != 0.0)
                    ms.masterNu.emplace_back(mast[j], al.nuPj[j]);
            out.sinks.push_back(std::move(ms));
        }
    }
    const bool doEquil = !allowed.empty();

    // -- the honest model header ------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << "  speciation: " << n << " master total(s) + pH ";
        if (solveH)
            std::cout << "SOLVED (H+ joins the unknowns; electroneutrality "
                         "sum z_i m_i = 0 closes the system), T = "
                      << std::fixed << std::setprecision(2) << T << " K\n";
        else
            std::cout << std::fixed << std::setprecision(2) << in.pH
                      << " (given), T = " << T << " K\n";
        for (const auto& pin : pins)
            std::cout << "  OPEN to " << pin.gas->gas << "(g): a("
                      << pin.gas->species << ") PINNED by Henry, "
                         "log10 a = log10 K_H(T) + log10 p = "
                      << std::setprecision(3) << pin.logKT << " + ("
                      << std::log10(pin.p) << ")  [p = " << std::scientific
                      << std::setprecision(3) << pin.p << " atm]\n"
                      << "  -- the " << mast[std::size_t(pin.row)]
                      << " mole balance is REPLACED by the pin: its total is "
                         "a solved OUTCOME (the `totals` entry = initial "
                         "guess only)\n" << std::fixed;
        // Display the active model with an initial capital (davies -> Davies).
        std::string actDisp = activityName_;
        if (!actDisp.empty()) actDisp[0] = char(std::toupper((unsigned char)actDisp[0]));
        if (activityName_ == "pitzerHMW")
            // A here is A_phi(T) (the molality-scale osmotic DH slope, 0.3915 at
            // 25 C), NOT the Davies log10 A.  binaries + ternary theta/psi +
            // E_theta higher-order electrostatic mixing (v2a).
        {
            std::cout << "  aqueous activity: Pitzer HMW (binaries + ternary "
                         "theta/psi + E_theta higher-order electrostatic "
                         "mixing) (A_phi = "
                      << std::setprecision(4) << A
                      << " at T) -- per-ion specific-interaction gamma; "
                         "a_w from the HMW osmotic coefficient phi(I) "
                         "(NOT phi = 1)\n" << std::defaultfloat;
            // The glass-box self-check echo: single-salt reduction vs the
            // closed kernel + the I -> 0 limiting law -- the CASE's pairs
            // only (the full-catalogue sweep is verifyGlobal's job).
            if (verbosity >= 3) PitzerHMW::verify(3, &stateIons, pitzerSet_.get());
        }
        else if (activityName_ == "edwardsPitzer")
            //  A THIRD branch, not the Davies default.  This banner used to be
            //  a two-way switch on pitzerHMW, so a new model inherited Davies'
            //  sentence -- and both of its halves were then FALSE: the "I ~ 0.5"
            //  band is Davies' own, not this model's, and the a_w claim was
            //  contradicted by the run's own number, because Edwards supplies
            //  an osmotic coefficient (Eq 10) and the solver uses it.
            //
            //  A banner keyed on one model and defaulting for the rest tells a
            //  student about a model that is not running.  Each model states
            //  its OWN scope, in its own words.
            std::cout << "  aqueous activity: Edwards et al. (1978) truncated "
                         "Pitzer expansion (A_phi = "
                      << std::setprecision(4) << A
                      << " at T) -- second-virial, extended to MOLECULAR "
                         "solutes (a neutral gets a real gamma, unlike Davies);"
                         " a_w from the Eq 10 osmotic coefficient (NOT phi = 1)."
                         "  One measured parameter family (Eq 14); the rest "
                         "ESTIMATED by Eqs 21-24, and the paper calls its own "
                         "tables preliminary\n"
                      << std::defaultfloat;
        //  (Until 2026-12-23 a branch here printed the banner of `bromley`,
        //  the per-ion engineering correlation, whose surface supplied its
        //  own osmotic coefficient.  That model and `meissner` were retired
        //  by the owner: on the same NaCl data they erred several times more
        //  than Pitzer and eNRTL in the osmotic coefficient and the heat of
        //  dilution, and neither is an excess-Gibbs function a heat of
        //  mixing can be derived from.  A case naming either never reaches
        //  this banner: AqueousActivity::New refuses it by name, with the
        //  sentence retiredActivityModelRefusal writes, before the solver
        //  exists.  Nothing falls back to Davies or to Pitzer in its place;
        //  git history keeps the branch.)
        else if (!set_.empty())
            //  C715 E4-0d: a set-owned model (eNRTL/<set>) works on the
            //  MOLE-FRACTION basis over TRUE water; its water activity is
            //  gamma_w x_w of that same surface, never Davies' phi = 1.
            std::cout << "  aqueous activity: " << activityName_
                      << " (mole-fraction basis; solvents on the pure-liquid"
                         " reference, solutes unsymmetric at infinite dilution"
                         " in water) -- "
                      << activity_->validityDomain().bannerPhrase()
                      << "; a_w = gamma_w x_w on TRUE water (NOT phi = 1)\n"
                      << std::defaultfloat;
        else
            //  The water activity is said from what the model supplies, not
            //  from its name: an extended UNIQUAC set gives its own osmotic
            //  coefficient and the solver uses it; Davies gives none.
            std::cout << "  aqueous activity: " << actDisp << " (A = "
                      << std::setprecision(4) << A
                      << ") -- " << activity_->validityDomain().bannerPhrase()
                      << (activity_->evaluate(IonState{}, T).osmotic
                          ? "; a_w from the model's own osmotic coefficient (NOT phi = 1)\n"
                          : "; a_w from phi = 1 (dilute approximation)\n")
                      << std::defaultfloat;
        if (doExchange)
        {
            // count the exchange species whose binding cation is present
            int nx = 0;
            for (const auto& a : act) if (a.isExch) ++nx;
            std::cout << "  CATION EXCHANGE (Gaines-Thomas, resin "
                      << in.exchange.resin << "): the SAME Newton you already "
                         "read -- masters + mass action + balances -- PLUS one "
                         "master (the free resin site X-), one balance (capacity "
                         "CEC = sum of equivalents on sites), and the "
                      << nx << " exchange half-reaction(s).\n"
                      << "    CEC = " << std::scientific << std::setprecision(4)
                      << CEC << " eq/kg water";
            if (!in.exchange.cecBasisNote.empty())
                std::cout << "  (" << in.exchange.cecBasisNote << ")";
            std::cout << std::defaultfloat << "\n"
                      << "    Watch divalent Ca2+ (logK 0.8, equivalent-fraction-"
                         "favoured) outcompete Na+: Ca leaves the water onto the "
                         "resin, Na released eq-for-eq.\n";
        }
        // (the K(T)-form announcement is emitted AFTER the SI loop, once minerals
        //  have been classified too -- see the unified banner near the end.)
    }

    // -- log-space Newton inside an ionic-strength fixed point -------------------
    const double tStat1 = specStats.on ? SpecStats::now() : 0.0;
    constexpr double ln10 = 2.302585092994046;
    std::vector<double> x(nUnk);               // x_j = ln m_j (positivity built in)
    //  THE SEED IS NUMERICS, NOT MATTER (Vítor's ruling 2, 2026-08-09).
    //  `x_j = ln(mtot_j)` is -inf for a master whose analytical total is
    //  exactly zero, and the Newton then starts outside the number line: every
    //  activity, every residual and the whole Jacobian come back NaN.  A
    //  declared-but-empty master is legal input (an analysis that lists Ca and
    //  measures none), and it must not poison the solve.
    //
    //  So an empty master gets a STRICTLY POSITIVE numerical start, and three
    //  things are true of it by construction: (1) it is an initial GUESS, not
    //  inventory -- the mole balance for that master still says total = 0, so
    //  the converged answer goes to zero and nothing is added to any element
    //  balance, inlet composition or reported stream; (2) it is ANNOUNCED, so
    //  the policy is diagnostic-visible rather than a silent composition
    //  floor; (3) it is far below any physical molality, so it cannot compete
    //  with a real one.  A species that is structurally impossible has already
    //  left the problem upstream (rule 1); this branch serves the ones that
    //  merely start empty.
    constexpr double emptyMasterSeed = 1.0e-30;    // mol/kg, numerical only
    for (std::size_t j = 0; j < n; ++j)
    {
        if (mtot[j] > 0.0) { x[j] = std::log(mtot[j]); continue; }
        x[j] = std::log(emptyMasterSeed);
        if (verbosity >= 2)
            std::cout << "  [seed] master '" << mast[j] << "' has a total of "
                         "exactly zero: the ln-unknown starts at "
                      << emptyMasterSeed << " mol/kg -- a NUMERICAL seed (ln 0 "
                         "is not a number), never inventory.  Its mole balance "
                         "still reads zero, so the answer returns to zero and "
                         "nothing enters the element balance or the stream.\n";
        AdvisoryLog::instance().add(
            "seed", "info", "master '" + mast[j] + "'",
            "declared with a total of exactly zero -- seeded at "
            + std::to_string(emptyMasterSeed) + " mol/kg for the ln-domain "
            "Newton (numerical initialisation, not material)");
    }
    if (solveH) x[iH] = std::log(1.0e-7);      // neutral-water start for the free H+
    // free-site start: assume the resin begins mostly empty of divalents so a
    // sizeable fraction of CEC is free X- (a robust, honest seed; the Newton
    // converges from a wide basin in ln-space).
    if (doExchange) x[iX] = std::log(0.5 * CEC);

    double I = 1.0e-7;                          // water self-ionisation floor
    for (std::size_t j = 0; j < n; ++j) I += 0.5 * mz[j] * mz[j] * mtot[j];

    double m_H = solveH ? 1.0e-7 : a_H;        // refreshed each gamma pass

    //  THE WARM START (C695).  A caller that solves a chain of neighbouring
    //  states (a membrane march, node after node; the trial fluxes of one
    //  node) hands the previous answer in `in.seed`, and the iterate starts
    //  there instead of at "every master free, neutral water, I of the
    //  totals": the free masters' ln m, the free H+, I, a_w, and the
    //  complexes' molalities the first activity freeze reads.  A START, as the
    //  empty-master seed above is one: the equations, the tolerances and the
    //  fixed point are untouched, so the answer is the same to the solver's
    //  own tolerance (1e-9 in I, 1e-12 in a_w), not bit for bit.  Taken only
    //  on the plain closed path (no solids, no exchanger, no atmosphere) and
    //  only when the seed carries every master of this state; refused
    //  otherwise, and a seeded pass that does not converge is repeated cold.
    const std::vector<double> xCold = x;
    const double              ICold = I, mHCold = m_H;
    bool seeded = false;
    if (in.seed && !doExchange && in.equilibrate.empty() && in.atmosphere.empty()
        && std::isfinite(in.seed->I) && in.seed->I > 0.0
        && std::isfinite(in.seed->aw) && in.seed->aw > 0.0)
    {
        std::vector<double> xs = x;
        bool whole = true;
        for (std::size_t j = 0; j < n && whole; ++j)
        {
            if (!(mtot[j] > 0.0)) continue;            // empty master: its own seed
            const SpeciesRow* r = in.seed->find(mast[j]);
            if (r && r->isMaster && std::isfinite(r->molality) && r->molality > 0.0)
                xs[j] = std::log(r->molality);
            else whole = false;
        }
        const SpeciesRow* rH = in.seed->find(solvent_.lyonium);
        if (solveH && !(rH && std::isfinite(rH->molality) && rH->molality > 0.0))
            whole = false;
        if (whole)
        {
            x = xs;
            if (solveH) { x[iH] = std::log(rH->molality); m_H = rH->molality; }
            I = in.seed->I;
            for (auto& a : act)
                if (const SpeciesRow* r = in.seed->find(a.species()))
                    if (!r->isMaster && std::isfinite(r->molality)) a.m = r->molality;
            seeded = true;
        }
    }
    double mSpeciesSum = 0.0;
    double aw = 1.0;                            // a_w iterated with I (phi = 1)
    if (seeded) aw = in.seed->aw;
    const int maxGamma = 60, maxNewton = 50;

    // ---- the aqueous activity FREEZE (one evaluate() per gamma pass) ----------
    // Davies reads only {I, T}; Pitzer (and any future per-ION model) reads the
    // WHOLE pass composition (every species name + molality + charge) because
    // ln gamma_i is a double sum over the other ions.  We build the full IonState
    // ONCE per freeze and call evaluate() once; the result carries gamma(z) (the
    // charge-only accessor) and, for per-ion models, gammaNamed(name, z).
    //
    // `freezeActivity(masterM)` builds the state from a master-molality accessor
    // (exp(xa[j]) inside the Newton, exp(x[j]) when reporting) + the live m_H +
    // the live aqueous-complex molalities (act[].m); exchange species are bound
    // (NOT aqueous), so they are excluded from the state exactly as they are
    // excluded from I / a_w.  At 25 C with Davies this returns the SAME gamma
    // closure as the old IonState{I,T} call (Davies ignores name/molality), so
    // the Davies path is byte-identical.
    //  C715 E4-0d: TRUE water for a model that asks (design 2.1 [S1-1]).
    const bool trueWater = activity_->wantsTrueWater();
    double rwLast = 1.0;
    if (trueWater)
    {
        if (!std::isfinite(in.apparentOxygen))
            throw std::runtime_error("speciation: the activity model " + activityName_
                + " is on TRUE water and needs the oxygen content of the apparent"
                  " material (SpeciationInput::apparentOxygen, mol O per kg apparent"
                  " water); the caller did not give it.");
        if (T > 373.15)
            AdvisoryLog::instance().add("model", "warning", "speciation",
                "set " + set_ + ": water's permittivity and density laws (Malmberg &"
                " Maryott; Kell) are evaluated above their 0-100 C window, inside the"
                " PDH and Born terms -- extrapolated");
    }
    auto freezeActivity = [&](const std::function<double(std::size_t)>& masterM)
        -> ActivityResult
    {
        IonState st; st.I = I; st.T = T;
        if (trueWater)
        {
            //  n_w,true = n_O(apparent) - sum_j m_j O_j over the non-water
            //  species; H+ carries no O (design 2.1).
            double nO = 0.0;
            for (std::size_t j = 0; j < n; ++j) nO += masterM(j) * oxygenOf(mast[j]);
            for (const auto& a : act)
                if (!a.isExch) nO += a.m * oxygenOf(a.species());
            const double nwTrue = in.apparentOxygen - nO;
            if (!(nwTrue > 0.0))
                throw std::runtime_error("speciation: the oxygen balance leaves no true"
                    " water (n_w,true = " + std::to_string(nwTrue) + " mol per kg apparent"
                    " water) -- the apparent material given is inconsistent.");
            st.waterRatio = nwTrue / (1000.0 / ENRTLActivity::Mw);
            rwLast = st.waterRatio;
        }
        for (std::size_t j = 0; j < n; ++j)
        {
            st.name.push_back(mast[j]);
            st.molality.push_back(masterM(j));
            st.charge.push_back(mz[j]);
        }
        st.name.push_back(solvent_.lyonium); st.molality.push_back(m_H); st.charge.push_back(1.0);
        for (const auto& a : act)
            if (!a.isExch)                              // bound exchanger: not aqueous
            {
                st.name.push_back(a.species());
                st.molality.push_back(a.m);
                st.charge.push_back(a.z());
            }
        if (!specStats.on) return activity_->evaluate(st, T);
        const double t = SpecStats::now();
        ActivityResult r = activity_->evaluate(st, T);
        specStats.tActivity += SpecStats::now() - t;
        ++specStats.evals;
        return r;
    };
    // gamma of a NAMED species from a frozen result: prefer the per-ion accessor
    // (Pitzer); fall back to the charge-only one (Davies leaves gammaNamed null,
    // so this is byte-identical to the old gammaZ(z)).
    auto gNamed = [](const ActivityResult& ar, const std::string& name, double z)
        -> double
    {
        return ar.gammaNamed ? ar.gammaNamed(name, z) : ar.gamma(z);
    };

    // n_p [mol/kg water] precipitated per ALLOWED mineral (raw linear, NOT log;
    // index = position in `allowed`).  Zero throughout when !doEquil -- the
    // phase-free path never reads it.
    std::vector<double> npVal(allowed.size(), 0.0);

    // SI of one allowed mineral at the current converged state (admission test):
    //   SI = sum nu*(ln gamma + x)/ln10 + nuWater*log10 a_w - logK(T)
    // built from the SAME activity table the species use (chained species
    // resolve through their mass action automatically, via out.find later; here
    // we recompute from the live iterate so the active-set loop can probe
    // inactive minerals before the table is assembled).
    auto speciesActivity = [&](const std::string& nm, const std::vector<double>& gMx,
                               double awx) -> double
    {
        if (nm == solvent_.lyonium)                                  // the H+ activity
            return solveH ? gMx[iH] * m_H : a_H;         // gMx[iH] is the frozen gamma_H
        const int j = masterIndex(nm);
        if (j >= 0) return gMx[std::size_t(j)] * std::exp(x[std::size_t(j)]);
        for (const auto& a : act)
            if (a.species() == nm)
            {
                double lg = a.logK * ln10 - std::log(a.gamma)
                          + a.nuWater() * std::log(awx);
                if (!solveH) lg += a.nuH * std::log(a_H);
                for (const auto& [k, nu] : a.idx)
                    lg += nu * (std::log(gMx[std::size_t(k)]) + x[std::size_t(k)]);
                return a.gamma * std::exp(lg);
            }
        return -1.0;
    };

    // ---- ONE fully-converged gamma-fixed-point + Newton solve for a given
    //      active mineral subset (indices into `allowed`).  Mutates x, I, aw,
    //      m_H, npVal[active].  Returns false if the I fixed point diverges.
    auto solvePass = [&](const std::vector<int>& activeMin) -> bool
    {
        const std::size_t nAct = activeMin.size();
        const std::size_t nA   = nUnk + nAct;          // + one n_p per active mineral
        // seed the n_p unknowns from the inherited / zero state
        std::vector<double> xa(nA);
        for (std::size_t j = 0; j < nUnk; ++j) xa[j] = x[j];
        for (std::size_t p = 0; p < nAct; ++p)
            xa[nUnk + p] = npVal[std::size_t(activeMin[p])];   // raw n_p

        bool converged = false;
        //  Oscillation guard state (see the guard at the loop tail): the I of
        //  TWO passes ago, and the substitution damping factor -- 1.0 (plain
        //  substitution, the historical behaviour) until a limit cycle is
        //  detected.  Per-solvePass locals: every active-set change starts
        //  undamped.
        double Ipp     = std::numeric_limits<double>::quiet_NaN();
        double lambdaI = 1.0;
        //  ANDERSON MIXING OF THE FREEZE STATE (C667 S0; see the tail of the
        //  loop).  The pass is a map u -> G(u) on the state the activity
        //  freeze reads, u = (ln m of the unknowns, n_p, the complexes'
        //  molalities, m_H, I, a_w).  The history below is kept from the
        //  first pass and READ only once the acceleration engages, so a
        //  sequence that plain substitution carries to the tolerance is
        //  untouched, bit for bit.
        constexpr std::size_t aaDepth = 3;
        bool   aaOn  = false;
        double resPrev = std::numeric_limits<double>::quiet_NaN();
        std::vector<std::vector<double>> aaG, aaR;      // G(u_k), r_k = G(u_k) - u_k
        auto packState = [&](double Ix, double awx)
        {
            std::vector<double> u(xa);
            for (const auto& a : act) u.push_back(a.m);
            u.push_back(m_H); u.push_back(Ix); u.push_back(awx);
            return u;
        };
        std::vector<double> gPrev;   // C715 E4-0d: last pass's gammas (true water)
        for (int g = 0; g < maxGamma && !converged; ++g)
        {
            out.gammaIters = g + 1;
            const std::vector<double> uIn = packState(I, aw);
            // aqueous gammas (and the phi = 1 water activity) frozen for this pass
            // -- ONE evaluate() over the whole pass composition (current xa).
            const ActivityResult ar =
                freezeActivity([&](std::size_t j){ return std::exp(xa[j]); });
            std::vector<double> gM(nUnk, 1.0);     // X-master (if any) keeps 1.0
            for (std::size_t j = 0; j < n; ++j) gM[j] = gNamed(ar, mast[j], mz[j]);
            // aqueous complexes: model gamma; bound exchange species: gamma = 1
            // (the equivalent-fraction convention, NOT an aqueous ion).
            for (auto& a : act) a.gamma = a.isExch ? 1.0 : gNamed(ar, a.species(), a.z());
            const double gH = gNamed(ar, solvent_.lyonium, 1.0);
            if (solveH) gM[iH] = gH;               // H+ is unknown number iH
            else        m_H   = a_H / gH;
            if (doExchange) gM[iX] = 1.0;          // beta_X = m_X/CEC (CEC folded)

            // species molalities at the current xa (mass action, all in logs;
            // a_w^nuWater enters the formation when the entry declares water).
            auto speciesM = [&](const Active& a) -> double
            {
                double lg = a.logK * ln10 - std::log(a.gamma)
                          + a.nuWater() * std::log(aw);
                if (!solveH) lg += a.nuH * std::log(a_H);
                for (const auto& [j, nu] : a.idx)
                    lg += nu * (std::log(gM[std::size_t(j)]) + xa[std::size_t(j)]);
                return std::exp(lg);
            };

            // inner Newton: master mole balances (+ the Henry pin replacing the
            // carbonate balance when OPEN, + electroneutrality when pH is solved,
            // + the mineral sink -sum nu_pj n_p and one SI = 0 row per active phase)
            int it = 0;
            for (; it < maxNewton; ++it)
            {
                for (auto& a : act) a.m = speciesM(a);
                sVector R(nA, 0.0);
                double worst = 0.0;
                for (std::size_t j = 0; j < n; ++j)
                {
                    if (pinOfRow[j] >= 0)
                    {
                        // Henry pin: ln a(dissolved) = ln( K_H(T) * p ).
                        // Computed species (CO2aq): a = m*gamma chains through
                        // mass action; master itself (O2aq): a = gamma_j * m_j.
                        const GasPin& pin = pins[std::size_t(pinOfRow[j])];
                        const double lnA = (pin.actIdx >= 0)
                            ? std::log(act[std::size_t(pin.actIdx)].m)
                              + std::log(act[std::size_t(pin.actIdx)].gamma)
                            : std::log(gM[j]) + xa[j];
                        R[j] = lnA - ln10 * (pin.logKT + std::log10(pin.p));
                        worst = std::max(worst, std::fabs(R[j]));
                        continue;
                    }
                    R[j] = mtot[j] - std::exp(xa[j]);
                    for (const auto& a : act)
                        for (const auto& [k, nu] : a.idx)
                            if (std::size_t(k) == j) R[j] -= nu * a.m;
                    // mineral sink: precipitating n_p mol REMOVES nu_pj * n_p
                    // (nuPj is the RELEASE coefficient on dissolution)
                    for (std::size_t p = 0; p < nAct; ++p)
                        R[j] -= allowed[std::size_t(activeMin[p])].nuPj[j] * xa[nUnk + p];
                    worst = std::max(worst, std::fabs(R[j]) / mtot[j]);
                }
                if (solveH)
                {
                    // ELECTRONEUTRALITY  sum z_i m_i = 0  over all AQUEOUS
                    // species -- masters, H+, OH- and every complex (theory
                    // guide, ch:speciation).  A precipitated solid is not one
                    // of them and removes NO net charge: the crystal is
                    // neutral, so its dissolution reaction is charge-balanced
                    // (calcite: sum_j z_j nu_pj + nu_pH = +2 -1 -1 = 0).
                    //
                    // The H+ a carbonate FREES on precipitation is therefore
                    // already in this row, delivered by the master balances:
                    // the sink pulls Ca(+2) and HCO3(-1) out in 1:1, and the
                    // only species that can restore the balance is H+.  Put
                    // formally, substituting the balances and using charge
                    // conservation of the formation reactions,
                    //     q = m_H + sum_s nu_sH m_s + sum_j z_j T_j
                    //             + sum_p nu_pH n_p,
                    // so q = 0 ALREADY moves the proton condition by nu_pH n_p.
                    // Adding nu_pH * n_p to q counts that proton TWICE -- it
                    // forced sum z_i m_i = +n_p (measured at exactly 1.00000 of
                    // the precipitated amount, 24 % of the total charge).
                    double q = std::exp(xa[iH]), qScale = std::exp(xa[iH]);
                    for (std::size_t j = 0; j < n; ++j)
                    {
                        q      += mz[j] * std::exp(xa[j]);
                        qScale += std::fabs(mz[j]) * std::exp(xa[j]);
                    }
                    for (const auto& a : act)
                    {
                        q      += a.z() * a.m;       // exchange species: z()=0
                        qScale += std::fabs(a.z()) * a.m;
                    }
                    R[iH] = q;
                    worst = std::max(worst, std::fabs(q) / qScale);
                }
                if (doExchange)
                {
                    // CEC CAPACITY balance (an EQUALITY, the shape of a master
                    // total).  A fixed exchanger is ALWAYS electroneutral: every
                    // site carries a cation -- there is no thermodynamically
                    // "empty" free site that competes.  The conserved capacity is
                    //   R_CEC = CEC - sum_s nuSite_s * m_sX = 0
                    // and x_X = ln m_X is the activity variable the mass actions
                    // solve FROM this fill constraint (it is the Lagrange-like
                    // unknown that makes the sites add up to CEC, not a populated
                    // species).  (Davies stays out: beta_X = m_X/CEC.)
                    double cap = 0.0;
                    for (const auto& a : act)
                        if (a.isExch) cap += a.nuSite * a.m;
                    R[iX] = CEC - cap;
                    worst = std::max(worst, std::fabs(R[iX]) / CEC);
                }
                // ln activity of any ion-or-species at the CURRENT iterate xa
                // (masters direct; computed species chain through mass action).
                auto lnActIter = [&](const std::string& nm) -> double
                {
                    if (nm == solvent_.lyonium)
                        return solveH ? std::log(gM[iH]) + xa[iH] : std::log(a_H);
                    const int j = masterIndex(nm);
                    if (j >= 0)
                        return std::log(gM[std::size_t(j)]) + xa[std::size_t(j)];
                    for (const auto& a : act)
                        if (a.species() == nm)
                            return std::log(a.gamma) + std::log(speciesM(a));
                    return 0.0;
                };
                // SI = 0 rows (one per active mineral); linear in x within a
                // gamma pass (the gas pin generalised).  R_p = sum nu*(ln gamma
                // + x) + nuWater*ln a_w - ln10*logK(T) over the formation legs.
                for (std::size_t p = 0; p < nAct; ++p)
                {
                    const Allowed& al = allowed[std::size_t(activeMin[p])];
                    double rp = al.min->nuWater * std::log(aw) - ln10 * al.logK;
                    for (const auto& [ion, nu] : al.min->masters)
                        rp += nu * lnActIter(ion);
                    R[nUnk + p] = rp;
                    worst = std::max(worst, std::fabs(rp));
                }
                if (verbosity >= 3)
                {
                    std::cout << "    speciation Newton " << g + 1 << "." << it
                              << ":  max|R|/total = " << std::scientific
                              << std::setprecision(3) << worst << std::defaultfloat;
                    // exchange selectivity ratio (the lesson made numeric):
                    //   beta(CaX2)/beta(NaX)^2 = K_Ca * a_Ca / a_Na^2
                    if (doExchange)
                    {
                        const Active *ca = nullptr, *na = nullptr;
                        for (const auto& a : act)
                            if      (a.isExch && a.exchName == "CaX2") ca = &a;
                            else if (a.isExch && a.exchName == "NaX")  na = &a;
                        if (ca && na && na->m > 0.0)
                        {
                            const double bCa = ca->nuSite * ca->m / CEC;
                            const double bNa = na->nuSite * na->m / CEC;
                            std::cout << "   beta(CaX2)/beta(NaX)^2 = "
                                      << std::scientific << std::setprecision(3)
                                      << bCa / (bNa * bNa) << std::defaultfloat
                                      << "  (Ca-favoured > 1 => Ca outcompetes Na)";
                        }
                    }
                    std::cout << "\n";
                }
                if (worst < 1.0e-12) break;

                // analytic Jacobian in (x = ln m, n_p raw):
                //   mole-balance rows   dR_j/dx_k = -d_jk m_j - sum nu_j nu_k m_s
                //                       dR_j/dn_p = -nu_pj  (constant)
                //   SI = 0 rows         dR_p/dx_k = sum nu_pk (over formation legs)
                //                       dR_p/dn_q = 0  (bordered saddle)
                std::vector<sVector> J(nA, sVector(nA, 0.0));
                for (std::size_t j = 0; j < n; ++j)
                    if (pinOfRow[j] < 0) J[j][j] = -std::exp(xa[j]);
                for (const auto& a : act)
                    for (const auto& [j, nuj] : a.idx)
                    {
                        if (std::size_t(j) >= n || pinOfRow[std::size_t(j)] >= 0)
                            continue;
                        for (const auto& [k, nuk] : a.idx)
                            J[std::size_t(j)][std::size_t(k)] -= nuj * nuk * a.m;
                    }
                // pin rows: d(ln a)/dx_k = nu over the computed species' legs
                // (gammas frozen per pass), or 1 on its own column when the
                // pinned species is the master itself.
                for (const auto& pin : pins)
                {
                    if (pin.actIdx >= 0)
                        for (const auto& [k, nu] : act[std::size_t(pin.actIdx)].idx)
                            J[std::size_t(pin.row)][std::size_t(k)] = nu;
                    else
                        J[std::size_t(pin.row)][std::size_t(pin.row)] = 1.0;
                }
                if (solveH)
                {
                    J[iH][iH] += std::exp(xa[iH]);                  // z_H = +1
                    for (std::size_t j = 0; j < n; ++j)
                        J[iH][j] += mz[j] * std::exp(xa[j]);
                    for (const auto& a : act)
                        for (const auto& [k, nu] : a.idx)
                            J[iH][std::size_t(k)] += a.z() * nu * a.m;
                }
                if (doExchange)
                {
                    // CEC capacity row  R_CEC = CEC - sum_s nuSite*m_sX.
                    //   dR_CEC/dx_X  = -sum_s nuSite * (d m_sX/dx_X)
                    //                = -sum_s nuSite^2 * m_sX
                    //   dR_CEC/dx_Me = -sum_{s binds Me} nuSite * m_sX
                    // (the X leg of an exchange species sits in a.idx as
                    //  (iX, nuSite), so d m_sX/dx_k = nu_k * m_sX as usual.)
                    for (const auto& a : act)
                        if (a.isExch)
                            for (const auto& [k, nu] : a.idx)
                                J[iX][std::size_t(k)] -= a.nuSite * nu * a.m;
                }
                // mineral-sink columns (dR_j/dn_p).  The electroneutrality row
                // has NO n_p column: it sums charge over the aqueous species
                // only, and those enter it through x, not through n_p.
                for (std::size_t p = 0; p < nAct; ++p)
                {
                    const Allowed& al = allowed[std::size_t(activeMin[p])];
                    for (std::size_t j = 0; j < n; ++j)
                        if (pinOfRow[j] < 0)
                            J[j][nUnk + p] = -al.nuPj[j];
                }
                // SI = 0 rows: d/dx_k = sum over formation legs of nu * (the
                // species' d ln a/dx_k = nu_species,k for masters/chained spec)
                for (std::size_t p = 0; p < nAct; ++p)
                {
                    const Allowed& al = allowed[std::size_t(activeMin[p])];
                    for (std::size_t k = 0; k < n; ++k)
                        J[nUnk + p][k] = al.nuPj[k];          // d(sum nu ln a)/dx_k
                    if (solveH) J[nUnk + p][iH] = al.nuH;     // H+ leg derivative
                }

                sVector mR(nA);
                for (std::size_t j = 0; j < nA; ++j) mR[j] = -R[j];
                sVector dx = solver::gaussSolve(J, mR);

                // damp cap applies to the ln-BLOCK ONLY; the n_p steps are NOT
                // log-capped (they must reach/cross 0).  But the exhaustion
                // guard limits the WHOLE step so no master's dissolved total
                // crosses its floor in one move -- the precipitation cannot
                // demand ions the water no longer has.  (Free-water path:
                // nAct == 0, so this is a no-op -- byte-identical.)
                double big = 0.0;
                for (std::size_t j = 0; j < nUnk; ++j) big = std::max(big, std::fabs(dx[j]));
                double damp = (big > 4.0) ? 4.0 / big : 1.0;   // visible ln cap

                // exhaustion guard: shrink `damp` so every master stays above
                // floor = max(1e-12, 1e-6*feed) after the (damped) step.
                std::string guardHit;
                for (std::size_t j = 0; nAct > 0 && j < n; ++j)
                {
                    if (pinOfRow[j] >= 0) continue;
                    const double floor = std::max(1.0e-12, 1.0e-6 * mtot[j]);
                    const double mNew  = std::exp(xa[j] + damp * dx[j]);
                    if (mNew < floor && dx[j] < 0.0)
                    {
                        // largest f in (0,damp] keeping m_j at the floor
                        const double f = (std::log(floor) - xa[j]) / dx[j];
                        if (f > 0.0 && f < damp) { damp = f; guardHit = mast[j]; }
                    }
                }
                for (std::size_t j = 0; j < nUnk; ++j) xa[j] += damp * dx[j];
                for (std::size_t p = 0; p < nAct; ++p) xa[nUnk + p] += damp * dx[nUnk + p];
                if (!guardHit.empty() && verbosity >= 3)
                    std::cout << "    [guard] step damped to keep master '"
                              << guardHit << "' above its depletion floor "
                                 "(announced)\n";
            }
            out.newtonIters += it;
            if (solveH) m_H = std::exp(xa[iH]);

            // refresh I from EVERY species and test self-consistency
            for (auto& a : act) a.m = speciesM(a);
            double Inew = 0.5 * m_H;                       // z = +1
            for (std::size_t j = 0; j < n; ++j)
                Inew += 0.5 * mz[j] * mz[j] * std::exp(xa[j]);
            mSpeciesSum = 0.0;
            for (const auto& a : act)
            {
                if (a.isExch) continue;           // bound: on the resin, not in I/a_w
                Inew += 0.5 * a.z() * a.z() * a.m;
                mSpeciesSum += a.m;
            }
            double sumM = m_H + mSpeciesSum;       // free site m_X excluded (not aqueous)
            for (std::size_t j = 0; j < n; ++j) sumM += std::exp(xa[j]);
            // Water activity with the model's OSMOTIC coefficient:
            //   a_w = exp(-(M_w/1000) phi sum_i m_i).
            // Pitzer fills ar.osmotic (the rigorous HMW phi on the same virials as
            // its gammas); Davies leaves it null -> phi = 1 (the dilute approx,
            // consistent with Davies being indicative beyond I ~ 0.5).  phi is
            // frozen with the gammas for this pass and converges with the I fixed
            // point (at convergence the frozen state IS the current state).
            const double phi    = ar.osmotic ? ar.osmotic() : 1.0;
            const double awNew  = std::exp(-18.015e-3 * phi * sumM);
            if (verbosity >= 3)
                std::cout << "    gamma pass " << g + 1 << ":  I = " << std::scientific
                          << std::setprecision(6) << Inew << std::defaultfloat
                          << " mol/kg\n";
            //  C715 E4-0d: on true water the frozen gammas depend on x_w,true
            //  and r_w, not on I and a_w alone; the pass is converged only when
            //  they have settled too (gated: every other model unchanged).
            bool gammaSettled = true;
            if (trueWater)
            {
                std::vector<double> gv(gM);
                for (const auto& a : act) gv.push_back(a.gamma);
                gv.push_back(gH);
                gammaSettled = gPrev.size() == gv.size();
                for (std::size_t k = 0; gammaSettled && k < gv.size(); ++k)
                    if (std::fabs(std::log(gv[k] / gPrev[k])) > 1.0e-13) gammaSettled = false;
                gPrev = std::move(gv);
            }
            if (std::fabs(Inew - I) <= 1.0e-12 + 1.0e-9 * Inew
                && std::fabs(awNew - aw) <= 1.0e-12 && gammaSettled) converged = true;
            //  OSCILLATION GUARD (first exercised by marcilla01, 2026-08-10).
            //  Out of its validity band Davies' gamma rises so steeply with I
            //  that the plain substitution I <- I(solve(gamma(I))) has a map
            //  slope below -1, and the pass sequence settles into a PERIOD-2
            //  LIMIT CYCLE instead of diverging to infinity or converging
            //  (marcilla01's saturated brine: I = 0.914 <-> 7.84 mol/kg,
            //  every pass, while a genuine fixed point sits between them at
            //  I ~ 3.6).  Detection: the new I lands back on the value of two
            //  passes ago while still far from the last one.  Remedy: damped
            //  substitution, I <- I + lambda (Inew - I) -- lambda = 1/2
            //  cancels a map slope of exactly -1, and is halved again on
            //  every re-detection (floored so the guard cannot stall the loop
            //  into its own non-convergence).  a_w rides the same damping: it
            //  is frozen WITH the gammas, so it must move with them.  The aid
            //  is ANNOUNCED, per the no-silent-crutch doctrine, and the
            //  converged answer is the same fixed point the undamped map
            //  defines -- at convergence Inew == I and the damping is inert.
            //  (This guard damps I and a_w only, which is the whole freeze
            //  state of a charge-only model and a small part of a per-ion
            //  one: on Pitzer the gammas follow the COMPOSITION, so the guard
            //  is left to the charge-only models and the per-ion ones take
            //  the Anderson mixing below.  C667 S0.)
            const bool perIon = bool(ar.gammaNamed);
            if (!converged && !perIon && g >= 2
                && std::fabs(Inew - Ipp) < 0.1 * std::fabs(Inew - I))
            {
                lambdaI = std::max(0.5 * lambdaI, 1.0 / 64.0);
                if (verbosity >= 2)
                    std::cout << "    [guard] ionic-strength fixed point"
                                 " oscillating (I = " << std::scientific
                              << std::setprecision(3) << I << " <-> " << Inew
                              << std::defaultfloat << " mol/kg): damped"
                                 " substitution engaged (lambda = "
                              << lambdaI << ")\n";
            }
            //  ANDERSON MIXING (C667 S0).  With a solid on its SI = 0 row the
            //  pass map is steep: the row fixes the ion ACTIVITY product, so
            //  the molalities answer the frozen gammas one for one, and the
            //  map's slope is -(d ln gamma+- / d ln m) corrected by the water
            //  term.  Measured at 25 C on Pitzer: halite -0.80 (the sequence
            //  alternates and CONTRACTS, 6.0844 mol/kg, but needs ~100 passes
            //  for 1e-9 and the loop has 60); bischofite about -4 (it leaves
            //  for infinity in five passes).  Sylvite, -0.5, converged.  The
            //  period-2 guard above sees neither: it waits for an amplitude
            //  that no longer changes.
            //
            //  The remedy keeps the map and changes only the NEXT POINT at
            //  which it is evaluated: Anderson's mixing over the last few
            //  passes (Anderson 1965; Walker & Ni 2011), u+ = G_k - dG gamma
            //  with gamma the least-squares solution of dR gamma = r_k.  On a
            //  one-mode sequence depth 1 is the secant (Wegstein) step and is
            //  exact for a linear map of any slope but 1.  It ENGAGES only
            //  when plain substitution is measured not to reach the tolerance
            //  in the passes left (the residual grows, or its contraction
            //  factor projects past the pass limit), so a state that
            //  converged before is solved as before.  EXACT: the test above is
            //  the undamped |G(u) - u| on I and a_w, so what is accepted is a
            //  fixed point of the unmodified map to the same tolerance; the
            //  mixing chooses where to look, never what counts as an answer.
            //  Announced (no silent crutch).
            const double resNow = std::fabs(Inew - I);
            std::vector<double> gOut = packState(Inew, awNew);
            {
                std::vector<double> r(gOut.size());
                for (std::size_t i = 0; i < r.size(); ++i) r[i] = gOut[i] - uIn[i];
                aaG.push_back(std::move(gOut)); aaR.push_back(std::move(r));
                if (aaG.size() > aaDepth + 1)
                { aaG.erase(aaG.begin()); aaR.erase(aaR.begin()); }
            }
            //  Only while the residual stands three decades above the
            //  tolerance: a residual at round-off level has no contraction
            //  factor to measure, and a sequence that is arriving is left to
            //  arrive as it always did.
            if (!converged && perIon && !aaOn && g >= 1
                && resNow > 1.0e-6 * std::max(1.0, std::fabs(Inew))
                && std::isfinite(resNow) && std::isfinite(resPrev) && resPrev > 0.0)
            {
                const double rho = resNow / resPrev;
                const double tolI = 1.0e-12 + 1.0e-9 * std::fabs(Inew);
                double need = 0.0;                    // passes plain substitution still needs
                if (rho >= 1.0) need = std::numeric_limits<double>::infinity();
                else if (rho > 0.0)
                {
                    //  both tests of the loop must be reached: I to 1e-9
                    //  relative and a_w to 1e-12 (the tighter one in brine)
                    const double resAw = std::fabs(awNew - aw);
                    if (resNow > tolI)
                        need = std::log(tolI / resNow) / std::log(rho);
                    if (resAw > 1.0e-12)
                        need = std::max(need, std::log(1.0e-12 / resAw) / std::log(rho));
                }
                if (need > double(maxGamma - 1 - g))
                {
                    aaOn = true;
                    if (verbosity >= 2)
                        std::cout << "    [accel] ionic-strength fixed point: plain"
                                     " substitution " << (rho >= 1.0
                                        ? "grows" : "contracts") << " by a factor "
                                  << std::setprecision(3) << rho << " per pass"
                                     " and cannot reach the tolerance in the "
                                  << maxGamma << " passes allowed: Anderson mixing"
                                     " (depth " << aaDepth << ") engaged.  The"
                                     " accepted state passes the same undamped"
                                     " test.\n";
                }
            }
            resPrev = resNow;
            bool mixed = false;
            if (!converged && aaOn && aaG.size() >= 2)
            {
                //  least squares  min | r_k - dR gamma |  by the normal
                //  equations (at most aaDepth unknowns), deepest history
                //  first; a singular or non-finite system drops one column.
                const std::size_t k = aaG.size() - 1, nu = aaG[k].size();
                for (std::size_t m = k; m >= 1 && !mixed; --m)
                {
                    std::vector<double> A(m * m, 0.0), rhs(m, 0.0);
                    for (std::size_t a = 0; a < m; ++a)
                        for (std::size_t i = 0; i < nu; ++i)
                        {
                            const double da = aaR[k - a][i] - aaR[k - a - 1][i];
                            rhs[a] += da * aaR[k][i];
                            for (std::size_t b = 0; b < m; ++b)
                                A[a * m + b] += da * (aaR[k - b][i] - aaR[k - b - 1][i]);
                        }
                    std::vector<double> gam(rhs);
                    bool ok = true;
                    for (std::size_t c = 0; c < m && ok; ++c)      // Gauss, partial pivot
                    {
                        std::size_t piv = c;
                        for (std::size_t q = c + 1; q < m; ++q)
                            if (std::fabs(A[q * m + c]) > std::fabs(A[piv * m + c])) piv = q;
                        if (!(std::fabs(A[piv * m + c]) > 1.0e-14 * std::fabs(A[0]))) { ok = false; break; }
                        if (piv != c)
                        {
                            for (std::size_t q = 0; q < m; ++q) std::swap(A[c * m + q], A[piv * m + q]);
                            std::swap(gam[c], gam[piv]);
                        }
                        for (std::size_t q = c + 1; q < m; ++q)
                        {
                            const double f = A[q * m + c] / A[c * m + c];
                            for (std::size_t w = c; w < m; ++w) A[q * m + w] -= f * A[c * m + w];
                            gam[q] -= f * gam[c];
                        }
                    }
                    for (std::size_t c = m; ok && c-- > 0; )
                    {
                        for (std::size_t w = c + 1; w < m; ++w) gam[c] -= A[c * m + w] * gam[w];
                        gam[c] /= A[c * m + c];
                    }
                    if (!ok) continue;
                    std::vector<double> un(aaG[k]);
                    for (std::size_t a = 0; a < m; ++a)
                        for (std::size_t i = 0; i < nu; ++i)
                            un[i] -= gam[a] * (aaG[k - a][i] - aaG[k - a - 1][i]);
                    //  the mixed point must be a state: finite, I > 0,
                    //  0 < a_w <= 1, m_H > 0.  A complex whose molality the
                    //  linear mixing takes below zero (a trace species beside
                    //  molal ones) keeps the value the pass just computed.
                    bool sane = un[nu - 2] > 0.0 && un[nu - 1] > 0.0
                             && un[nu - 1] <= 1.0 && un[nu - 3] > 0.0;
                    for (std::size_t i = 0; i < nu && sane; ++i)
                        if (!std::isfinite(un[i])) sane = false;
                    if (!sane) continue;
                    for (std::size_t i = 0; i < act.size(); ++i)
                        if (un[nA + i] < 0.0) un[nA + i] = aaG[k][nA + i];
                    for (std::size_t i = 0; i < nA; ++i) xa[i] = un[i];
                    for (std::size_t i = 0; i < act.size(); ++i) act[i].m = un[nA + i];
                    m_H = solveH ? std::exp(xa[iH]) : un[nu - 3];
                    Ipp = I; I = un[nu - 2]; aw = un[nu - 1];
                    mixed = true;
                }
            }
            if (!mixed)
            {
                Ipp = I;
                I  += lambdaI * (Inew - I);
                aw += lambdaI * (awNew - aw);
            }
        }
        // write the iterate back to the shared state
        for (std::size_t j = 0; j < nUnk; ++j) x[j] = xa[j];
        for (std::size_t p = 0; p < nAct; ++p)
            npVal[std::size_t(activeMin[p])] = xa[nUnk + p];
        return converged;
    };

    // ---- the solve: plain free-water, then (if doEquil) the active-set loop ----
    //  A NON-FINITE IONIC STRENGTH IS NOT A CONVERGENCE FAILURE -- it is the
    //  arithmetic saying the aqueous problem is EMPTY.  (Vítor's correction,
    //  2026-08-09, rule 1 applied to the solvent: a quantity whose total
    //  inventory is exactly zero removes what depends on it from the problem
    //  instead of poisoning it.)  Every molality here is moles per kg of
    //  SOLVENT, so a stream carrying no liquid water -- flash19's vapour
    //  outlet -- divides by zero and the fixed point iterates on NaN,
    //  reporting "did not converge in 60 passes (I = -nan)" as though the
    //  numerics had struggled.  They did not: there is nothing to solve, and
    //  saying so is the honest diagnosis.  This does NOT invent a solvent
    //  floor: no seed, no material, nothing added to any balance.
    bool freeWaterOk = false;
    if (seeded)
    {
        try { freeWaterOk = solvePass({}); }
        catch (const std::exception&) { freeWaterOk = false; }
        if (!freeWaterOk || !std::isfinite(I))
        {
            //  the seed led nowhere: start again as an unseeded call does
            x = xCold; I = ICold; m_H = mHCold; aw = 1.0; mSpeciesSum = 0.0;
            for (auto& a : act) { a.m = 0.0; a.gamma = 1.0; }
            out.newtonIters = 0;
            seeded = false;
            freeWaterOk = solvePass({});
        }
    }
    else freeWaterOk = solvePass({});
    const double tStat2 = specStats.on ? SpecStats::now() : 0.0;
    if (!freeWaterOk)
    {
        if (!std::isfinite(I))
            throw std::runtime_error("speciation: this stream has no aqueous "
                "phase to speciate -- ionic strength is not a finite number "
                "because the solvent inventory is zero (every molality is per "
                "kg of solvent).  An aqueous equilibrium over no solvent is an "
                "empty problem, not a failed solve.");
        throw std::runtime_error("speciation: ionic-strength fixed point did not "
            "converge in 60 passes (I = " + std::to_string(I) + " mol/kg)");
    }

    // glass-box parameter dump (verbosity >= 3, once): which model parameters are
    // ACTIVE for the present ion set.  Davies overrides this to a no-op; PitzerHMW
    // lists the live beta/theta/psi/lambda.  Built from the converged free-water
    // state so the dumped set matches exactly the ions in play.
    if (verbosity >= 3)
    {
        IonState st; st.I = I; st.T = T;
        for (std::size_t j = 0; j < n; ++j)
        { st.name.push_back(mast[j]); st.molality.push_back(std::exp(x[j])); st.charge.push_back(mz[j]); }
        st.name.push_back(solvent_.lyonium); st.molality.push_back(m_H); st.charge.push_back(1.0);
        for (const auto& a : act)
            if (!a.isExch)
            { st.name.push_back(a.species()); st.molality.push_back(a.m); st.charge.push_back(a.z()); }
        activity_->announceParameters(st, std::cout);
    }

    if (doEquil)
    {
        // record the free-water (no-solid) reference BEFORE any precipitation
        out.Ibefore  = I;
        {
            const ActivityResult ar =
                freezeActivity([&](std::size_t j){ return std::exp(x[j]); });
            out.pHbefore = solveH ? -std::log10(gNamed(ar, solvent_.lyonium, 1.0) * m_H) : in.pH;
        }
        //  The DISSOLVED total of master j, summed from the state itself:
        //  m_j + sum_s nu_sj m_s.  For a master whose balance the solve
        //  honoured this equals the feed total (minus any mineral sink); for a
        //  HENRY-PINNED master it does not, and that is the whole point -- its
        //  balance was REPLACED by the pin, so `mtot[j]` is the initial guess
        //  the run already announced as such, and reporting it as an inventory
        //  read 2.8x high on an open CO2 + calcite water (audit, 2026-07-28).
        //  One formula, both sides of the ledger, pinned or not.
        auto dissolvedTotal = [&](std::size_t j) -> double
        {
            double t = std::exp(x[j]);
            for (const auto& a : act)
                if (!a.isExch)
                    for (const auto& [k, nu] : a.idx)
                        if (std::size_t(k) == j) t += nu * a.m;
            return t;
        };
        for (std::size_t j = 0; j < n; ++j)
            out.totalsBefore[mast[j]] = dissolvedTotal(j);   // free water, no solid

        // SI of an allowed mineral at the live iterate (admission/eviction test)
        auto siAllowed = [&](int ai) -> double
        {
            const ActivityResult ar =
                freezeActivity([&](std::size_t j){ return std::exp(x[j]); });
            std::vector<double> gM(nUnk, 1.0);
            for (std::size_t j = 0; j < n; ++j) gM[j] = gNamed(ar, mast[j], mz[j]);
            if (solveH) gM[iH] = gNamed(ar, solvent_.lyonium, 1.0);
            for (auto& a : act) a.gamma = a.isExch ? 1.0 : gNamed(ar, a.species(), a.z());
            const Allowed& al = allowed[std::size_t(ai)];
            double logIAP = al.min->nuWater * std::log10(aw);
            for (const auto& [ion, nu] : al.min->masters)
            {
                double a = speciesActivity(ion, gM, aw);
                if (a <= 0.0) return -1.0e9;
                logIAP += nu * std::log10(a);
            }
            return logIAP - al.logK;
        };

        if (verbosity >= 2)
        {
            std::cout << "  equilibrate: " << allowed.size() << " allowed phase(s) --";
            for (const auto& al : allowed) std::cout << " " << al.min->mineral;
            std::cout << ".  Complementarity per phase:\n"
                         "    SI <= 0 with n = 0  OR  SI = 0 with n > 0.  "
                         "Method: active set (admit most-supersaturated, evict "
                         "n < 0, re-solve).\n";
            std::cout << "  pass 0: free water           ";
            for (std::size_t a = 0; a < allowed.size(); ++a)
                std::cout << " SI " << allowed[a].min->mineral << " "
                          << std::showpos << std::fixed << std::setprecision(3)
                          << siAllowed(int(a)) << std::noshowpos;
            std::cout << std::defaultfloat << "\n";
        }

        std::vector<int> active;                       // indices into `allowed`
        auto isActive = [&](int ai){ for (int a : active) if (a == ai) return true; return false; };
        std::vector<std::string> history;
        std::vector<std::string> swapsDone;            // "in>out" hydrate swaps of this solve
        //  The active solid, if any, that is the SAME anhydrous compound as
        //  candidate `ai` with a different number of waters: equal resolved
        //  sinks on every master and on H+, unequal nuWater.
        auto hydrateSiblingActive = [&](int ai) -> int
        {
            const Allowed& c = allowed[std::size_t(ai)];
            for (int a : active)
            {
                const Allowed& o = allowed[std::size_t(a)];
                if (o.min->nuWater == c.min->nuWater) continue;
                if (std::fabs(o.nuH - c.nuH) > 1.0e-12) continue;
                bool same = o.nuPj.size() == c.nuPj.size();
                for (std::size_t j = 0; same && j < c.nuPj.size(); ++j)
                    same = std::fabs(o.nuPj[j] - c.nuPj[j]) <= 1.0e-12;
                if (same) return a;
            }
            return -1;
        };
        const int maxChanges = 2 * int(allowed.size()) + 5;
        int changes = 0, passNo = 0;
        for (;; )
        {
            // (3) eviction: most-negative active n_p < 0 leaves
            int evict = -1; double mostNeg = -1.0e-10;
            for (int ai : active)
                if (npVal[std::size_t(ai)] < mostNeg) { mostNeg = npVal[std::size_t(ai)]; evict = ai; }
            if (evict >= 0)
            {
                npVal[std::size_t(evict)] = 0.0;
                active.erase(std::remove(active.begin(), active.end(), evict), active.end());
                if (++changes > maxChanges)
                    throw std::runtime_error("equilibrate: active set did not settle in "
                        + std::to_string(maxChanges) + " changes; history:" +
                        [&]{ std::string h; for (auto& s : history) h += " " + s; return h; }());
                history.push_back("evict:" + allowed[std::size_t(evict)].min->mineral);
                if (!solvePass(active))
                    throw std::runtime_error("equilibrate: I fixed point diverged after eviction");
                ++passNo;
                if (verbosity >= 2)
                    std::cout << "  pass " << passNo << ": - "
                              << allowed[std::size_t(evict)].min->mineral
                              << " (evicted: n < 0)\n";
                continue;
            }
            // (2) admission: most-supersaturated inactive allowed mineral, SI > tol
            int admit = -1; double mostSI = 1.0e-10;
            for (std::size_t a = 0; a < allowed.size(); ++a)
            {
                if (isActive(int(a))) continue;
                double si = siAllowed(int(a));
                if (si > mostSI) { mostSI = si; admit = int(a); }
            }
            if (admit >= 0)
            {
                //  HYDRATE SWAP (C697).  The candidate and an active solid
                //  that release the same masters and differ only in water of
                //  crystallisation cannot both sit on SI = 0: their two rows
                //  differ by (nuW_a - nuW_b) ln a_w alone, and a_w is frozen
                //  inside a Newton pass, so the matrix would be singular
                //  (phase rule: the pair coexists only at ONE water activity,
                //  a_w,tr).  The admission is therefore a replacement: the
                //  candidate takes the sibling's place and its amount.  The
                //  candidate is supersaturated beside a sibling at SI = 0
                //  exactly when a_w is on its side of a_w,tr, so the sign of
                //  its SI IS the stability test and no tolerance is involved.
                const int sib = hydrateSiblingActive(admit);
                if (sib >= 0)
                {
                    const Allowed& in_  = allowed[std::size_t(admit)];
                    const Allowed& out_ = allowed[std::size_t(sib)];
                    const double awTr = std::pow(10.0,
                        (in_.logK - out_.logK)
                        / (in_.min->nuWater - out_.min->nuWater));
                    const std::string key = in_.min->mineral + ">" + out_.min->mineral;
                    //  A pair already swapped the other way in this solve is
                    //  AT the transition (the swap itself moved a_w across
                    //  it): keep the solid in place, say so, stop.
                    if (std::find(swapsDone.begin(), swapsDone.end(),
                            out_.min->mineral + ">" + in_.min->mineral) != swapsDone.end())
                    {
                        std::ostringstream os;
                        os << out_.min->mineral << " and " << in_.min->mineral
                           << " coexist at a_w = " << std::fixed << std::setprecision(4)
                           << aw << " (transition " << awTr << "); "
                           << out_.min->mineral << " carries the solid, SI "
                           << in_.min->mineral << " = " << std::scientific
                           << std::setprecision(2) << mostSI;
                        out.hydrateSwaps.push_back(os.str());
                        if (verbosity >= 2) std::cout << "  [solids] " << os.str() << "\n";
                        break;
                    }
                    swapsDone.push_back(key);
                    {
                        std::ostringstream os;
                        os << in_.min->mineral << " replaces " << out_.min->mineral
                           << " at a_w = " << std::fixed << std::setprecision(4) << aw
                           << " (transition " << awTr << ")";
                        out.hydrateSwaps.push_back(os.str());
                        if (verbosity >= 2) std::cout << "  [solids] " << os.str() << "\n";
                    }
                    npVal[std::size_t(admit)] = npVal[std::size_t(sib)];
                    npVal[std::size_t(sib)]   = 0.0;
                    active.erase(std::remove(active.begin(), active.end(), sib), active.end());
                    history.push_back("swap-out:" + out_.min->mineral);
                }
                active.push_back(admit);
                if (++changes > maxChanges)
                    throw std::runtime_error("equilibrate: active set did not settle in "
                        + std::to_string(maxChanges) + " changes; history:" +
                        [&]{ std::string h; for (auto& s : history) h += " " + s; return h; }());
                history.push_back("admit:" + allowed[std::size_t(admit)].min->mineral);
                if (!solvePass(active))
                    throw std::runtime_error("equilibrate: I fixed point diverged after admission");
                ++passNo;
                if (verbosity >= 2)
                    std::cout << "  pass " << passNo << ": + "
                              << allowed[std::size_t(admit)].min->mineral
                              << " (SI = 0 row)  n = " << std::scientific
                              << std::setprecision(3) << npVal[std::size_t(admit)]
                              << " mol/kg" << std::defaultfloat << "\n";
                continue;
            }
            break;   // (4) complementarity holds for all allowed
        }
        out.activeSetPasses = passNo;
        for (std::size_t a = 0; a < allowed.size(); ++a)
            for (std::size_t b = 0; b < allowed.size(); ++b)
            {
                const Allowed& A = allowed[a]; const Allowed& B = allowed[b];
                if (!(A.min->nuWater > B.min->nuWater)) continue;
                if (std::fabs(A.nuH - B.nuH) > 1.0e-12 || A.nuPj.size() != B.nuPj.size()) continue;
                bool same = true;
                for (std::size_t j = 0; same && j < A.nuPj.size(); ++j)
                    same = std::fabs(A.nuPj[j] - B.nuPj[j]) <= 1.0e-12;
                if (!same) continue;
                out.hydratePairs.push_back({A.min->mineral, B.min->mineral,
                    std::pow(10.0, (A.logK - B.logK) / (A.min->nuWater - B.min->nuWater))});
            }
        // record precipitated amounts + post-equilibration dissolved totals
        for (std::size_t a = 0; a < allowed.size(); ++a)
            out.precipitated[allowed[a].min->mineral] =
                isActive(int(a)) ? npVal[a] : 0.0;
        for (std::size_t j = 0; j < n; ++j)
        {
            //  Same formula as `before` -- read off the converged species, not
            //  reconstructed from the feed minus the sink.  Identical for an
            //  honoured balance; CORRECT for a pinned one, where no feed total
            //  exists to subtract from.
            out.totalsAfter[mast[j]] = dissolvedTotal(j);
        }
        // pH-stat risk: given-pH + a precipitated mineral with an H-leg
        if (!solveH)
            for (std::size_t a = 0; a < allowed.size(); ++a)
                if (isActive(int(a)) && allowed[a].hasHleg) out.pHstatRisk = true;
    }
    out.I  = I;
    out.aw = aw;
    out.waterRatio = rwLast;

    // -- assemble the table ------------------------------------------------------
    // One final activity freeze on the converged composition (the report's
    // per-species gamma comes from the SAME model + state the solve used).
    const ActivityResult arOut =
        freezeActivity([&](std::size_t j){ return std::exp(x[j]); });
    for (std::size_t j = 0; j < n; ++j)
    {
        SpeciesRow r;
        r.name = mast[j]; r.z = mz[j];
        r.molality = std::exp(x[j]);
        r.gamma    = gNamed(arOut, mast[j], mz[j]);
        r.activity = r.gamma * r.molality;
        r.isMaster = true;
        out.rows.push_back(std::move(r));
    }
    {
        SpeciesRow r;                                  // H+: fixed (given) or solved
        r.name = solvent_.lyonium; r.z = 1.0;
        r.gamma    = gNamed(arOut, solvent_.lyonium, 1.0);
        r.molality = solveH ? m_H : a_H / r.gamma;
        r.activity = solveH ? r.gamma * r.molality : a_H;  // given mode: exact echo
        r.isMaster = true;
        out.pH = solveH ? -std::log10(r.activity) : in.pH;
        //  The number is only defined once its convention is named -- and the
        //  convention is the ACTIVE model's, never a hardcoded default.  This
        //  holds in BOTH directions: a GIVEN pH is being READ on this scale,
        //  which is the more dangerous case (a meter reading is NBS).
        out.pHScale = activity_ ? activity_->pHScale() : std::string();
        if (pitzerSet_ && !pitzerSet_->reportsPH) out.reportsPH = false;
        out.rows.push_back(std::move(r));
    }
    for (const auto& a : act)
    {
        SpeciesRow r;
        r.name = a.species(); r.z = a.z();
        r.molality = a.m;
        // bound exchange species: activity is the EQUIVALENT FRACTION beta
        // (gamma = 1); aqueous complexes: the model gamma on the species.
        if (a.isExch)
        {
            r.gamma    = 1.0;
            r.activity = (a.nuSite * a.m) / CEC;        // beta_s = z*m_sX/CEC
        }
        else
        {
            r.gamma    = gNamed(arOut, a.species(), a.z());
            r.activity = r.gamma * r.molality;
        }
        out.rows.push_back(std::move(r));
    }
    // free-site X-: its molality and equivalent fraction (a master-like row)
    if (doExchange)
    {
        SpeciesRow r;
        r.name = in.exchange.exchanger; r.z = 0.0;      // pseudo-master, not aqueous
        r.molality = std::exp(x[iX]);
        r.gamma    = 1.0;
        r.activity = r.molality / CEC;                  // beta_X = m_X/CEC
        r.isMaster = true;
        out.rows.push_back(std::move(r));
    }

    // -- charge balance ON THE ANSWER -------------------------------------------
    // Summed over the aqueous rows just assembled (bound exchange species and
    // the pseudo-master exchanger carry z = 0 and drop out).  When the pH was
    // SOLVED this is the residual of the electroneutrality row and belongs at
    // round-off; when the pH was GIVEN it is the net charge the analysis
    // carries, which nothing forced to zero.
    {
        double q = 0.0, qScale = 0.0;
        for (const auto& r : out.rows)
        {
            q      += r.z * r.molality;
            qScale += std::fabs(r.z) * r.molality;
        }
        out.chargeImposed  = solveH;
        out.chargeResidual = (qScale > 0.0) ? q / qScale : 0.0;
        out.chargeNet      = q;
        if (verbosity >= 2 && qScale > 0.0)
            std::cout << "  charge balance on the answer: sum z_i m_i / sum |z_i| m_i = "
                      << std::scientific << std::setprecision(2) << out.chargeResidual
                      << std::defaultfloat
                      << (solveH ? "  (electroneutrality IMPOSED -- this is the"
                                   " residual of the row)\n"
                                 : "  (pH GIVEN -- this is the net charge the"
                                   " analysis carries)\n");
        //  A GIVEN pH costs the electroneutrality row (the Bjerrum page's
        //  point: the composition then carries a net charge no beaker can
        //  hold), and until 2026-08-30 that fact lived only in the console
        //  line above -- a warning a thousand lines above the answer has
        //  been delivered and not received.  Material net charge on a
        //  given-pH answer now rides the AdvisoryLog into the end-of-run
        //  caveat block.  The threshold mirrors the feed-imbalance one
        //  (~5%); a small residual is the analysis' ordinary rounding and
        //  stays console-only.
        if (!solveH && !in.chargeIsRooted && qScale > 0.0
            && std::fabs(out.chargeResidual) > 0.05)
        {
            std::ostringstream msg;
            msg << "pH was GIVEN, so electroneutrality was not imposed -- "
                   "the answer carries a net charge of "
                << std::fixed << std::setprecision(1)
                << (100.0 * std::fabs(out.chargeResidual))
                << "% of its total ionic content.  A measured laboratory pH "
                   "makes this legitimate (the unmeasured counter-ions "
                   "carry the difference), but no physical beaker holds "
                   "this composition as written; `pH solve;` closes the "
                   "balance instead.";
            if (AdvisoryLog::instance().add("model", "warning", "speciation",
                                            msg.str())
                && verbosity >= 1)
                std::cout << "  [advisory] " << msg.str() << "\n";
        }
    }

    // -- cation-exchange result: loadings + the eq-for-eq salt penalty ----------
    if (doExchange)
    {
        out.exchangeActive = true;
        out.CEC = CEC;
        out.m_X = std::exp(x[iX]);          // the X- activity variable (beta_X=m_X/CEC)
        double held = 0.0;                   // equivalents on sites (= CEC at solve)
        for (const auto& a : act)
            if (a.isExch)
            {
                out.bound[a.exchName] = a.m;
                out.beta[a.exchName]  = (a.nuSite * a.m) / CEC;
                held += a.nuSite * a.m;
            }
        out.cecUtilisedPct = 100.0 * held / CEC;   // ~100% (sites always full)
        // aqueous cation totals IN (pristine FEED) vs OUT (after exchange).  The
        // conserved total mtot already folds in the resin's initial form-ion
        // load (CEC eq of Na for a Na-form resin); aqAfter = conserved - bound,
        // aqBefore = the pristine feed -- so Na_added = aqAfter - aqBefore is the
        // NET Na released eq-for-eq (the salt penalty), positive by construction.
        for (std::size_t j = 0; j < n; ++j)
        {
            double afterTot = mtot[j];
            for (const auto& a : act)
                if (a.isExch && a.exchIonIdx == int(j)) afterTot -= a.m;
            out.aqBefore[mast[j]] = mtotFeed[j];
            out.aqAfter[mast[j]]  = afterTot;
        }
    }

    // -- saturation indices: every mineral whose ions are all in the table ------
    for (const auto& m : minerals_)
    {
        if (!m.sameSolidAs.empty()) continue;   // a constant, not a solid
        double logIAP = m.nuWater * std::log10(out.aw);
        bool ok = true;
        for (const auto& [ion, nu] : m.masters)
        {
            const SpeciesRow* r = out.find(ion);
            if (!r || r->activity <= 0.0) { ok = false; break; }
            logIAP += nu * std::log10(r->activity);
        }
        if (!ok) continue;                             // absent ion: SI not defined
        out.SI[m.mineral] = logIAP - kT(m.mineral, m.logK25, m.hasDH, m.dH, m.kt,
                                        &m.dHmark, m.mineral);
    }

    // -- K(T) FORM announcement (off-25 only; at 25 C every entry returns logK25
    //    and NO bucket was touched, so this whole block is silent -- the run is
    //    byte-identical at 298.15 K).  Three forms, each named:
    //      analytic  -- the PHREEQC analytic log_k(T), anchored on logK25
    //      van't Hoff-- constant-dH slope (unchanged path)
    //      flat      -- genuinely-bare entry, K held at 25 C (the shrinking set)
    if (verbosity >= 2 && offT)
    {
        auto line = [&](const char* tag, const std::vector<std::string>& v)
        {
            if (v.empty()) return;
            std::cout << "  K(T) " << tag << ":";
            for (const auto& s : v) std::cout << " " << s;
            std::cout << "\n";
        };
        line("analytic (PHREEQC log_k(T), anchored on logK25)", out.analyticK);
        line("van't Hoff (constant dH)",                        out.vantHoffK);
        if (!out.flatK.empty())
        {
            std::cout << "  K(T) HELD AT 25 C (no dH, no analytic in the catalogue)"
                         " for:";
            for (const auto& s : out.flatK) std::cout << " " << s;
            std::cout << "\n";
        }
        if (!out.extrapolated.empty())
        {
            std::ostringstream msg;
            msg << "K(T) EXTRAPOLATED beyond the fitted analytic range at T = "
                << std::fixed << std::setprecision(1) << (T - 273.15) << " C for:";
            for (const auto& s : out.extrapolated) msg << " " << s;
            if (AdvisoryLog::instance().add("model", "warning", "speciation",
                                            msg.str()))
                std::cout << "  [advisory] " << msg.str() << "\n";
        }
    }

    // -- honesty: a model beyond its DECLARED domain is INDICATIVE, and we say so
    // The band is the MODEL's declaration (AqueousActivity::validityDomain,
    // DEV.md 4c C188 item 4), never a branch here on its name: this used to
    // read `if (I > 0.5 && activityName_ == "davies")`, so the band had a
    // second home here and any other model was "in domain" by omission.  A
    // model that states no bound (PitzerHMW today) announces nothing.
    //
    // THE THRESHOLD IS THE ONE THE MESSAGE CLAIMS (corrected 2026-07-27).  It
    // guarded 0.7 while stating a ~0.5 trust range in its own text, which left
    // a SILENCE BAND at 0.5 - 0.7 -- and that is exactly where the corpus's
    // own seawater case lives (I = 0.682714).  A case in the band printed a
    // quotable number with no caveat at all.  Either the guard comes down to
    // what the message says, or the message goes up to what the guard does;
    // the two cannot disagree, and the honest direction is to guard sooner.
    if (const ActivityDomain dom = activity_->validityDomain(); dom.beyond(I))
    {
        out.activityBeyondDomain = true;
        out.activityDomainNote   = dom.sentence(I);
        if (AdvisoryLog::instance().add("model", "warning", "speciation",
                                        out.activityDomainNote)
            && verbosity >= 2)
            std::cout << "  [advisory] " << out.activityDomainNote << "\n";
    }

    //  A pair of the solution whose interaction the set declares a placeholder.
    //  Here and not at each caller: every route that uses the model passes here.
    {
        const std::string note = activity_->placeholderNote([&](const std::string& s)
        {
            for (const auto& r : out.rows)
                if (r.name == s && r.molality > 0.0) return true;
            return false;
        });
        if (!note.empty()
            && AdvisoryLog::instance().add("model", "warning", "speciation", note)
            && verbosity >= 2)
            std::cout << "  [advisory] " << note << "\n";
    }

    if (verbosity >= 2)
    {
        if (solveH)
        {
            std::cout << "  speciation: SOLVED pH = " << std::fixed
                      << std::setprecision(3) << out.pH
                      << " (from electroneutrality";
            if (out.imbalancePct > 0.0)
                std::cout << "; feed imbalance " << std::setprecision(2)
                          << out.imbalancePct << "% absorbed";
            std::cout << ")\n" << std::defaultfloat;
        }
        if (!out.reportsPH)
            std::cout << "  speciation: no pH -- the Pitzer set " << pitzerSet_->name
                      << " carries no H+ of its own (`reportsPH no;`); H and OH are"
                         " trace ions with zero interaction terms\n";
        else if (!out.pHScale.empty())
            std::cout << "  speciation: pH scale = " << out.pHScale
                      << (solveH ? "\n"
                                 : "  -- the GIVEN pH is READ on this scale;"
                                   " a meter reading is NBS\n");
        std::cout << "  speciation: " << out.rows.size() << " species, I = "
                  << std::scientific << std::setprecision(4) << out.I
                  << " mol/kg, a_w = " << std::fixed << std::setprecision(5)
                  << out.aw << "  (" << out.gammaIters << " gamma passes, "
                  << out.newtonIters << " Newton steps)\n" << std::defaultfloat;
        if (!out.SI.empty())
        {
            std::cout << "  SI:";
            for (const auto& [name, si] : out.SI)
                std::cout << "  " << name << " " << std::showpos << std::fixed
                          << std::setprecision(3) << si << std::noshowpos;
            std::cout << std::defaultfloat << "\n";
        }
    }

    // -- equilibrium-precipitation ledger + the honesty banner ------------------
    if (doEquil)
    {
        // The honesty banner is NON-SUPPRESSIBLE at verbosity >= 2 and lands an
        // AdvisoryLog entry (category equilibrate, severity info) regardless --
        // equilibrium amounts are a thermodynamic CEILING, not a deposit forecast.
        const std::string banner =
            "EQUILIBRIUM CEILING -- not a deposit prediction.  Amounts are the "
            "thermodynamic MAXIMUM precipitation (SI -> 0, infinite time, no "
            "nucleation barrier).  Real scale is kinetically limited -- induction "
            "time and antiscalants act on kinetics, which this calculation cannot "
            "see.  Actual deposit <= ceiling, often far less.  The safe direction "
            "is rigorous: ceiling ~ 0 => no driving force.";
        AdvisoryLog::instance().add("equilibrate", "info", "speciation", banner);

        if (verbosity >= 2)
        {
            std::cout << "\n  +-- EQUILIBRIUM CEILING -- not a deposit prediction. -----+\n"
                         "  | Amounts below are the thermodynamic MAXIMUM precipitation\n"
                         "  | (SI -> 0, infinite time, no nucleation barrier).  Real\n"
                         "  | scale is kinetically limited -- induction time and\n"
                         "  | antiscalants act on kinetics, which this calculation\n"
                         "  | cannot see.  Actual deposit <= ceiling, often far less.\n"
                         "  | The safe direction is rigorous: ceiling ~ 0 => no\n"
                         "  | driving force.\n"
                         "  +---------------------------------------------------------+\n";
            std::cout << "  [note] mineral MW derived as sum nu*MW(master species) + nuWater*MW(H2O)"
                         " from species/<name>.dat (no minerals.dat MW field)\n";

            std::cout << "  PRECIPITATION LEDGER:\n";
            for (const auto& al : allowed)
            {
                const std::string& nm = al.min->mineral;
                const double np = out.precipitated[nm];
                const double mw = mineralMW(nm);
                const double siAfter = out.SI.count(nm) ? out.SI.at(nm) : 0.0;
                if (np > 0.0)
                    std::cout << "    " << std::left << std::setw(12) << nm << std::right
                              << "  n = " << std::scientific << std::setprecision(4) << np
                              << " mol/kg = " << std::fixed << std::setprecision(2)
                              << np * mw * 1000.0 << " mg/kg   SI -> "
                              << std::showpos << std::setprecision(3) << siAfter
                              << std::noshowpos << std::defaultfloat << "\n";
                else
                    std::cout << "    " << std::left << std::setw(12) << nm << std::right
                              << "  stayed dissolved (n = 0)  SI " << std::showpos
                              << std::fixed << std::setprecision(3) << siAfter
                              << std::noshowpos << std::defaultfloat << "\n";
            }
            // catalogue minerals NOT equilibrated (with their free-water SI)
            bool firstOther = true;
            for (const auto& [nm, si] : out.SI)
            {
                bool isAllowed = false;
                for (const auto& al : allowed) if (al.min->mineral == nm) isAllowed = true;
                if (isAllowed) continue;
                if (firstOther)
                { std::cout << "    (not equilibrated, SI shown for reference):"; firstOther = false; }
                std::cout << "  " << nm << " " << std::showpos << std::fixed
                          << std::setprecision(3) << si << std::noshowpos;
            }
            if (!firstOther) std::cout << std::defaultfloat << "\n";
            // aragonite note: equilibrium picks the stable polymorph
            for (const auto& al : allowed)
                if (al.min->mineral == "calcite")
                    for (const auto& [nm, si] : out.SI)
                        if (nm == "aragonite")
                            std::cout << "    [note] equilibrium picks the STABLE "
                                         "polymorph (calcite); aragonite forming "
                                         "first is KINETICS, not equilibrium\n";

            // WATER AFTER block
            std::cout << "  WATER AFTER (dissolved totals before -> after):\n";
            for (std::size_t j = 0; j < n; ++j)
            {
                const double b = out.totalsBefore[mast[j]], a = out.totalsAfter[mast[j]];
                if (std::fabs(a - b) > 1.0e-12 * std::max(1.0, b))
                    std::cout << "    " << std::left << std::setw(6) << mast[j]
                              << std::right << std::scientific << std::setprecision(4)
                              << b << " -> " << a << " mol/kg  (" << std::showpos
                              << std::fixed << std::setprecision(1)
                              << 100.0 * (a - b) / b << "%)" << std::noshowpos
                              << std::defaultfloat << "\n";
            }
            std::cout << "    pH " << std::fixed << std::setprecision(3) << out.pHbefore
                      << " -> " << out.pH << "    I " << std::scientific
                      << std::setprecision(4) << out.Ibefore << " -> " << out.I
                      << " mol/kg\n" << std::defaultfloat;

            if (out.activityBeyondDomain)
                std::cout << "    [advisory] n_precip here is INDICATIVE: "
                          << out.activityDomainNote << "\n";
        }

        // given-pH + H-leg mineral: loud pH-stat warning (H is NOT conserved)
        if (out.pHstatRisk)
        {
            std::ostringstream ph; ph << std::fixed << std::setprecision(2) << out.pH;
            const std::string msg =
                "pH HELD at " + ph.str() + " while a carbonate "
                "mineral precipitated -- the released H+ is absorbed by an "
                "UNSTATED external buffer; H is NOT conserved and the amounts "
                "are pH-stat (titrated) values.  Prefer `pH solve` so the freed "
                "H+ re-acidifies the water and the equilibrium is closed.";
            if (AdvisoryLog::instance().add("equilibrate", "warning", "speciation", msg)
                && verbosity >= 1)
                std::cout << "  [advisory] " << msg << "\n";
        }
    }
    if (specStats.on)
    {
        ++specStats.calls;
        if (seeded) ++specStats.seeded;
        specStats.gamma  += out.gammaIters;
        specStats.newton += out.newtonIters;
        specStats.tSetup += tStat1 - tStat0;
        specStats.tSolve += tStat2 - tStat1;
        specStats.tTail  += SpecStats::now() - tStat2;
    }
    return out;
}

// ---- D-R1: the declared admitted set (approved 2026-08-02) ------------------
//  ONE parse for every caller (props speciate op + reactive builder).  The
//  four refusals each exist because their absence produces a wrong answer:
//  see the design record docs/design/restricted-speciation-network.md.
void SpeciationSolver::applyNetworkScope(const DictPtr& speciationBlock)
{
    if (!speciationBlock) return;
    const std::string scope =
        speciationBlock->lookupWordOrDefault("networkScope", "full");
    const bool hasList = speciationBlock->found("network");

    if (scope == "full")
    {
        if (hasList)
            throw std::runtime_error("speciation: `networkScope full` (or"
                " absent) together with a `network ( ... )` list is TWO"
                " authorities on one set -- declare `networkScope"
                " restricted;` if the list is meant, or delete the list.");
        return;                                  // today's behaviour, unchanged
    }
    if (scope != "restricted")
        throw std::runtime_error("speciation: networkScope '" + scope
            + "' is not one of full / restricted");

    if (!hasList)
        throw std::runtime_error("speciation: `networkScope restricted`"
            " requires a non-empty `network ( <record> ... )` -- the admitted"
            " chemistry records, by file stem (e.g. water-dissociation).");
    const auto admitted = speciationBlock->lookupWordList("network");
    if (admitted.empty())
        throw std::runtime_error("speciation: `networkScope restricted` with"
            " an EMPTY `network ( )` admits nothing -- a speciation-free case"
            " should simply not declare a speciation block.");
    const std::string reason =
        speciationBlock->lookupWordOrDefault("reason", "");
    if (reason.empty())
        throw std::runtime_error("speciation: `networkScope restricted`"
            " requires a non-empty `reason \"...\"` -- a reduced network"
            " with no stated reason is a trap for the next reader; the"
            " reason is the part a student actually needs.");

    //  Every admitted name must resolve to a LOADED record.
    std::vector<SpeciationReaction> kept;
    for (const auto& name : admitted)
    {
        bool found = false;
        for (auto& r : reactions_)
            if (r.record == name)
            {
                kept.push_back(r);
                found = true;
                break;
            }
        if (!found)
            for (const auto& vc : virialCarried_)
                if (vc.record == name)
                    throw std::runtime_error("speciation: networkScope"
                        " restricted admits '" + name + "' but the "
                        + activityName_ + " parameter set carries that"
                        " association in the coefficients of its " + vc.pair
                        + " pair record, which does not name " + vc.species
                        + " among the complexes it was fitted with.  Admitting"
                        " it would count the association twice -- drop it"
                        " from `network ( ... )`, or use a pair record whose"
                        " `complexes ( ... );` names it.");
        if (!found)
        {
            std::string have;
            for (const auto& r : reactions_)
                have += (have.empty() ? "" : ", ") + r.record;
            throw std::runtime_error("speciation: networkScope restricted"
                " admits '" + name + "' but no loaded chemistry record has"
                " that file stem.  Loaded records: " + have + ".");
        }
    }
    reactions_ = std::move(kept);
    restricted_ = true;
    restrictionReason_ = reason;
}

} // namespace electrolyte
} // namespace Choupo
