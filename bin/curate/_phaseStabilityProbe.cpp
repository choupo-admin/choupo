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
    _phaseStabilityProbe  (a curation probe, not a shipped binary)

Description
    The engine's OWN tangent-plane test (solver::michelsenTPD,
    src/solver/StabilityTest.H) asked about a phase a run PUBLISHED, for
    bin/curate/check_phase_stability.py (BACKLOG C1003; the defect it exists
    for is C1002: a single vapour published 0.4 K above the three-phase
    temperature of water + benzene, with the water partial pressure above
    the water vapour pressure).

        _phaseStabilityProbe <caseDir> <requestFile>

    The package is built from the case's own constant/thermoPhysPropDict, as
    _columnThermoProbe builds it.  One request per line:

        <id> <variant|-> <V|L> <T K> <P Pa> <z_1 ... z_n>   (component order of the package)

    `variant` is the unit's own `thermo <name>;` selector (a named variant of
    the case's system, merged by the engine's own mergeThermoOverride, as the
    flowsheet does for that unit); `-` is the case's package as declared.

    For each request the GIVEN phase (a vapour or a liquid of composition z)
    is tested against trial phases of BOTH kinds:

      phi-phi package   reference = EosTrialPhase on the given phase's root,
                        trial = EosTrialPhase(lowerGibbs): one test covers a
                        liquid and a vapour trial (SaturationVerdict.H does
                        the same).
      gamma-phi package the test needs only the DIFFERENCE of the logarithms
                        of the fugacity coefficients of the trial phase at w
                        and of the given phase at z, and the engine's K door
                        is that difference:
                            vapour given, liquid trial   ln K_i(T, P, x = w, y = z)
                            liquid given, vapour trial  -ln K_i(T, P, x = z, y = w)
                            liquid given, liquid trial   ln K_i(T, P, w, z) - ln K_i(T, P, z, z)
                        (ThermoPackage::Kvec; no model is evaluated here).
                        A vapour is not tested against a vapour trial.

    The test runs on the components PRESENT in the given phase (z_i > 0); a
    vapour trial also leaves out a component whose K is zero (nonvolatile).
    The threshold is the engine's own, solver::tmRefusalThreshold, printed
    in the header line `tol`; nothing is judged here.  Output, between
    <<<PROBE and PROBE>>>:

        tol <tmRefusalThreshold>
        components <name_1 ... name_n>
        T <id> <trial L|V|EOS> <tmMin> <unstable 0|1> <starts> <y_1 ... y_n>
        N <id> <trial> <reason>            the test was not run, by name

    A reactive or electrolyte package is answered `N` for every request (the
    K door is the molecular one).
\*---------------------------------------------------------------------------*/

#include "core/Dictionary.H"
#include "core/distribution/SizeDistribution.H"
#include "solver/StabilityTest.H"
#include "thermo/Database.H"
#include "thermo/PropertyContext.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoOverride.H"
#include "thermo/ThermoPackageBuilder.H"
#include "thermo/SurfaceTensionModel.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/AqueousVolumetric.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/henrysLaw/HenrysLawRegistry.H"
#include "thermo/phase/Phase.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/solution/SolutionRegistry.H"
#include "thermo/transport/DiffusivityModel.H"
#include "thermo/transport/LiquidConductivityModel.H"
#include "thermo/transport/LiquidDiffusivityModel.H"
#include "thermo/transport/LiquidViscosityModel.H"
#include "thermo/transport/ThermalConductivityModel.H"
#include "thermo/transport/TransportModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/liquidProperty/DensityMethod.H"

#include <cmath>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include <sstream>
#include <string>
#include <vector>

using namespace Choupo;
namespace fs = std::filesystem;

namespace
{

//  The K door as a trial phase of the tangent-plane test, on the subset
//  `act` of the package's components (file header).
class KDoorPhase : public solver::TrialPhase
{
public:
    enum class Mode { zero, liquidOverVapour, vapourOverLiquid, liquidOverLiquid };

    KDoorPhase(const ThermoPackage& thermo, scalar T, scalar P, Mode mode,
               const std::vector<std::size_t>& act, const sVector& givenFull)
        : thermo_(thermo), T_(T), P_(P), mode_(mode), act_(act), given_(givenFull) {}

    bool lnCoefficient(const sVector& w, sVector& lnC) const override
    {
        lnC.assign(w.size(), 0.0);
        if (mode_ == Mode::zero) return true;
        sVector full(thermo_.n(), 0.0);
        for (std::size_t k = 0; k < act_.size(); ++k) full[act_[k]] = w[k];
        try
        {
            const sVector K = (mode_ == Mode::vapourOverLiquid)
                ? thermo_.Kvec(T_, P_, given_, full)
                : thermo_.Kvec(T_, P_, full, given_);
            for (std::size_t k = 0; k < act_.size(); ++k)
            {
                const scalar v = K[act_[k]];
                if (!(v > 0.0) || !std::isfinite(v)) return false;
                lnC[k] = (mode_ == Mode::vapourOverLiquid) ? -std::log(v) : std::log(v);
            }
        }
        catch (const std::exception&) { return false; }
        return true;
    }

private:
    const ThermoPackage&            thermo_;
    scalar                          T_, P_;
    Mode                            mode_;
    const std::vector<std::size_t>& act_;
    const sVector&                  given_;
};

void report(std::ostream& out, const std::string& id, const std::string& trial,
            const solver::StabilityResult& r, const std::vector<std::size_t>& act,
            std::size_t n)
{
    sVector y(n, 0.0);
    for (std::size_t k = 0; k < act.size() && k < r.trialY.size(); ++k) y[act[k]] = r.trialY[k];
    out << "T " << id << " " << trial << " " << r.tmMin << " " << (r.unstable ? 1 : 0)
        << " " << r.starts;
    for (auto v : y) out << " " << v;
    out << "\n";
}

std::string oneLine(std::string w)
{
    for (auto& c : w) if (c == '\n') c = ' ';
    return w;
}

}  // namespace

int main(int argc, char** argv)
{
    if (argc != 3)
    {
        std::cerr << "usage: _phaseStabilityProbe <caseDir> <requestFile>\n";
        return 2;
    }
    const std::string requestPath = fs::absolute(argv[2]).string();
    try
    {
        SizeDistribution::registerBuiltins();
        VaporPressureModel::registerBuiltins();
        ActivityModel::registerBuiltins();
        electrolyte::AqueousActivity::registerBuiltins();
        electrolyte::AqueousVolumetricModel::registerBuiltins();
        PureFluidModel::registerBuiltins();
        liquidProperty::DensityMethod::registerBuiltins();
        EquationOfState::registerBuiltins();
        TransportModel::registerBuiltins();
        SurfaceTensionModel::registerBuiltins();
        ThermalConductivityModel::registerBuiltins();
        DiffusivityModel::registerBuiltins();
        LiquidViscosityModel::registerBuiltins();
        LiquidConductivityModel::registerBuiltins();
        LiquidDiffusivityModel::registerBuiltins();
        HeatCapacityModel::registerBuiltins();
        Phase::registerBuiltins();

        fs::path dataRoot;
        if (const char* env = std::getenv("CHOUPO_HOME"))
            dataRoot = fs::path(env) / "data";
        fs::current_path(argv[1]);
        thermoAnnounceLevel() = 0;
        Database db(dataRoot.empty() ? "" : dataRoot.string());
        HenrysLawRegistry::loadFrom(dataRoot.string());
        SolutionRegistry::loadFrom(dataRoot.string());

        const std::string pkgPath = "constant/thermoPhysPropDict";
        auto sel = Dictionary::fromFile(pkgPath);
        ChemistrySystem chem = resolveChemistryContext(
            fs::path(pkgPath).parent_path().string());
        if (sel->found("inherits"))
        {
            std::set<std::string> visited;
            sel = resolvePropertyContext(
                fs::path(pkgPath).parent_path().string(), visited);
        }
        //  One package per selector, built when first asked for.
        std::map<std::string, std::unique_ptr<ThermoPackage>> packages;
        std::map<std::string, std::string> buildError;
        auto packageOf = [&](const std::string& variant) -> const ThermoPackage*
        {
            auto it = packages.find(variant);
            if (it != packages.end()) return it->second.get();
            try
            {
                DictPtr system = sel;
                if (variant != "-")
                    system = mergeThermoOverride(sel,
                        propertyVariants::body(sel, variant, "_phaseStabilityProbe"),
                        "_phaseStabilityProbe");
                packages[variant] = std::make_unique<ThermoPackage>(
                    ThermoPackageBuilder::build(system, db, chem.present ? &chem : nullptr));
            }
            catch (const std::exception& e)
            {
                packages[variant] = nullptr;
                buildError[variant] = oneLine(e.what());
            }
            return packages[variant].get();
        };
        const ThermoPackage* base = packageOf("-");
        if (!base) throw std::runtime_error(buildError["-"]);
        const std::size_t n = base->n();

        std::ifstream in(requestPath);
        std::ostringstream out;
        out.precision(12);
        out << "tol " << solver::tmRefusalThreshold << "\n";
        out << "components";
        for (std::size_t i = 0; i < n; ++i) out << " " << base->comp(i).name();
        out << "\n";
        std::string line;
        while (std::getline(in, line))
        {
            if (line.empty()) continue;
            std::istringstream ls(line);
            std::string id, variant, kind;
            scalar T = 0.0, P = 0.0;
            ls >> id >> variant >> kind >> T >> P;
            sVector zf(n, 0.0);
            for (std::size_t k = 0; k < n; ++k) ls >> zf[k];
            if (!ls) { out << "N " << id << " - malformed request\n"; continue; }
            const ThermoPackage* pkg = packageOf(variant);
            if (!pkg)
            { out << "N " << id << " - the variant's package was not built: " << buildError[variant] << "\n"; continue; }
            const ThermoPackage& thermo = *pkg;
            if (thermo.n() != n) { out << "N " << id << " - the variant changes the component list\n"; continue; }
            const bool phiPhi = thermo.vleWorld() == "phiPhi" && thermo.hasEos();
            if (thermo.hasReactiveEquilibrium()) { out << "N " << id << " - reactive package\n"; continue; }
            if (thermo.hasElectrolyte())         { out << "N " << id << " - electrolyte package\n"; continue; }

            scalar s = 0.0;
            std::vector<std::size_t> act;
            for (std::size_t i = 0; i < n; ++i) if (zf[i] > 0.0) { act.push_back(i); s += zf[i]; }
            if (act.size() < 1 || !(s > 0.0)) { out << "N " << id << " - empty composition\n"; continue; }
            for (auto& v : zf) v /= s;
            sVector z(act.size());
            for (std::size_t k = 0; k < act.size(); ++k) z[k] = zf[act[k]];
            const bool vapourGiven = kind == "V";
            const solver::StabilityStarts starts;

            if (phiPhi)
            {
                try
                {
                    if (act.size() != n)
                    { out << "N " << id << " EOS a component is absent from the phase\n"; continue; }
                    const EquationOfState& eos = thermo.eos();
                    const solver::EosTrialPhase reference(eos, T, P,
                        vapourGiven ? solver::EosRoot::vapour : solver::EosRoot::liquid);
                    const solver::EosTrialPhase trial(eos, T, P, solver::EosRoot::lowerGibbs);
                    report(out, id, "EOS",
                           solver::michelsenTPD(reference, trial, z, starts,
                                                solver::tmRefusalThreshold), act, n);
                }
                catch (const std::exception& e)
                { out << "N " << id << " EOS " << oneLine(e.what()) << "\n"; }
                continue;
            }

            using Mode = KDoorPhase::Mode;
            const KDoorPhase zero(thermo, T, P, Mode::zero, act, zf);
            //  liquid trial
            try
            {
                if (vapourGiven)
                {
                    const KDoorPhase trial(thermo, T, P, Mode::liquidOverVapour, act, zf);
                    sVector probe;
                    if (!trial.lnCoefficient(z, probe))
                        out << "N " << id << " L the K door has no value at the phase (a component with K = 0 or outside the model)\n";
                    else
                        report(out, id, "L",
                               solver::michelsenTPD(zero, trial, z, starts,
                                                    solver::tmRefusalThreshold), act, n);
                }
                else if (act.size() < 2)
                    out << "N " << id << " L one component\n";
                else
                {
                    const KDoorPhase liquid(thermo, T, P, Mode::liquidOverLiquid, act, zf);
                    sVector probe;
                    if (!liquid.lnCoefficient(z, probe))
                        out << "N " << id << " L the K door has no value at the phase (a component with K = 0 or outside the model)\n";
                    else
                        report(out, id, "L",
                               solver::michelsenTPD(liquid, liquid, z, starts,
                                                    solver::tmRefusalThreshold), act, n);
                }
            }
            catch (const std::exception& e)
            { out << "N " << id << " L " << oneLine(e.what()) << "\n"; }

            //  vapour trial (a liquid given only)
            if (vapourGiven) continue;
            try
            {
                const sVector K0 = thermo.Kvec(T, P, zf, zf);
                std::vector<std::size_t> vol;
                scalar sv = 0.0;
                for (auto i : act)
                    if (K0[i] > 0.0 && std::isfinite(K0[i])) { vol.push_back(i); sv += zf[i]; }
                if (vol.empty()) { out << "N " << id << " V no volatile component\n"; continue; }
                //  The tangent plane is drawn at the liquid; the vapour trial
                //  lives on its volatile components.  z_i enters d_i = ln z_i
                //  as the liquid's own mole fraction, so it is NOT renormalised.
                sVector zv(vol.size());
                for (std::size_t k = 0; k < vol.size(); ++k) zv[k] = zf[vol[k]];
                const KDoorPhase zeroV(thermo, T, P, Mode::zero, vol, zf);
                const KDoorPhase trial(thermo, T, P, Mode::vapourOverLiquid, vol, zf);
                report(out, id, "V",
                       solver::michelsenTPD(zeroV, trial, zv, starts,
                                            solver::tmRefusalThreshold), vol, n);
            }
            catch (const std::exception& e)
            { out << "N " << id << " V " << oneLine(e.what()) << "\n"; }
        }
        std::cout << "<<<PROBE\n" << out.str() << "PROBE>>>\n";
    }
    catch (const std::exception& e)
    {
        std::cerr << "_phaseStabilityProbe: " << e.what() << "\n";
        return 1;
    }
    return 0;
}
