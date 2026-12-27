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
    Choupo::packed::ReactiveFilmInterface  (see ReactiveFilmInterface.H)
\*---------------------------------------------------------------------------*/

#include "ReactiveFilmInterface.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ElementComposition.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/electrolyte/IonTransport.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"

#include "core/Dictionary.H"
#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iomanip>
#include <sstream>
#include <stdexcept>
#include <map>
#include <memory>

namespace Choupo {
namespace packed {

namespace {

constexpr scalar kAtm = 101325.0;

std::map<std::string, scalar> atomsOf(const std::string& name, const std::string& who)
{
    std::string f = electrolyte::SpeciationSolver::formulaOfSpecies(name);
    if (f.empty()) f = name;
    if (f.size() > 2 && f.compare(f.size() - 2, 2, "aq") == 0) f.resize(f.size() - 2);
    const FormulaIdentity id = parseFormulaIdentity(f);
    if (!id.parsed)
        throw std::runtime_error(who + "the element closure cannot read the formula of '" + name
            + "' (" + id.reason + ").");
    return id.atoms;
}

} // namespace

ElementClosure speciationElementClosure(const ThermoPackage& thermo,
                                        const electrolyte::SpeciationResult& r,
                                        const sVector& nApp, std::size_t solvent,
                                        const std::string& who)
{
    const scalar kgw = nApp[solvent] * thermo.comp(solvent).MW() * 1.0e-3;
    std::map<std::string, scalar> sp, app;
    for (const auto& row : r.rows)
    {
        if (!(row.molality > 0.0)) continue;
        for (const auto& [e, c] : atomsOf(row.name, who)) sp[e] += c * row.molality;
    }
    for (std::size_t i = 0; i < nApp.size(); ++i)
    {
        if (i == solvent || !(nApp[i] > 0.0)) continue;
        for (const auto& [e, c] : atomsOf(thermo.comp(i).formula(), who)) app[e] += c * nApp[i] / kgw;
    }
    const scalar nw = nApp[solvent] / kgw;
    ElementClosure out;
    scalar heavyTotal = 0.0;
    for (const auto& [e, a] : app)
    {
        if (e == "H" || e == "O") continue;
        const scalar c = std::fabs(sp[e] - a) / a;
        out.perElement[e] = c;
        heavyTotal += a;
        if (c >= out.heavy) { out.heavy = c; out.heavyElement = e; }
    }
    for (const auto& [e, s] : sp)
        if (e != "H" && e != "O" && !app.count(e))
            throw std::runtime_error(who + "the speciation carries the element " + e
                + " that no apparent component holds.");
    //  O fixes the water consumed w: (nw - w) + O_sp = nw + O_app  ->  w = O_sp - O_app
    const scalar w = sp["O"] - app["O"];
    const scalar Hres = 2.0 * (nw - w) + sp["H"] - (2.0 * nw + app["H"]);
    //  no heavy atoms: no scale, so the absolute residual (not a ratio on a floor)
    out.H = (heavyTotal > 0.0) ? std::fabs(Hres) / heavyTotal : std::fabs(Hres);
    out.perElement["H"] = out.H;
    return out;
}

namespace {

//  A `kind filmKinetics;` record: the case's constant/assets/ first, then
//  data/standards/assets/.
DictPtr findFilmKineticsRecord(const std::string& name, const std::string& who,
                               std::string& path)
{
    namespace fs = std::filesystem;
    std::vector<fs::path> dirs;
    for (const auto& dd : records::localScanDirs("assets")) dirs.push_back(dd);
    if (!Database::currentRoot().empty())
        dirs.push_back(fs::path(Database::currentRoot()) / "standards" / "assets");
    std::string searched;
    for (const auto& dd : dirs)
    {
        searched += (searched.empty() ? "" : ", ") + dd.string();
        if (fs::exists(dd / (name + ".dat"))) { path = (dd / (name + ".dat")).string(); break; }
    }
    if (path.empty())
        throw std::runtime_error(who + "kinetics record '" + name + "' not found (searched: "
            + (searched.empty() ? "(nowhere)" : searched) + "); a film-kinetics record is"
            " `kind filmKinetics;` in data/standards/assets/ or the case's constant/assets/.");
    DictPtr r = Dictionary::fromFile(path);
    const std::string where = path + ": ";
    if (r->lookupWordOrDefault("kind", "") != "filmKinetics")
        throw std::runtime_error(where + "a film-kinetics record says `kind filmKinetics;`.");
    if (r->lookupWordOrDefault("name", "") != name)
        throw std::runtime_error(where + "`name` must be '" + name + "' (the file's name).");
    return r;
}

} // namespace

scalar FilmKinetics::kAmine(scalar T) const { return aAmine * std::exp(-eAmine / T) * 1.0e-6; }
scalar FilmKinetics::kWater(scalar T) const { return aWater * std::exp(-eWater / T) * 1.0e-6; }

scalar FilmKinetics::uncertaintyPercent(scalar T) const
{
    if (uncT.empty()) return 0.0;
    std::size_t best = 0;
    for (std::size_t i = 1; i < uncT.size(); ++i)
        if (std::fabs(uncT[i] - T) < std::fabs(uncT[best] - T)) best = i;
    return uncAAD[best];
}

std::string FilmKinetics::amineCheckReport(scalar* worstIdentity) const
{
    std::ostringstream o;
    if (!termolecular()) return "";
    //  half a unit of the last printed digit: the transcription tolerance
    auto halfDigit = [](scalar v)
    {
        std::ostringstream t; t << std::setprecision(10) << v;
        const std::string str = t.str();
        const auto dot = str.find('.');
        const int dec = (dot == std::string::npos) ? 0 : static_cast<int>(str.size() - dot - 1);
        return 0.5 * std::pow(10.0, -std::max(dec, 1));
    };
    scalar worst = 0.0;
    o << "    identity rows (" << recordName << ", Table 5): eq (42)/(43) at T against the printed value,"
         " judged on half a unit of the printed last digit\n";
    for (const auto& r : identity)
    {
        const scalar ka = kAmine(r.T) * 1.0e6, kw = kWater(r.T) * 1.0e6;
        const scalar ra = std::fabs(ka - r.kAmine) / halfDigit(r.kAmine);
        const scalar rw = std::fabs(kw - r.kWater) / halfDigit(r.kWater);
        worst = std::max({ worst, ra, rw });
        o << "      T " << std::fixed << std::setprecision(2) << r.T << " K: k_RNH2 " << std::setprecision(3) << ka
          << " vs " << r.kAmine << " (" << std::setprecision(2) << ra << " of the band); k_H2O " << std::setprecision(3)
          << kw << " vs " << r.kWater << " (" << std::setprecision(2) << rw << " of the band)\n";
    }
    if (!fitted.empty())
    {
        o << "    fitted rows (Table 4, the per-T constants eqs (42)-(43) regress; scatter, not a test):\n";
        for (const auto& r : fitted)
        {
            const scalar ka = kAmine(r.T) * 1.0e6, kw = kWater(r.T) * 1.0e6;
            o << "      T " << std::fixed << std::setprecision(0) << r.T << " K: k_RNH2 " << std::setprecision(1) << ka
              << " vs " << r.kAmine << " (" << std::showpos << 100.0 * (ka / r.kAmine - 1.0) << " %)" << std::noshowpos
              << "; k_H2O " << kw << " vs " << r.kWater << " (" << std::showpos << 100.0 * (kw / r.kWater - 1.0)
              << " %)" << std::noshowpos << "\n";
        }
    }
    o << std::defaultfloat;
    if (worstIdentity) *worstIdentity = worst;
    return o.str();
}

FilmKinetics FilmKinetics::read(const Dictionary& d, const std::string& who)
{
    FilmKinetics k;
    if (d.found("record"))
    {
        if (d.found("model") || d.found("A") || d.found("B"))
            throw std::runtime_error(who + "`kinetics { record ..; }` takes its constants from the record;"
                " `model`, `A` and `B` written beside it would be a second home for them.");
        const std::string name = d.lookupWord("record");
        std::string path;
        const DictPtr r = findFilmKineticsRecord(name, who, path);
        const std::string where = path + ": ";
        //  The record's `model` word dispatches: absent = PohoreckiMoniuk1988 (C715 E2, CO2-OH-),
        //  `termolecularAmine` = Aboudheir et al. 2003 (C715 E4a, CO2-MEA).
        const std::string model = r->lookupWordOrDefault("model", "PohoreckiMoniuk1988");
        if (model == "termolecularAmine")
        {
            if (d.found("b"))
                throw std::runtime_error(who + "`kinetics { b { } }` beside the record '" + name
                    + "': the termolecular amine law has no ionic-strength terms.");
            for (const char* key : { "kAmine", "kWater", "validity", "uncertainty", "provenance" })
                if (!r->found(key)) throw std::runtime_error(where + "no `" + key + "`.");
            k.model = model;
            k.recordName = name;
            k.recordPath = path;
            k.source = r->subDict("provenance")->lookupWordOrDefault("source", "");
            const auto ka = r->subDict("kAmine"), kw = r->subDict("kWater");
            k.aAmine = ka->lookupScalar("A"); k.eAmine = ka->lookupScalar("E");
            k.aWater = kw->lookupScalar("A"); k.eWater = kw->lookupScalar("E");
            const auto Tw = r->subDict("validity")->lookupList("T");
            if (Tw.size() != 2 || !(Tw[0] < Tw[1]))
                throw std::runtime_error(where + "`validity { T (Tmin Tmax); }`.");
            k.Tmin = Tw[0]; k.Tmax = Tw[1];
            const auto u = r->subDict("uncertainty");
            for (double v : u->lookupList("T")) k.uncT.push_back(v);
            for (double v : u->lookupList("AADpercent")) k.uncAAD.push_back(v);
            if (k.uncT.size() != k.uncAAD.size() || k.uncT.empty())
                throw std::runtime_error(where + "`uncertainty { T (..); AADpercent (..); }` of equal length.");
            if (r->found("checks"))
            {
                const auto c = r->subDict("checks");
                auto rows = [&](const char* key, std::vector<AmineCheckRow>& out)
                {
                    if (!c->found(key)) return;
                    for (const auto& row : c->lookupDictList(key))
                        out.push_back({ row->lookupScalar("T"), row->lookupScalar("kAmine"), row->lookupScalar("kWater") });
                };
                rows("identity", k.identity);
                rows("fitted", k.fitted);
            }
            return k;
        }
        if (model != "PohoreckiMoniuk1988")
            throw std::runtime_error(where + "`model " + model + ";` -- a film-kinetics record is"
                " PohoreckiMoniuk1988 (no `model` word, CO2-OH-) or `model termolecularAmine;` (CO2-MEA).");
        for (const char* key : { "A", "B", "b", "z", "provenance" })
            if (!r->found(key)) throw std::runtime_error(where + "no `" + key + "`.");
        k.model = "PohoreckiMoniuk1988";
        k.A = r->lookupScalar("A");
        k.B = r->lookupScalar("B");
        const auto bd = r->subDict("b");
        const auto zd = r->subDict("z");
        for (const auto& key : bd->keys())
        {
            if (!zd->found(key)) throw std::runtime_error(where + "`b` names '" + key + "' with no valence in `z`.");
            k.b[key] = bd->lookupScalar(key);
            k.z[key] = zd->lookupScalar(key);
        }
        //  `b { <ion> <m3/kmol>; }` beside the record states ions the record does NOT carry (the case's
        //  hypothesis, announced in the report); one the record has is refused (one home).
        if (d.found("b"))
        {
            const auto xd = d.subDict("b");
            for (const auto& key : xd->keys())
            {
                if (k.b.count(key))
                    throw std::runtime_error(who + "`kinetics { b { " + key + " } }`: the record '" + name
                        + "' already carries b for '" + key + "'; one home for a constant.");
                k.b[key] = xd->lookupScalar(key);
                k.statedB.push_back(key);
            }
        }
        k.recordName = name;
        k.recordPath = path;
        k.source = r->subDict("provenance")->lookupWordOrDefault("source", "");
        if (r->found("checks"))
        {
            const auto cd = r->subDict("checks");
            k.checkT = cd->lookupScalar("T");
            k.checkTol = cd->lookupScalar("tolerance");
            for (const auto& row : cd->lookupDictList("rows"))
            {
                CheckRow cr;
                cr.k_kmol = row->lookupScalar("k");
                const auto id = row->subDict("ions");
                for (const auto& ion : id->keys()) cr.ions[ion] = id->lookupScalar(ion);
                k.checks.push_back(std::move(cr));
            }
        }
        return k;
    }
    k.model = d.lookupWordOrDefault("model", "");
    if (k.model != "PohoreckiMoniuk1988")
        throw std::runtime_error(who + "`kinetics { model .. }` is `PohoreckiMoniuk1988` (log10 k ="
            " A - B/T + sum b_ion I_ion, k in m3/(kmol s)); read '" + k.model + "'.  Or `kinetics"
            " { record <name>; }`.");
    if (!d.found("A") || !d.found("B") || !d.found("b"))
        throw std::runtime_error(who + "`kinetics { }` needs `A`, `B` (K) and `b { <ion> <m3/kmol>; }`"
            " (Pohorecki and Moniuk 1988, eq 33-34 and Table 6), or `record <name>;`.");
    k.A = d.lookupScalar("A");
    k.B = d.lookupScalar("B");
    const auto bd = d.subDict("b");
    for (const auto& key : bd->keys()) k.b[key] = bd->lookupScalar(key);
    return k;
}

scalar FilmKinetics::kOH(scalar T, const std::map<std::string, scalar>& ions) const
{
    scalar s = 0.0;
    for (const auto& [ion, c] : ions)
    {
        const auto ib = b.find(ion);
        const auto iz = z.find(ion);
        if (ib == b.end() || iz == z.end())
            throw std::runtime_error("FilmKinetics::kOH: no b or valence for the ion '" + ion + "'");
        s += ib->second * 0.5 * c * iz->second * iz->second;
    }
    return std::pow(10.0, A - B / T + s);
}

std::string FilmKinetics::checkReport(scalar* aadPercent) const
{
    if (checks.empty()) return "";
    std::ostringstream o;
    o << "    k_OH check rows (" << recordName << ", Table 5, 20 C): row, printed, engine, deviation %\n";
    scalar sum = 0.0, worst = 0.0;
    int n = 0;
    for (const auto& r : checks)
    {
        const scalar kc = kOH(checkT, r.ions);
        const scalar dev = 100.0 * (kc / r.k_kmol - 1.0);
        sum += std::fabs(dev);
        worst = std::max(worst, std::fabs(std::log10(kc / r.k_kmol)));
        o << "      " << std::setw(2) << ++n << "  " << std::setprecision(4) << std::setw(8) << r.k_kmol
          << "  " << std::setw(8) << kc << "  " << std::showpos << std::fixed << std::setprecision(1)
          << dev << std::noshowpos << std::defaultfloat << "\n";
    }
    const scalar aad = sum / static_cast<scalar>(n);
    if (aadPercent) *aadPercent = aad;
    o << "    AAD " << std::fixed << std::setprecision(1) << aad << " %, worst |log10 ratio| "
      << std::setprecision(3) << worst << " against the record's band " << checkTol
      << (worst <= checkTol ? "  (inside)" : "  OUTSIDE") << std::defaultfloat << "\n";
    return o.str();
}

ReactiveFilmInterface::ReactiveFilmInterface(const ThermoPackage& thermo, std::size_t solute,
                                             std::size_t solvent, FilmKinetics kin,
                                             ElectrolyteFilmSettings settings, const std::string& who)
    : thermo_(thermo), solute_(solute), solvent_(solvent), kin_(std::move(kin)),
      settings_(settings), who_(who)
{
    if (!thermo.hasReactiveEquilibrium() || !thermo.reactiveEngine())
        throw std::runtime_error(who + "`interface reactiveFilm;` needs a reactive package"
            " (`formulation electrolyteGammaPhi;`).");
    const auto ve = thermo.volatileEquilibrium(solute, 298.15);
    if (!ve)
        throw std::runtime_error(who + "`interface reactiveFilm;`: '" + thermo.comp(solute).name()
            + "' is not a declared volatile of the reactive package.");
    dissolved_ = ve->dissolvedSpecies;
    std::vector<KineticStep> steps;
    if (kin_.termolecular())
    {
        //  C715 E4a: CO2aq + 2 MEA -> MEACOO- + MEAH+ (Aboudheir 2003) holds CO2aq;
        //  the carbamate reversion holds MEACOO, frozen inside the film (kf 0).
        steps = { KineticStep::co2Carbamate(), KineticStep::carbamateReversion() };
        for (std::size_t i = 0; i < thermo.components().size(); ++i)
        {
            const auto vi = thermo.volatileEquilibrium(i, 298.15);
            if (vi && vi->dissolvedSpecies == "MEA") amine_ = i;
        }
        if (amine_ == static_cast<std::size_t>(-1))
            throw std::runtime_error(who + "`kinetics { record " + kin_.recordName + "; }` is the CO2-MEA"
                " law: the package must carry monoethanolamine as a declared volatile dissolving as MEA"
                " (the film takes the amine's diffusivity from the liquid door), e.g. `volatiles ( CO2"
                " water monoethanolamine );` on the Austgen1989 set.");
    }
    else
        steps = { KineticStep::co2Hydroxide() };
    if (steps.front().heldSpecies != dissolved_)
        throw std::runtime_error(who + "`interface reactiveFilm;` holds the gas solute's step kinetic on"
            " CO2aq; the solute '" + thermo.comp(solute).name() + "' dissolves as '" + dissolved_
            + "', not CO2aq.");
    film_ = std::make_unique<FilmSpeciation>(thermo.reactiveEngine()->speciation(), std::move(steps),
                                             thermo.comp(solvent).MW() * 1.0e-3);   // kg/mol, the record's
}

std::vector<std::string> ReactiveFilmInterface::heldSpecies() const
{
    std::vector<std::string> v;
    for (const auto& s : film_->steps()) v.push_back(s.heldSpecies);
    return v;
}

ReactiveFilmInterface::~ReactiveFilmInterface() = default;

void ReactiveFilmInterface::restrictOn(scalar T, const sVector& nApp)
{
    sVector n = nApp;
    const scalar kgw = n[solvent_] * thermo_.comp(solvent_).MW() * 1.0e-3;
    n[solute_] = std::max(n[solute_], 0.01 * kgw);
    const auto ref = thermo_.speciateReactivePlain(T, n);
    ++speciations_;
    film_->restrictOn(ref);
}

ReactiveCell ReactiveFilmInterface::evaluate(const CellInput& in, const ReactiveCell* prev,
                                             const std::string& where) const
{
    ReactiveCell c;
    const std::size_t n = in.xl.size();
    sVector nApp = in.xl;
    nApp[solute_] = std::max(nApp[solute_], 1.0e-7);   // the floor of speciatedBulk (an empty liquid)

    //  ---- the bulk at full equilibrium (seeded from the cell's last state)
    c.bulk = thermo_.speciateReactivePlain(in.T, nApp, (prev && prev->valid) ? &prev->bulk : nullptr);
    ++speciations_;
    if (c.bulk.activityBeyondDomain)
        throw std::runtime_error(who_ + "`interface reactiveFilm;` refused at " + where
            + ": the ionic strength I = " + std::to_string(c.bulk.I) + " mol/kg lies beyond the"
            " activity model's declared domain (" + c.bulk.activityDomainNote + ").");
    c.I = c.bulk.I; c.pH = c.bulk.pH;
    c.closure = speciationElementClosure(thermo_, c.bulk, nApp, solvent_, who_);

    //  ---- kg of water per m3 and the bulk concentrations
    scalar mass = 0.0;
    for (std::size_t i = 0; i < n; ++i) mass += nApp[i] * thermo_.comp(i).MW();
    const scalar wWater = nApp[solvent_] * thermo_.comp(solvent_).MW() / mass;
    const scalar kgwPerM3 = in.rhoL * wWater;
    const auto ve = thermo_.volatileEquilibrium(solute_, in.T);
    const scalar K = std::pow(10.0, ve->log10K);
    scalar aFree = 0.0;
    for (const auto& r : c.bulk.rows)
        if (r.name == dissolved_) { c.mFree = r.molality; aFree = r.activity; }
    c.pStar_Pa = kAtm * aFree / K;
    c.kgwPerM3 = kgwPerM3;
    c.pStarPerActivity = kAtm / K;

    ElectrolyteFilmProblem pb;
    if (kin_.termolecular())
    {
        //  ---- k_RNH2, k_H2O (Aboudheir et al. 2003 eq 42-43), m6/(mol2 s); the
        //  reversion step frozen in the film.  Outside the data's window: announced.
        c.kf = kin_.kAmine(in.T);
        c.extrapolated = (in.T < kin_.Tmin || in.T > kin_.Tmax);
        pb.kf = { c.kf, 0.0 };
        pb.kfExtra = { { kin_.kWater(in.T) }, {} };
    }
    else
    {
    //  ---- k_f (Pohorecki and Moniuk 1988 eq 33-34), I_ion in kmol/m3
    scalar sumbI = 0.0;
    for (const auto& r : c.bulk.rows)
    {
        if (r.z == 0.0 || !(r.molality > 0.0)) continue;
        const scalar Iion = 0.5 * r.molality * kgwPerM3 * 1.0e-3 * r.z * r.z;
        const auto it = kin_.b.find(r.name);
        if (it == kin_.b.end())
        {
            if (r.molality * r.z * r.z * 0.5 > 1.0e-3 * c.bulk.I)
                throw std::runtime_error(who_ + "`kinetics { b { } }` declares no b for the ion '"
                    + r.name + "', which carries " + std::to_string(0.5 * r.molality * r.z * r.z / c.bulk.I)
                    + " of the bulk ionic strength at " + where + " (eq 33 of Pohorecki and Moniuk"
                    " 1988 sums every ion).  Declare it (Table 6), or state 0 with its reason.");
            continue;
        }
        sumbI += it->second * Iion;
    }
    c.log10kRatio = sumbI;
    c.kf = std::pow(10.0, kin_.A - kin_.B / in.T + sumbI) * 1.0e-3;   // m3/(mol s)
    pb.kf = { c.kf };
    }

    //  ---- the film problem
    pb.film = film_.get();
    pb.T = in.T; pb.kL = in.kL; pb.kgwPerM3 = kgwPerM3;
    pb.bulk = film_->split(c.bulk);
    const auto fac = liquidProperty::ionDiffusivityFactor(thermo_, in.T, static_cast<long>(solvent_));
    const scalar Damine = kin_.termolecular()
        ? liquidProperty::soluteDiffusivity(thermo_, in.T, amine_, solvent_).value : 0.0;
    for (const auto& r : c.bulk.rows)
    {
        if (r.name == dissolved_) { pb.D[r.name] = in.DL; continue; }
        //  MEA and its two ions: the amine's D (no measured D of MEAH+ or MEACOO- in a
        //  loaded solution; design 7.6.4, announced in the report).
        if (kin_.termolecular() && (r.name == "MEA" || r.name == "HMEA" || r.name == "MEACOO"))
        { pb.D[r.name] = Damine; continue; }
        scalar D0 = 0.0;
        try { D0 = electrolyte::ionD0(SpeciesId(r.name)); }
        catch (const std::exception& e)
        {
            throw std::runtime_error(who_ + "`interface reactiveFilm;`: the film transports '" + r.name
                + "' and needs its diffusivity: " + e.what());
        }
        pb.D[r.name] = D0 * fac.value;
    }
    c.D = pb.D;
    pb.gasHeld = 0;
    pb.kG = in.kG;
    pb.CGb = in.ybar * in.cG * 1.0e3;                                  // mol/m3
    pb.mcActivity = in.cG * 1.0e3 * kAtm / (K * in.P);                 // C_G,I per unit a_0

    c.Damine = Damine;
    const bool warmOk = prev && prev->valid && prev->film.converged
        && std::fabs(c.kf / prev->kf - 1.0) < 0.3;
    try
    {
        ++filmSolves_;
        c.film = solveElectrolyteFilm(pb, settings_, warmOk ? &prev->film : nullptr);
        c.warm = warmOk;
        if (!warmOk) ++coldStarts_;
    }
    catch (const std::exception& e)
    {
        if (!warmOk)
            throw std::runtime_error(who_ + "the electrolyte film does not solve at " + where + ": " + e.what());
        ++filmSolves_; ++coldStarts_;
        c.film = solveElectrolyteFilm(pb, settings_, nullptr);
        c.warm = false;
    }
    c.J0 = c.film.J0; c.E = c.film.E; c.Ha = c.film.Ha; c.kprime = c.film.kprime;
    c.Da_b = c.kprime * in.hL / (in.kL * in.ae);
    if (c.Ha < kHaBound && c.Da_b < kDaBound)
    {
        std::ostringstream o;
        o << who_ << "`interface reactiveFilm;` refused at " << where << ": Ha = " << c.Ha
          << " < " << kHaBound << " AND Da_b = k' h_L / (k_L a_e) = " << c.Da_b << " < " << kDaBound
          << ".  The reaction neither completes in the film nor keeps the holdup at equilibrium, so the"
             " bulk-equilibrium hypothesis (design 7.3.1) is not supported: unreacted CO2aq would"
             " accumulate in the holdup, a regime this unit does not represent (the bound 10 is a"
             " declared modelling bound).  Raise the hydroxide concentration, or the slow regime is"
             " out of this model.";
        throw std::runtime_error(o.str());
    }
    c.valid = true;
    return c;
}

} // namespace packed
} // namespace Choupo
