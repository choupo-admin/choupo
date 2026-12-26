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

#include "PsychrometricChart.H"
#include "thermo/PropertyDomainError.H"

#include "core/Advisory.H"
#include "thermo/Component.H"
#include "thermo/ThermoPackage.H"
#include "core/TransportGroups.H"
#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <vector>
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

#include "thermo/RecordResolver.H"
#include "unitOperations/heatTransfer/Psychrometry.H"
namespace Choupo {

namespace {

const Component* byName(const ThermoPackage& t, const std::string& nm)
{
    for (const auto& c : t.components()) if (c.name() == nm) return &c;
    return nullptr;
}

// Mass-basis ideal-gas Cp [J/(kg.K)] from the molar model and MW [g/mol].
double cpMass(const Component& c, double T_K)
{
    return c.cpIdealGas().Cp(T_K) / c.MW() * 1000.0;
}

//  A chart bound in DEGREES CELSIUS (C454 family 13).  `TminC`/`TmaxC` were
//  written bare in degC; the parser reads `0 C;` AFFINELY to 273.15 K, which
//  the chart then used as 273.15 degC.  Bare keeps the legacy degC; a declared
//  temperature (C, K, F ...) is read as a temperature (SI K) and expressed in
//  degC.  `lookupScalarIn` refuses an affine working unit, hence this helper.
double readCelsius(const Dictionary& d, const std::string& key, double def)
{
    if (!d.found(key)) return def;
    if (!d.hasDimensions(key)) return d.lookupScalar(key);   // bare: degC
    return d.lookupScalar(key, Dims::temperature) - 273.15;  // declared: K -> degC
}

} // namespace

int PsychrometricChart::run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    const std::string carrierN     = dict->lookupWord("carrier");
    const std::string condensableN = dict->lookupWord("condensable");
    const Component* carrier     = byName(thermo, carrierN);
    const Component* cond        = byName(thermo, condensableN);
    if (!carrier)
        throw std::runtime_error("psychrometricChart: carrier '" + carrierN
            + "' is not a component of the thermoPackage");
    if (!cond)
        throw std::runtime_error("psychrometricChart: condensable '" + condensableN
            + "' is not a component of the thermoPackage");
    if (!cond->hasVaporPressure())
        throw std::runtime_error("psychrometricChart: condensable '" + condensableN
            + "' has no vapour-pressure model (needed for the humidity curves)");

    const double P   = dict->lookupScalarOrDefault("P", 101325.0);     // Pa
    // Cap the curves at a sane vapour mole fraction: as T -> boiling, P_sat -> P
    // and Y -> infinity (the gas becomes pure vapour -- a useless asymptote, the
    // "150 kg/kg" artefact).  Real charts stop at Y ~ 1 (vapour fraction ~0.65),
    // letting the saturation curve exit the top.  Pair-agnostic.
    const double PV_CAP = 0.65 * P;
    const double Mc  = carrier->MW();
    const double Mv  = cond->MW();
    const double ratio = Mv / Mc;                                       // (M_v/M_c)
    const double TminC = readCelsius(*dict, "TminC", 0.0);
    const double TmaxC = readCelsius(*dict, "TmaxC", 150.0);
    std::size_t n = 80;
    if (dict->found("grid") && dict->subDict("grid")->found("n"))
        n = std::max<std::size_t>(8, static_cast<std::size_t>(dict->subDict("grid")->lookupScalar("n")));

    //  CURVE IDENTITY (2026-11-25, third external review): the adiabatic and
    //  wet-bulb anchors were keyed with static_cast<int>, so `wetBulb (20.1
    //  20.9)` gave two curves both named `adiabatic:20` and the GUI joined
    //  them.  Every family now keys on rhLabel (the value as given; an
    //  integer prints as before, so existing keys are unchanged).
    //  LABEL THE CURVE WITH THE VALUE GIVEN, not a truncation of it.  The
    //  list is in PERCENT, and `static_cast<int>` collapsed anything below 1
    //  to the same "rh:0" -- so a user writing fractions (0.2 0.4 0.6 0.8,
    //  the other natural reading of "relative humidity") got FOUR curves all
    //  named rh:0, drawn on top of each other, and a chart that looked like
    //  it had one line.  Plausible and wrong, with nothing said.
    auto rhLabel = [](double phi)
    {
        std::ostringstream o;
        o << std::defaultfloat << phi;      // 60 -> "60", 0.2 -> "0.2"
        return o.str();
    };
    std::vector<double> rhList;
    if (dict->found("relativeHumidity")) rhList = dict->lookupList("relativeHumidity");
    else rhList = { 10, 20, 30, 40, 50, 60, 70, 80, 90 };

    std::vector<double> wbList;
    if (dict->found("wetBulb")) wbList = dict->lookupList("wetBulb");

    auto outDict = dict->subDict("output");
    const std::string outFile_ = outDict->lookupWord("file");
    records::refuseStandardsWrite("psychrometricChart", "file", outFile_);
    std::ofstream csv(outFile_);
    if (!csv.is_open())
        throw std::runtime_error("psychrometricChart: cannot open output file");
    csv << "T_C,Y,curve\n";
    csv << std::fixed << std::setprecision(6);
    carrier_ = carrierN; condensable_ = condensableN; P_Pa_ = P;
    tables_.clear(); curves_.clear(); diag_.clear();
    PublishedTable tab;
    tab.name = "chart";
    tab.description = "one row per point of every curve: dry-bulb T_C, humidity ratio Y, and the curve as family (0 saturation, 1 relative humidity, 2 adiabatic-saturation, 3 true wet-bulb) and param (phi in per cent, or the anchor temperature in degC)";
    tab.columns = { { "T_C", "degC" }, { "Y", "kg/kg" }, { "family", "-" }, { "param", "-" } };
    auto note = [&](int family, double param)
    {
        const std::pair<int, double> key{ family, param };
        if (std::find(curves_.begin(), curves_.end(), key) == curves_.end()) curves_.push_back(key);
    };

    const std::size_t iCond = thermo.indexOf(condensableN);
    auto psat = [&](double T_K) -> double {
        try { return thermo.Psat(iCond, T_K); } catch (const std::exception&) { rethrowHardRefusal(); return -1.0; }
    };
    auto Ysat = [&](double T_K) -> double {
        const double pv = psat(T_K);
        if (pv <= 0.0 || pv >= PV_CAP) return -1.0;  // past the sane vapour-fraction cap
        return ratio * pv / (P - pv);
    };

    const double dT = (TmaxC - TminC) / static_cast<double>(n - 1);

    // -- saturation (phi = 100%) + relative-humidity curves -------------------
    for (std::size_t k = 0; k < n; ++k)
    {
        const double Tc_ = TminC + dT * static_cast<double>(k);
        const double T_K = Tc_ + 273.15;
        const double pv = psat(T_K);
        if (pv <= 0.0) continue;
        if (pv < PV_CAP)
        {
            csv << Tc_ << "," << ratio * pv / (P - pv) << ",saturation\n";
            tab.rows.push_back({ Tc_, ratio * pv / (P - pv), 0.0, 0.0 }); note(0, 0.0);
            //  Pin the ceiling at BOTH ends of the declared range.  Y_sat is
            //  ratio * Psat/(P - Psat), so it moves with the vapour-pressure
            //  model AND with `ratio` -- the molar-mass ratio of the DECLARED
            //  carrier.  That second dependence is the reason this chart is
            //  computed rather than copied: with N2 as carrier Y_sat(60 C) is
            //  0.1586, where a printed AIR chart reads 0.152.
            {
                const double ys = ratio * pv / (P - pv);
                if (!diag_.count("Y_sat_first")) diag_["Y_sat_first"] = ys;
                diag_["Y_sat_last"] = ys;
                diag_["nSaturationPoints"] = diag_["nSaturationPoints"] + 1.0;
            }
        }
        for (double phi : rhList)
        {
            const double pvp = (phi / 100.0) * pv;
            if (pvp > 0.0 && pvp < PV_CAP)
                csv << Tc_ << "," << ratio * pvp / (P - pvp)
                    << ",rh:" << rhLabel(phi) << "\n";
            if (pvp > 0.0 && pvp < PV_CAP)
            {
                tab.rows.push_back({ Tc_, ratio * pvp / (P - pvp), 1.0, phi }); note(1, phi);
            }
            diag_["nRhCurves"] = static_cast<double>(rhList.size());
        }
    }

    //  THE LATENT HEAT of the chart [J/kg]: the package's vapour less liquid
    //  into the carrier saturated at T (`psychrometry::latentHeat`, W1c), the
    //  one the dryers and the cooling tower balance with.
    auto lamAt = [&](double T_K) -> double
    {
        std::size_t iV = 0;
        sVector yDry(thermo.n(), 0.0);
        for (std::size_t i = 0; i < thermo.n(); ++i)
        {
            if (&thermo.comp(i) == cond)    iV = i;
            if (&thermo.comp(i) == carrier) yDry[i] = 1.0;
        }
        return psychrometry::latentHeat(thermo, iV, yDry, T_K, P);
    };

    // -- adiabatic-saturation (wet-bulb) lines -- the drying tool -------------
    const bool canWB = carrier->hasCpIdealGas() && cond->hasCpIdealGas()
                    && cond->Hvap_Tb() > 0.0 && cond->Tc() > 0.0;
    if (!wbList.empty() && !canWB)
    {
        //  RIDE THE ADVISORY LOG, not only the console: the GUI's caveat
        //  band reads AdvisoryLog, so a console-only explanation left the
        //  chart visibly thinner with no visible reason (found 2026-08-31
        //  when the `air` carrier -- imported without an ideal-gas Cp --
        //  drew only saturation and RH and the reader had to guess why).
        const std::string why =
            "psychrometric chart: adiabatic-saturation and wet-bulb"
            " families SKIPPED -- carrier '" + carrierN + "' or condensable"
            " '" + condensableN + "' lacks an ideal-gas Cp, or the"
            " condensable lacks Hvap/Tc.  The chart shows only saturation"
            " and relative-humidity curves.";
        AdvisoryLog::instance().add("props", "warning",
                                    "psychro families", why);
        if (verbosity >= 1)
            std::cerr << "[psychro] " << why << "\n";
    }
    std::size_t nAdiabaticDrawn = 0;
    if (canWB)
        for (double TasC : wbList)
        {
            const double Tas_K = TasC + 273.15;
            const double Yas = Ysat(Tas_K);
            if (Yas < 0.0) continue;                       // T_as past boiling
            const double lam = lamAt(Tas_K);   // J/kg
            if (lam <= 0.0) continue;
            const double cpc = cpMass(*carrier, Tas_K);
            const double cpv = cpMass(*cond,    Tas_K);
            // The line starts saturated at (T_as, Y_as) and runs to higher T / lower Y.
            for (std::size_t k = 0; k < n; ++k)
            {
                const double Tc_ = TasC + (TmaxC - TasC) * static_cast<double>(k) / static_cast<double>(n - 1);
                if (Tc_ < TasC) continue;
                double cs = cpc + Yas * cpv;               // humid heat (iterate once for Y)
                double Y  = Yas - cs * (Tc_ - TasC) / lam;
                cs = cpc + (Y > 0 ? Y : 0.0) * cpv;
                Y  = Yas - cs * (Tc_ - TasC) / lam;
                if (Y < 0.0) break;
                csv << Tc_ << "," << Y << ",adiabatic:" << rhLabel(TasC) << "\n";
                tab.rows.push_back({ Tc_, Y, 2.0, TasC });
                note(2, TasC);
                if (k == 0) ++nAdiabaticDrawn;
                //  The adiabatic line's END is where the latent-heat term has
                //  done its work; it moves with Hvap and with the moist-gas
                //  heat capacity, neither of which the saturation anchors see.
                diag_["Y_adiabatic_last"] = Y;
            }
        }

    //  COUNT WHAT WAS DRAWN, UNDER THE NAME OF THE FAMILY THAT WAS DRAWN.
    //
    //  This used to be `diag_["nWetBulbCurves"]`, assigned INSIDE the
    //  adiabatic loop from the REQUESTED list length.  Three things were
    //  wrong at once: it named the family it was not counting, it reported a
    //  request rather than a result, and it was the only number any golden
    //  could reach -- so psychro01, the corpus's only psychrometric witness,
    //  has been pinning `nWetBulbCurves 3` while emitting ZERO `wetbulb:`
    //  rows.  A golden pinning that key could not have seen the Lewis family
    //  appear or disappear, which is exactly what it looked like it was for.
    diag_["nAdiabaticCurves"] = static_cast<double>(nAdiabaticDrawn);

    // -- TRUE wet-bulb lines via the Lewis number (Chilton-Colburn) ----------
    // T_wb equals the adiabatic-saturation T ONLY when Le = alpha/D_AB ~ 1
    // (air-water, a near-coincidence).  For other pairs Le != 1 and the wet-bulb
    // line's slope is scaled by Le^(2/3) -- the two visibly diverge.  Needs gas
    // diffusivity (Fuller) + thermal conductivity (Eucken) in the package.
    //  A FAMILY THAT DRAWS NOTHING MUST SAY SO.  Every exit below was a bare
    //  `continue`: the block could be entered, iterate over all its requested
    //  temperatures, emit not one row, and leave no trace anywhere -- no
    //  diagnostic, no console line, nothing in the CSV.  Silence then meant
    //  three different things at once (the transport models were absent; they
    //  were present and one of them refused; the family was drawn) and a
    //  reader could not tell which.  So: count what is drawn, count each
    //  reason a curve was skipped, and publish both.
    std::size_t nTrueWetBulbDrawn = 0;
    std::size_t skipYas = 0, skipLatent = 0, skipTransport = 0, skipThrew = 0;
    const bool transportAvailable =
        thermo.hasDiffusivity() && thermo.hasThermalConductivity();
    if (canWB && transportAvailable)
    {
        std::size_t iC = 0, iV = 0;
        for (std::size_t i = 0; i < thermo.n(); ++i)
        {
            if (&thermo.comp(i) == carrier) iC = i;
            if (&thermo.comp(i) == cond)    iV = i;
        }
        sVector yC(thermo.n(), 0.0); yC[iC] = 1.0;       // carrier-dominated gas
        constexpr double R = 8.314462618;
        for (double TasC : wbList)
        {
            const double Tas_K = TasC + 273.15;
            const double Yas = Ysat(Tas_K);
            if (Yas < 0.0) { ++skipYas; continue; }
            const double lam = lamAt(Tas_K);   // J/kg
            if (lam <= 0.0) { ++skipLatent; continue; }
            const double cpc = cpMass(*carrier, Tas_K);
            const double cpv = cpMass(*cond, Tas_K);
            double Le;
            try
            {
                const double Dab = thermo.diffusivityGas(Tas_K, P, iV, iC);   // m^2/s
                const double kg  = thermo.thermalConductivityGas(Tas_K, yC);  // W/(m K)
                const double rho = P * (Mc / 1000.0) / (R * Tas_K);           // kg/m^3
                const double alpha = dimensionless::thermalDiffusivity(kg, rho, cpc);   // m^2/s
                if (Dab <= 0.0 || alpha <= 0.0) { ++skipTransport; continue; }
                Le = dimensionless::lewis(alpha, Dab);
            }
            catch (const std::exception&) { rethrowHardRefusal(); ++skipThrew; continue; }
            const double cs = cpc + Yas * cpv;
            const double slope = cs * std::pow(Le, 2.0 / 3.0) / lam;   // Le^(2/3) factor
            for (std::size_t k = 0; k < n; ++k)
            {
                const double Tc_ = TasC + (TmaxC - TasC) * static_cast<double>(k) / static_cast<double>(n - 1);
                const double Y = Yas - slope * (Tc_ - TasC);
                if (Y < 0.0) break;
                csv << Tc_ << "," << Y << ",wetbulb:" << rhLabel(TasC) << "\n";
                tab.rows.push_back({ Tc_, Y, 3.0, TasC });
                note(3, TasC);
                if (k == 0)
                {
                    ++nTrueWetBulbDrawn;
                    //  Le is the WHOLE point of this family: at Le = 1 it lies
                    //  exactly on the adiabatic line and the two are one
                    //  quantity; away from 1 they diverge, and a reader with
                    //  only the curves cannot tell which situation is on the
                    //  chart.  Published so a golden reads the separation and
                    //  not merely that something was drawn.
                    diag_["Lewis_last"] = Le;
                }
            }
        }
    }

    diag_["nTrueWetBulbCurves"] = static_cast<double>(nTrueWetBulbDrawn);

    // -- ONE STATE POINT (optional `state { T 30; RH 50; }` or `{ T; Y; }`) ----
    //  A student asks "what is the dew point of air at 30 C and 50 % RH?".  The
    //  chart answered with curves only, and the reading was done by hand.  The
    //  point is computed HERE, from the same psat / latent-heat / humid-heat
    //  relations the curves use, so the GUI only draws it:
    //    Y        from p_v = RH * Psat(T)   (or given directly)
    //    dew      T at which Psat(T) = p_v  (bisection)
    //    wet bulb T_as on the adiabatic-saturation line through (T, Y); when the
    //             package can form Le, also the true wet bulb (slope * Le^(2/3))
    //    h        kJ per kg DRY carrier, datum: liquid condensable and carrier at
    //             0 C:  h = cp_c T + Y (lambda(0 C) + cp_v T)
    //  Published only when `state` is declared: a chart without it is unchanged.
    if (dict->found("state"))
    {
        auto st = dict->subDict("state");
        const double Tst = readCelsius(*st, "T", 25.0);
        const double Tst_K = Tst + 273.15;
        const double ps = psat(Tst_K);
        double pv = -1.0;
        if (st->found("Y"))
        {
            const double Yg = st->lookupScalar("Y");
            pv = P * Yg / (ratio + Yg);
        }
        else
            pv = st->lookupScalarOrDefault("RH", 50.0) / 100.0 * ps;
        if (ps <= 0.0 || pv <= 0.0 || pv >= PV_CAP)
            throw std::runtime_error("psychrometricChart: state point has no valid vapour pressure"
                " (T past the vapour-pressure range, or the vapour fraction beyond the chart's cap)");
        const double Yst = ratio * pv / (P - pv);
        //  dew point: bisection of Psat(T) = pv on [-60 C, T]
        double lo = -60.0, hi = Tst;
        for (int it = 0; it < 80; ++it)
        {
            const double mid = 0.5 * (lo + hi);
            const double pm = psat(mid + 273.15);
            if (pm > 0.0 && pm < pv) lo = mid; else hi = mid;
        }
        const double Tdew = 0.5 * (lo + hi);
        double Tas = std::nan(""), Twb = std::nan(""), Le_st = std::nan("");
        if (canWB)
        {
            auto solveWb = [&](double kScale)
            {
                double a = Tdew, b = Tst;
                for (int it = 0; it < 80; ++it)
                {
                    const double m = 0.5 * (a + b);
                    const double Tm = m + 273.15;
                    const double Ym = Ysat(Tm), lm = lamAt(Tm);
                    if (Ym < 0.0 || lm <= 0.0) { b = m; continue; }
                    const double cs = cpMass(*carrier, Tm) + Ym * cpMass(*cond, Tm);
                    const double F = Ym - kScale * cs * (Tst - m) / lm - Yst;
                    if (F < 0.0) a = m; else b = m;
                }
                return 0.5 * (a + b);
            };
            Tas = solveWb(1.0);
            Twb = Tas;
            if (transportAvailable)
            {
                std::size_t iC = 0, iV = 0;
                for (std::size_t i = 0; i < thermo.n(); ++i)
                {
                    if (&thermo.comp(i) == carrier) iC = i;
                    if (&thermo.comp(i) == cond)    iV = i;
                }
                sVector yC(thermo.n(), 0.0); yC[iC] = 1.0;
                try
                {
                    constexpr double Rg = 8.314462618;
                    const double Dab = thermo.diffusivityGas(Tst_K, P, iV, iC);
                    const double kg  = thermo.thermalConductivityGas(Tst_K, yC);
                    const double rho = P * (Mc / 1000.0) / (Rg * Tst_K);
                    const double alpha = kg / (rho * cpMass(*carrier, Tst_K));
                    if (Dab > 0.0 && alpha > 0.0)
                    {
                        Le_st = alpha / Dab;
                        Twb = solveWb(std::pow(Le_st, 2.0 / 3.0));
                    }
                }
                catch (const std::exception&) { rethrowHardRefusal(); }
            }
        }
        diag_["state_T_C"] = Tst;
        diag_["state_Y"] = Yst;
        diag_["state_RH_pct"] = 100.0 * pv / ps;
        diag_["state_dewPoint_C"] = Tdew;
        if (canWB)
        {
            diag_["state_adiabaticSat_C"] = Tas;
            diag_["state_wetBulb_C"] = Twb;
            diag_["state_enthalpy_kJperKgDry"] =
                (cpMass(*carrier, Tst_K) * Tst
                 + Yst * (lamAt(273.15) + cpMass(*cond, Tst_K) * Tst)) / 1000.0;
        }
        csv << Tst << "," << Yst << ",state\n";
    }
    tables_.push_back(std::move(tab));
    if (!wbList.empty() && nTrueWetBulbDrawn == 0)
    {
        std::ostringstream why;
        why << "psychrometric chart: the TRUE wet-bulb family (the"
               " Le^(2/3) one) drew NOTHING for the "
            << wbList.size() << " requested temperature(s).  The chart"
               " therefore shows only adiabatic-saturation lines, and"
               " reading them as wet-bulb lines assumes Le = 1.  Reason: ";
        if (!canWB)
            why << "the carrier or the condensable lacks an ideal-gas Cp,"
                   " or the condensable lacks Hvap/Tc.";
        else if (!transportAvailable)
            why << "the package declares no `transport { diffusivity;"
                   " thermalConductivity; }` models, so no Lewis number"
                   " can be formed.";
        else
            why << skipYas << " past boiling, " << skipLatent
                << " with no latent heat, " << skipTransport
                << " with a non-positive diffusivity or diffusivity of"
                   " heat, " << skipThrew
                << " where a transport model refused.";
        //  Same rule as the canWB skip above: the reason must reach the
        //  GUI's caveat band, not only the console.
        AdvisoryLog::instance().add("props", "warning",
                                    "psychro wet-bulb", why.str());
        if (verbosity >= 1)
            std::cout << why.str() << "\n";
    }

    if (verbosity >= 2)
        std::cout << "psychrometricChart: " << carrierN << " / " << condensableN
                  << " at " << P / 1000.0 << " kPa, " << TminC << "-" << TmaxC << " C.\n";
    return 0;
}

std::string PsychrometricChart::diagnosticUnit(const std::string& key) const
{
    if (key == "Y_sat_first" || key == "Y_sat_last" || key == "Y_adiabatic_last") return "kg/kg";
    if (key == "Lewis_last") return "-";
    if (key == "state_Y") return "kg/kg";
    if (key == "state_T_C" || key == "state_dewPoint_C" || key == "state_adiabaticSat_C"
        || key == "state_wetBulb_C") return "degC";
    if (key == "state_RH_pct") return "%";
    if (key == "state_enthalpy_kJperKgDry") return "kJ/kg";
    if (key == "nRhCurves" || key == "nSaturationPoints" || key == "nAdiabaticCurves"
        || key == "nTrueWetBulbCurves") return "-";
    return {};
}

std::string PsychrometricChart::defaultViews(const std::string& op) const
{
    if (curves_.empty()) return {};
    auto num = [](double v) { std::ostringstream o; o << std::defaultfloat << v; return o.str(); };
    std::string ser;
    for (const auto& [family, param] : curves_)
    {
        std::string name, label;
        if (family == 0)      { name = "sat"; label = "saturation (100 % relative humidity)"; }
        else if (family == 1) { name = "rh" + num(param); label = "relative humidity " + num(param) + " %"; }
        else if (family == 2) { name = "ad" + num(param); label = "adiabatic-saturation line through " + num(param) + " degC"; }
        else                  { name = "wb" + num(param); label = "true wet-bulb line through " + num(param) + " degC (Le^2/3)"; }
        for (char& c : name) if (c == '.' || c == '-') c = '_';
        ser += " { name " + name + "; label \"" + label + "\"; op " + op + "; table chart; select { family "
             + num(family) + "; param " + num(param) + "; } x T_C; y Y; style lines; }";
    }
    return "{ name chart; type series; title \"" + op + ": psychrometric chart of " + condensable_
         + " in " + carrier_ + " at " + num(P_Pa_ / 1000.0) + " kPa -- humidity ratio against dry-bulb temperature\";"
           " xAxis { label \"dry-bulb temperature\"; } yAxis { label \"humidity ratio, Y (kg vapour / kg dry gas)\"; }"
           " series (" + ser + " ); }\n";
}

} // namespace Choupo
