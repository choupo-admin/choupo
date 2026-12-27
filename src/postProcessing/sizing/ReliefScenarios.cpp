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
\*---------------------------------------------------------------------------*/

#include "ReliefScenarios.H"

#include "DesignDefaults.H"
#include "PhaseDensity.H"
#include "ReliefArithmetic.H"
#include "core/Constants.H"
#include "core/RegistryRefusal.H"
#include "solver/NewtonRaphson.H"
#include "streams/StreamMass.H"
#include "thermo/LiquidPropertyDoor.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/utility/UtilityCatalogue.H"
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {
namespace reliefScenario {

const char* const flashingWords =
    "liquid equation on a flashing liquid: a lower bound";

std::string fmt(scalar v, int sig)
{
    std::ostringstream o;
    o << std::defaultfloat << std::setprecision(sig) << v;
    return o.str();
}

//  A stream name as a `values` key fragment: the golden `equipment` kind
//  reads keys of [A-Za-z0-9_] only, and a sectored stream is `SECTOR.Name`.
std::string keyFragment(const std::string& s)
{
    std::string k = s;
    for (auto& c : k)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) c = '_';
    return k;
}

void Context::claim(const std::string& prefix)
{
    if (!prefixes.insert(prefix).second)
        throw std::runtime_error(who + ": scenario '" + prefix + "' is declared"
            " twice.");
}

namespace {

//  The fluid properties of the vapour that passes the device, from the
//  case's package -- the same two calls `propertyPoint` makes.
struct Vapour { scalar Z = 0.0, k = 0.0, M = 0.0; };

Vapour vapourAt(const ThermoPackage& tp, scalar T, scalar P, const sVector& y,
                const std::string& who)
{
    Vapour v;
    v.M = MWmix(y, tp);
    v.Z = tp.eos().Z(T, P, y);
    const scalar Cp = tp.Cp_ig(T, y);
    if (!(Cp > constant::R))
        throw std::runtime_error(who + ": the package's ideal-gas heat capacity"
            " at the relieving state (" + fmt(Cp) + " J/mol/K) does not give a"
            " heat-capacity ratio k = Cp/(Cp - R) -- a relief gas needs one.");
    v.k = Cp / (Cp - constant::R);
    if (!(v.Z > 0.0) || !std::isfinite(v.Z) || !(v.M > 0.0))
        throw std::runtime_error(who + ": the package gives no usable vapour"
            " Z or molar mass at the relieving state (Z = " + fmt(v.Z)
            + ", M = " + fmt(v.M) + ").");
    return v;
}

//  The gas equation at the row's (W, T1, P1); publishes Z, k, M and the area.
void passVapour(Context& c, ReliefScenario& row, const sVector& y)
{
    const std::string& p = row.prefix;
    const scalar Kd = designDefault::valueOr(c.rules,
        designDefault::reliefKdVapour, "reliefValve", c.unitName, c.d);
    const scalar Kb = designDefault::valueOr(c.rules,
        designDefault::reliefKb, "reliefValve", c.unitName, c.d);
    const Vapour v = vapourAt(c.tp, row.T1_K, row.P1_Pa, y,
                              c.who + " scenario " + row.scenario);
    const auto g = reliefMath::gasArea(row.W_kg_h, row.T1_K, v.Z, v.M, v.k,
                                       row.P1_Pa * 1.0e-3, c.P2 * 1.0e-3,
                                       Kd, Kb, c.Kc);
    row.phase  = "vapour";
    row.regime = g.critical ? "critical" : "subcritical";
    row.A_mm2  = g.A_mm2;
    c.d.set(p + "_Z", v.Z, "-");
    c.d.set(p + "_k", v.k, "-");
    c.d.set(p + "_M", v.M, "kg/kmol");
    c.d.set(p + "_A", g.A_mm2, "mm2");
    std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p << ": "
              << fmt(row.W_kg_h) << " kg/h of vapour at P1 = "
              << fmt(row.P1_Pa * 1e-5) << " bar abs, T = " << fmt(row.T1_K)
              << " K, Z = " << fmt(v.Z) << ", k = " << fmt(v.k) << ", M = "
              << fmt(v.M) << " kg/kmol; " << row.regime << " flow (P2/P1 = "
              << fmt(g.r) << ", critical " << fmt(g.rc) << ") -> A = "
              << fmt(g.A_mm2) << " mm2"
              << (row.note.empty() ? "" : "; " + row.note) << "\n";
}

//  Does this liquid flash between P1 and `P_low`?  Its bubble pressure at its
//  own temperature is the judge.  Published under `key`; a package that gives
//  no bubble pressure leaves the question open, and the answer says so.
struct Flashing { bool yes = false; bool known = false; scalar P = 0.0; };

Flashing flashingOf(Context& c, const sVector& x, scalar T, scalar Pstart)
{
    Flashing f;
    try
    {
        const auto bp = BubblePoint::pressure(c.tp, x, T, Pstart);
        f.known = bp.converged || bp.belowFloor;
        f.P     = bp.P;
    }
    catch (const std::exception&) { rethrowHardRefusal(); }
    //  A column at 1 atm hands over a liquid whose bubble pressure IS the
    //  back pressure: a tie, which the last bits of a search must not decide.
    f.yes = f.known && f.P > c.P2 * (1.0 + 1.0e-6);
    return f;
}

//  The liquid equation at the row's (W, P1) with the density rho.
void passLiquid(Context& c, ReliefScenario& row, const sVector& x, scalar rho)
{
    const std::string& p = row.prefix;
    const scalar Kd = designDefault::valueOr(c.rules,
        designDefault::reliefKdLiquid, "reliefValve", c.unitName, c.d);
    const scalar Kw = designDefault::valueOr(c.rules,
        designDefault::reliefKw, "reliefValve", c.unitName, c.d);
    const scalar Kv = designDefault::valueOr(c.rules,
        designDefault::reliefKv, "reliefValve", c.unitName, c.d);
    const scalar Q_L_min = row.W_kg_h / rho * 1000.0 / 60.0;
    const scalar G = rho / reliefMath::waterRefDensity;
    row.A_mm2  = reliefMath::liquidArea(Q_L_min, G, (row.P1_Pa - c.P2) * 1.0e-3,
                                        Kd, Kw, c.Kc, Kv);
    row.phase  = "liquid";
    row.regime = "liquid";
    c.d.set(p + "_rho", rho,        "kg/m3");
    c.d.set(p + "_Q",   Q_L_min,    "L/min");
    c.d.set(p + "_A",   row.A_mm2,  "mm2");
    const Flashing f = flashingOf(c, x, row.T1_K, row.P1_Pa);
    std::string say;
    if (f.known) c.d.set(p + "_P_bubble", f.P * 1e-5, "bar");
    if (f.yes)
    {
        row.bound = "lower";
        say = flashingWords;
        row.note += (row.note.empty() ? "" : "; ") + say;
        say = "; its bubble pressure at " + fmt(row.T1_K) + " K is "
            + fmt(f.P * 1e-5) + " bar abs, above the back pressure "
            + fmt(c.P2 * 1e-5) + " bar abs, so it leaves the valve as two"
              " phases: " + say;
    }
    else if (!f.known)
    {
        say = "the package gives no bubble pressure for this liquid, so"
              " whether it flashes in the valve is not known";
        row.note += (row.note.empty() ? "" : "; ") + say;
        say = "; " + say;
    }
    std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p << ": "
              << fmt(row.W_kg_h) << " kg/h of liquid, rho " << fmt(rho)
              << " kg/m3 (Q = " << fmt(Q_L_min) << " L/min), P1 - P2 = "
              << fmt((row.P1_Pa - c.P2) * 1e-5) << " bar -> A = "
              << fmt(row.A_mm2) << " mm2" << say << "\n";
}

//  THE TEMPERATURE A VAPOUR IS RELIEVED AT: see the header.  `how` is the
//  sentence of the row; `Tdew` is published when the package has one.
scalar relievedAt(Context& c, const std::string& prefix, const sVector& y,
                  scalar T_run, scalar P1, std::string& how)
{
    DewPoint::Result dew;
    try { dew = DewPoint::compute(c.tp, y, P1, T_run); }
    catch (const std::exception&) { rethrowHardRefusal(); }
    if (!dew.converged || !std::isfinite(dew.T) || !(dew.T > 0.0))
    {
        how = "no dew point found at P1: the run's temperature is kept";
        return T_run;
    }
    c.d.set(prefix + "_T_dew", dew.T, "K");
    if (dew.T <= T_run)
    {
        how = "";
        return T_run;
    }
    how = "the run's flow and composition, saturated at P1 (dew point "
        + fmt(dew.T) + " K, " + fmt(T_run) + " K in the run)";
    return dew.T;
}

//  THE MOLAR LATENT HEAT OF A VAPOUR y AT (T, P): sum y_i lambda_i.  A
//  component above its own Tc (a dissolved permanent gas) carries none -- the
//  package's own liquid rung prices it at its gas enthalpy.
//
//  A relief valve vents the REAL vapour: the package's own vapour-less-liquid
//  difference is that only where its vapour carries the departure (an equation
//  of state, an association, a pure-fluid formulation).  An ideal-gas vapour at
//  a relieving pressure overstates it (+2 % for water at 5 bar), so there the
//  record's Watson correlation, fitted to the calorimetric heat of the
//  saturated vapour, is read instead and SAID (W1c).
scalar latentHeatOf(Context& c, const sVector& y, scalar T, scalar P,
                    std::string& how)
{
    scalar lambda = 0.0;                                      // J/mol
    std::string watsonFor;
    for (std::size_t i = 0; i < y.size(); ++i)
    {
        if (!(y[i] > 0.0)) continue;
        const Component& ci = c.tp.comp(i);
        if (ci.Tc() > 0.0 && T >= ci.Tc()) continue;
        if (c.tp.latentHeatToRealVapour(i))
            lambda += y[i] * c.tp.latentHeat(i, T, P, y);
        else
        {
            lambda += y[i] * ci.Hvap_latent(T);
            watsonFor += (watsonFor.empty() ? "" : ", ") + ci.name();
        }
    }
    how = watsonFor.empty()
        ? std::string("the package's vapour less liquid, with the vapour's"
                      " departure")
        : "APPROXIMATION: the record's Watson correlation for " + watsonFor
          + ", because this package's vapour is an ideal gas and carries no"
            " departure";
    return lambda;
}

//  The bubble point of a liquid at the relieving pressure, on the case's
//  package.  `Tseed` comes back as the temperature the search started from.
BubblePoint::Result bubbleAt(Context& c, const sVector& x, scalar P1,
                             scalar& Tseed)
{
    //  THE SEED OF THE BUBBLE-POINT SEARCH IS A SOLVER AID, AND IS SAID.
    //  `BubblePoint::compute` evaluated the vapour fugacity at y = x
    //  when this seed was written (it iterates the incipient vapour
    //  from the Raoult K since 2026-11-15, EX-04, and the seed is kept
    //  as the search's start), and below the liquid's own boiling
    //  range the EoS then returned a LIQUID-like root for that
    //  "vapour": measured on LetdownHP's
    //  ammonia at 27.6 bar, sum K x falls through 1 a second, spurious
    //  time near 250 K and the default seed (the mole-weighted normal
    //  boiling point, 240 K) never reaches the real root at ~328 K.  So
    //  the search starts from the saturation temperature of the
    //  liquid's main component at P1 -- the pure-solvent answer, which
    //  dissolved gases move DOWN by a few kelvin -- found on the same
    //  package's own vapour-pressure curve.
    std::size_t j = 0;
    for (std::size_t i = 1; i < x.size(); ++i) if (x[i] > x[j]) j = i;
    const Component& cj = c.tp.comp(j);
    Tseed = 0.0;
    if (c.tp.hasSaturationCurve(j))
    {
        solver::NROptions so;
        so.tolerance = 1.0e-10;  so.maxIter = 100;
        so.lower = 100.0;
        so.upper = (cj.Tc() > 0.0) ? cj.Tc() : 1000.0;
        so.bracket = true;  so.monotoneIncreasing = true;  so.maxStep = 25.0;
        auto g  = [&](scalar T) { return std::log(c.tp.Psat(j, T) / P1); };
        auto dg = [&](scalar T) { return (g(T + 1.0e-3) - g(T - 1.0e-3)) / 2.0e-3; };
        const scalar T0 = (cj.Tb() > 0.0) ? cj.Tb() : 300.0;
        const auto rs0 = solver::newton1D(g, dg, T0, so);
        if (rs0.converged) Tseed = rs0.x;
    }
    return BubblePoint::compute(c.tp, x, P1, Tseed);
}

} // anonymous namespace

//  ---- blockedOutlet ---------------------------------------------------------
void blockedOutlet(Context& c, const DictPtr& entry, ReliefScenario& row)
{
    //  WHICH OUTLET BLOCKS.  A unit with one outlet has no other
    //  answer; a unit with several must say, because which one the
    //  designer judges can close (the vapour line, the level-
    //  controlled liquid line) is a judgement and decides the fluid.
    std::string outlet;
    if (entry->found("outlet"))
    {
        outlet = entry->lookupWord("outlet");
        bool ok = false;
        for (const auto& o : c.unit.outs) if (o == outlet) ok = true;
        if (!ok)
            throw std::runtime_error(c.who + ": " + registryRefusal::message(
                "blocked outlet", outlet, c.unit.outs, "Outlets of this unit"));
    }
    else if (c.unit.outs.size() == 1)
        outlet = c.unit.outs.front();
    else
    {
        std::string os;
        for (const auto& o : c.unit.outs) os += " " + o;
        throw std::runtime_error(c.who + ": scenario blockedOutlet on a"
            " unit with " + std::to_string(c.unit.outs.size())
            + " outlets (" + os + " ) -- name the one that closes with"
              " `outlet <stream>;`.  Which line can block is the"
              " designer's judgement, and it decides what the valve"
              " passes.");
    }
    auto sit = c.result.streams.find(outlet);
    if (sit == c.result.streams.end())
        throw std::runtime_error(c.who + ": outlet '" + outlet + "' is not"
            " in the solved flowsheet.");
    const ProcessStream& s = sit->second;
    for (scalar sv : s.s)
        if (sv > 0.0)
            throw std::runtime_error(c.who + ": blocked outlet '" + outlet
                + "' carries solids -- no relief equation here passes a"
                  " slurry.");
    row.stream = outlet;
    row.prefix = "blocked_" + keyFragment(outlet);
    const std::string& p = row.prefix;
    c.claim(p);

    row.W_kg_h = F_massTotal(s, c.tp) * 3600.0;
    row.P1_Pa  = reliefMath::relievingPressureAbs(c.Pset_g, false);
    row.T1_K   = s.T;
    const bool vapour = s.vf >= 1.0 - 1.0e-9;
    if (vapour)
        row.T1_K = relievedAt(c, p, s.z, s.T, row.P1_Pa, row.note);
    c.d.set(p + "_W",      row.W_kg_h,        "kg/h");
    c.d.set(p + "_P1_abs", row.P1_Pa * 1e-5,  "bar");
    c.d.set(p + "_T1",     row.T1_K,          "K");

    if (vapour)
        passVapour(c, row, s.z);
    else if (s.vf <= 1.0e-9)
        //  The density the case's package prices at the stream's own state --
        //  one home (`phaseDensity`), the storage tank's.
        passLiquid(c, row, s.z, phaseDensity::of(c.result, outlet,
            "reliefValve '" + c.unitName + "'").rho);
    else
        throw std::runtime_error(c.who + ": blocked outlet '" + outlet
            + "' is carried TWO-PHASE (vapour fraction " + fmt(s.vf)
            + ").  No two-phase relief method is implemented (the"
              " omega method is named in the overpressure EduTool and"
              " not built); name an outlet that carries one phase.");
}

//  ---- fire ------------------------------------------------------------------
void fire(Context& c, const DictPtr& entry, ReliefScenario& row)
{
    const std::string p = "fire";
    row.prefix = p;
    c.claim(p);
    //  THE WETTED SURFACE, from the protected item's own geometry and
    //  its own declared inventory -- never a second declaration of
    //  how full the vessel is.
    auto dit = c.item.values.find("D");
    auto hit = c.item.values.find("H");
    if (dit == c.item.values.end() || hit == c.item.values.end()
        || c.item.unitOf("D") != "m" || c.item.unitOf("H") != "m")
        throw std::runtime_error(c.who + ": scenario fire needs the"
            " protected item's diameter D and height H in m, and '"
            + c.item.itemId() + "' publishes no such pair -- the fire"
              " case is the wetted-VESSEL case.");
    std::vector<const HeldPhase*> liq;
    for (const auto& h : c.item.inventory.phases)
        if (h.phase == "liquid") liq.push_back(&h);
    if (liq.size() != 1)
        throw std::runtime_error(c.who + ": scenario fire reads the"
            " liquid level and the boiling liquid from the protected"
            " item's declared `inventory { held ( ... ); }`, and '"
            + c.item.itemId() + "' declares "
            + std::to_string(liq.size()) + " liquid phase(s) there."
              "  Declare exactly one held liquid on its sizing entry"
              " (its `fraction` is the level, its `stream` the liquid).");
    const HeldPhase& hl = *liq.front();
    for (const char* key : { "environmentFactor", "drainage" })
        if (!entry->found(key))
            throw std::runtime_error(c.who + ": scenario fire declares no"
                " `" + std::string(key) + "`.  Both are facts about the"
                " site, not defaults: `environmentFactor 1.0;` is a"
                " bare vessel (insulation that survives a fire lowers"
                " it) and `drainage adequate;` means prompt"
                " fire-fighting and drainage carry burning liquid away"
                " (`inadequate` otherwise).");
    const scalar F = entry->lookupScalar("environmentFactor");
    if (!(F > 0.0) || F > 1.0)
        throw std::runtime_error(c.who + ": environmentFactor "
            + fmt(F) + " is outside (0, 1].");
    const std::string dr = entry->lookupWord("drainage");
    if (dr != "adequate" && dr != "inadequate")
        throw std::runtime_error(c.who + ": " + registryRefusal::message(
            "fire drainage", dr, { "adequate", "inadequate" }, "Accepted"));

    const scalar D = dit->second, H = hit->second;
    const scalar level = hl.fraction;
    //  LYING OR STANDING is the item's own fact: a drum sized by
    //  `drum {}` publishes `horizontal`; an item that publishes no
    //  orientation is taken standing, and the line below says so.
    const auto oit = c.item.values.find("horizontal");
    const bool lying = oit != c.item.values.end() && oit->second > 0.5;
    const scalar Awet = lying ? reliefMath::wettedAreaLying(D, H, level)
                              : reliefMath::wettedAreaStanding(D, H, level);
    std::string wetHow = lying
        ? "A_wet = L D theta/2 + 2 x level x pi D^2/4, the drum LIES:"
          " theta " + fmt(reliefMath::wettedAngle(level))
          + " rad with (theta - sin theta)/(2 pi) = level"
        : "A_wet = pi D (level H) + pi D^2/4, standing"
          + std::string(oit == c.item.values.end()
                ? " (the item publishes no orientation)" : "");
    //  The drum's own normal level is a second statement of how full
    //  it is; the valve reads the declared inventory and prints both.
    const auto nit = c.item.values.find("NLL");
    if (nit != c.item.values.end())
    {
        const scalar h = nit->second;
        scalar f = h / H;
        if (lying)
        {
            const scalar th = 2.0 * std::acos(1.0 - 2.0 * std::min(h, D) / D);
            f = (th - std::sin(th)) / (2.0 * constant::pi);
        }
        wetHow += "; the drum's normal level NLL " + fmt(h) + " m is "
                + fmt(f) + " of its volume";
    }
    const scalar Q = reliefMath::fireHeatInput(Awet, F, dr == "adequate");
    const scalar P1 = reliefMath::relievingPressureAbs(c.Pset_g, true);

    auto sit = c.result.streams.find(hl.stream);
    if (sit == c.result.streams.end())
        throw std::runtime_error(c.who + ": the held liquid's stream '"
            + hl.stream + "' is not in the solved flowsheet.");
    const sVector& x = sit->second.z;
    row.stream = hl.stream;

    //  The main component of the liquid, and whether a latent heat
    //  exists for it at P1 at all.
    std::size_t j = 0;
    for (std::size_t i = 1; i < x.size(); ++i) if (x[i] > x[j]) j = i;
    const Component& cj = c.tp.comp(j);
    if (cj.Pc() > 0.0 && P1 >= cj.Pc() * 1.0e5)
        throw std::runtime_error(c.who + ": scenario fire: the relieving"
            " pressure " + fmt(P1 * 1e-5) + " bar abs is at or above the"
            " critical pressure of the liquid's main component '"
            + cj.name() + "' (" + fmt(cj.Pc()) + " bar).  The liquid"
              " does not BOIL there, so there is no latent heat to"
              " divide the fire's heat by; a supercritical fire case is"
              " a transient calculation this sizer does not do.");
    scalar Tseed = 0.0;
    const auto bp = bubbleAt(c, x, P1, Tseed);
    if (!bp.converged || bp.y.size() != x.size())
        throw std::runtime_error(c.who + ": scenario fire: the bubble point"
            " of '" + hl.stream + "' at the relieving pressure "
            + fmt(P1 * 1e-5) + " bar abs did not converge on the case's"
              " package.");
    const scalar Tb = bp.T;
    if (cj.Tc() > 0.0 && Tb >= cj.Tc())
        throw std::runtime_error(c.who + ": scenario fire: the liquid's"
            " bubble point at the relieving pressure (" + fmt(Tb)
            + " K) is at or above the critical temperature of its main"
              " component '" + cj.name() + "' (" + fmt(cj.Tc())
            + " K): no latent heat exists there.");
    std::string latentHow;
    const scalar lambda = latentHeatOf(c, bp.y, Tb, P1, latentHow);       // J/mol
    if (!(lambda > 0.0))
        throw std::runtime_error(c.who + ": scenario fire: the incipient"
            " vapour of '" + hl.stream + "' carries no latent heat at "
            + fmt(Tb) + " K -- nothing in it boils.");
    const scalar M_v = MWmix(bp.y, c.tp);       // kg/kmol
    const scalar n_mol_s = Q / lambda;
    const scalar W_kg_h = n_mol_s * 1.0e-3 * M_v * 3600.0;

    //  THE ARITHMETIC, PRINTED, so a reader can redo the load.
    std::cout << "  [relief] reliefValve '" << c.unitName << "' fire: Q = "
              << fmt(reliefMath::fireCoefficientSI(dr == "adequate") * 1e-3)
              << " x " << fmt(F) << " x " << fmt(Awet) << "^0.82 = "
              << fmt(Q * 1e-3) << " kW (" << wetHow
              << "; D " << fmt(D) << " m, H " << fmt(H) << " m, level "
              << fmt(level) << " from the declared inventory); '"
              << hl.stream << "' boils at " << fmt(Tb) << " K at P1 = "
              << fmt(P1 * 1e-5) << " bar abs (bubble point on the case's"
                 " package, searched from "
              << (Tseed > 0.0 ? "the saturation T of " + cj.name()
                                + " at P1, " + fmt(Tseed) + " K"
                              : std::string("the default seed"))
              << "); latent heat of the incipient vapour "
              << fmt(lambda) << " kJ/kmol ("
              << latentHow
              << ") -> W = " << fmt(W_kg_h)
              << " kg/h\n";

    c.d.set("fire_Awet",   Awet,       "m2");
    c.d.set("fire_level",  level,      "-");
    if (lying)
        c.d.set("fire_wetAngle", reliefMath::wettedAngle(level), "rad");
    c.d.set("fire_F",      F,          "-");
    c.d.set("fire_Q",      Q * 1e-3,   "kW");
    c.d.set("fire_lambda", lambda,     "kJ/kmol");   // = J/mol
    c.d.set("fire_W",      W_kg_h,     "kg/h");
    c.d.set("fire_P1_abs", P1 * 1e-5,  "bar");
    c.d.set("fire_T1",     Tb,         "K");
    row.W_kg_h = W_kg_h;  row.P1_Pa = P1;  row.T1_K = Tb;
    passVapour(c, row, bp.y);
}

//  ---- coolingFailure --------------------------------------------------------
//
//  THE LOAD IS AN UPPER BOUND, AND IS CALLED ONE.  Every kilowatt the
//  condenser removed in the run leaves instead as the latent heat of overhead
//  vapour at P1.  That is more than the column can really make at P1: the
//  reboiler works against a hotter bottoms, and a feed that arrived partly
//  vaporised may be a liquid there.  Neither is credited; both are printed.
void coolingFailure(Context& c, const DictPtr&, ReliefScenario& row)
{
    const std::string p = "cooling";
    row.prefix = p;
    c.claim(p);

    const auto kit = c.result.kpis.find(c.unit.name);
    const auto kpi = [&](const char* k, scalar& v)
    {
        if (kit == c.result.kpis.end()) return false;
        const auto it = kit->second.find(k);
        if (it == kit->second.end()) return false;
        v = it->second;
        return true;
    };
    scalar Qc = 0.0, partial = 0.0, D = 0.0, R = 0.0, Vtop = 0.0, dummy = 0.0;
    if (!kpi("Q_condenser_kW", Qc) || !(std::abs(Qc) > 0.0))
        throw std::runtime_error(c.who + ": scenario coolingFailure needs the"
            " duty of the unit's condenser, and this unit publishes no"
            " `Q_condenser_kW`: there is no condensing to lose here.");
    if (kpi("condenserPartial", partial) && partial > 0.5)
        throw std::runtime_error(c.who + ": scenario coolingFailure on a PARTIAL"
            " condenser: the overhead vapour is then neither the distillate nor"
            " the reflux, and no stream of the run carries its composition.  A"
            " total condenser is computed.");
    if (kpi("decanterSplit", dummy))
        throw std::runtime_error(c.who + ": scenario coolingFailure on a column"
            " with a decanter: the overhead is not the distillate's composition"
            " there, and no stream of the run carries it.");
    if (c.unit.outs.empty())
        throw std::runtime_error(c.who + ": the unit has no distillate stream.");
    const std::string& sName = c.unit.outs.front();
    const auto sit = c.result.streams.find(sName);
    if (sit == c.result.streams.end())
        throw std::runtime_error(c.who + ": the distillate '" + sName
            + "' is not in the solved flowsheet.");
    const ProcessStream& s = sit->second;
    if (s.vf > 1.0e-9)
        throw std::runtime_error(c.who + ": scenario coolingFailure: the"
            " distillate '" + sName + "' leaves with vapour (fraction "
            + fmt(s.vf) + "), so the condenser is not total and the overhead's"
              " composition is no stream of the run.");
    row.stream = sName;

    //  The overhead of a total condenser has the distillate's composition and
    //  is at its DEW POINT; at P1 the same.
    const sVector& y = s.z;
    row.P1_Pa = reliefMath::relievingPressureAbs(c.Pset_g, false);
    std::string how;
    row.T1_K = relievedAt(c, p, y, s.T, row.P1_Pa, how);
    if (how.empty() || c.d.values.count(p + "_T_dew") == 0)
        throw std::runtime_error(c.who + ": scenario coolingFailure: the"
            " overhead has no dew point at the relieving pressure "
            + fmt(row.P1_Pa * 1e-5) + " bar abs on the case's package, so it"
              " has no latent heat to divide the lost duty by.");
    std::string latentHow;
    const scalar lambda = latentHeatOf(c, y, row.T1_K, row.P1_Pa, latentHow);
    if (!(lambda > 0.0))
        throw std::runtime_error(c.who + ": scenario coolingFailure: the"
            " overhead carries no latent heat at " + fmt(row.T1_K) + " K.");
    const scalar M = MWmix(y, c.tp);
    const scalar Q = std::abs(Qc) * 1.0e3;                    // W
    row.W_kg_h = Q / lambda * 1.0e-3 * M * 3600.0;

    c.d.set(p + "_Qc",     std::abs(Qc), "kW");
    c.d.set(p + "_lambda", lambda,       "kJ/kmol");          // = J/mol
    std::cout << "  [relief] reliefValve '" << c.unitName << "' cooling: the"
                 " condenser's " << fmt(Q * 1e-3) << " kW leave as overhead"
                 " vapour of '" << sName << "' at its dew point "
              << fmt(row.T1_K) << " K at P1 = " << fmt(row.P1_Pa * 1e-5)
              << " bar abs; latent heat " << fmt(lambda) << " kJ/kmol ("
              << latentHow << ") -> W = " << fmt(row.W_kg_h)
              << " kg/h, an UPPER BOUND.  Facts, not credits:\n";

    //  THE FACTS, PRINTED BESIDE THE BOUND.  (1) the normal overhead.
    if (!kpi("V_rect", Vtop) && kpi("D", D) && kpi("R", R)) Vtop = D * (1.0 + R);
    if (Vtop > 0.0)
    {
        const scalar lambdaRun = Q / (Vtop * 1.0e3);          // J/mol
        c.d.set(p + "_W_overhead", Vtop * M * 3600.0, "kg/h");
        c.d.set(p + "_lambda_run", lambdaRun, "kJ/kmol");
        std::cout << "      the overhead of the run is " << fmt(Vtop * M * 3600.0)
                  << " kg/h (Q_c over it: " << fmt(lambdaRun) << " kJ/kmol, the"
                     " package's own condensation at the run's pressure)\n";
    }
    //  (2) what the reboiler's duty can boil at P1.
    scalar Qr = 0.0;
    if (kpi("Q_reboiler_kW", Qr) && Qr > 0.0 && c.unit.outs.size() > 1)
    {
        const auto bit = c.result.streams.find(c.unit.outs[1]);
        if (bit != c.result.streams.end() && bit->second.vf <= 1.0e-9)
        {
            scalar seed = 0.0;
            const auto bp = bubbleAt(c, bit->second.z, row.P1_Pa, seed);
            std::string h2;
            const scalar lb = bp.converged
                ? latentHeatOf(c, bp.y, bp.T, row.P1_Pa, h2) : 0.0;
            if (lb > 0.0)
            {
                const scalar Wr = Qr / lb * MWmix(bp.y, c.tp) * 3600.0;
                c.d.set(p + "_Q_reboiler", Qr,   "kW");
                c.d.set(p + "_T_bottoms",  bp.T, "K");
                c.d.set(p + "_W_reboiler", Wr,   "kg/h");
                std::cout << "      the reboiler's " << fmt(Qr) << " kW boil "
                          << fmt(Wr) << " kg/h of '" << c.unit.outs[1]
                          << "' at P1, which boils there at " << fmt(bp.T)
                          << " K";
                for (const auto& [id, sz] : c.result.sizings)
                    if (sz.unitName == c.unitName && sz.equipmentTag == "reboiler")
                        for (const auto* side : { &sz.exchanger.tube, &sz.exchanger.shell })
                            if (!side->utility.empty() && side->Tin > 0.0)
                            {
                                c.d.set(p + "_T_utility", side->Tin, "K");
                                std::cout << "; its utility '" << side->utility
                                          << "' arrives at " << fmt(side->Tin)
                                          << " K"
                                          << (side->Tin <= bp.T
                                              ? ", colder than that: it cannot"
                                                " boil the bottoms at P1" : "");
                            }
                std::cout << "\n";
            }
        }
    }
    //  (3) each feed: how much of it was vapour in the run, and where it boils
    //  at P1.
    for (const auto& f : c.unit.ins)
    {
        const auto it = c.result.streams.find(f);
        if (it == c.result.streams.end()) continue;
        scalar seed = 0.0;
        const auto bp = bubbleAt(c, it->second.z, row.P1_Pa, seed);
        const std::string k = p + "_feed_" + keyFragment(f);
        c.d.set(k + "_vf", it->second.vf, "-");
        std::cout << "      feed '" << f << "' arrives at " << fmt(it->second.T)
                  << " K with vapour fraction " << fmt(it->second.vf);
        if (bp.converged)
        {
            c.d.set(k + "_T_bubble", bp.T, "K");
            std::cout << "; at P1 it boils at " << fmt(bp.T) << " K"
                      << (it->second.T < bp.T ? ", so it would enter as a liquid"
                                              : "");
        }
        std::cout << "\n";
    }

    c.d.set(p + "_W",      row.W_kg_h,       "kg/h");
    c.d.set(p + "_P1_abs", row.P1_Pa * 1e-5, "bar");
    c.d.set(p + "_T1",     row.T1_K,         "K");
    row.bound = "upper";
    row.note = "upper bound: the whole condenser duty as latent heat at P1, no"
               " credit for the reboiler or the feed";
    passVapour(c, row, y);
}

//  ---- tubeRupture -----------------------------------------------------------
//
//  ONE TUBE, BROKEN CLEAN, BOTH ENDS OPEN: the high-pressure fluid crosses into
//  the protected side through two openings of the tube's own bore.  The two
//  area equations solved for the flow are the whole model.
void tubeRupture(Context& c, const DictPtr& entry, ReliefScenario& row)
{
    const std::string p = "rupture";
    row.prefix = p;
    c.claim(p);
    const scalar Pset = c.Pset_g + reliefMath::pAtmPa;
    row.P1_Pa = reliefMath::relievingPressureAbs(c.Pset_g, false);

    if (c.side.empty())
    {
        //  AN EXCHANGER SERVED BY A UTILITY (a column's condenser, reboiler):
        //  the fluid behind the tube is a plant utility and not a component of
        //  the case's package, so only the two pressures can be compared.
        for (const char* key : { "highPressureStream", "dischargeCoefficient" })
            if (entry->found(key))
                throw std::runtime_error(c.who + ": scenario tubeRupture: `"
                    + std::string(key) + "` belongs to an exchanger between two"
                    " streams, whose sizing entry declares `pressureDesignTube`"
                    " and `pressureDesignShell` and whose relief entry names a"
                    " `side`.  This item declares neither.");
        scalar Pu = 0.0;
        std::string who, unknown;
        for (const auto& [id, sz] : c.result.sizings)
        {
            if (sz.unitName != c.unitName || sz.equipmentType != "shellTubeHX")
                continue;
            std::string u;
            for (const auto* s : { &sz.exchanger.tube, &sz.exchanger.shell })
                if (!s->utility.empty()) u = s->utility;
            if (u.empty())
            {
                unknown += (unknown.empty() ? "" : ", ") + sz.itemId();
                continue;
            }
            const scalar P = UtilityCatalogue::byName(u).P;
            if (P > Pu) { Pu = P; who = u + " in " + sz.itemId(); }
        }
        if (who.empty() && unknown.empty())
            throw std::runtime_error(c.who + ": scenario tubeRupture on a unit"
                " with no exchanger item: no tube to break.");
        row.stream = who.empty() ? unknown : who;
        if (Pu > 0.0) c.d.set(p + "_P_high", Pu * 1e-5, "bar");
        if (Pu > 0.0 && Pu <= Pset && unknown.empty())
        {
            row.status = "notCause";
            row.note = "the highest utility pressure, " + fmt(Pu * 1e-5)
                     + " bar abs, does not reach the set pressure, "
                     + fmt(Pset * 1e-5) + " bar abs";
        }
        else
        {
            row.status = "notSized";
            row.note = !unknown.empty()
                ? "the fluid on the other side of " + unknown
                  + " is not declared, so its pressure cannot be compared"
                : "the utility arrives at " + fmt(Pu * 1e-5) + " bar abs, above"
                  " the set pressure " + fmt(Pset * 1e-5) + " bar abs, and its"
                  " fluid is not in the case's package: size this cause apart";
        }
        std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p
                  << ": " << row.note << "\n";
        return;
    }

    const std::string hs = entry->found("highPressureStream")
        ? entry->lookupWord("highPressureStream") : std::string();
    if (hs != c.otherInlet)
        throw std::runtime_error(c.who + ": scenario tubeRupture on the "
            + c.side + " side: `highPressureStream "
            + (hs.empty() ? std::string("<stream>") : hs)
            + ";` must name the stream that enters the OTHER side, '"
            + c.otherInlet + "': the fluid that crosses when a tube breaks.");
    if (!entry->found("dischargeCoefficient"))
        throw std::runtime_error(c.who + ": scenario tubeRupture declares no"
            " `dischargeCoefficient`.  It is the shape of the broken end (about"
            " 0.6 for a sharp edge, near 1 for a rounded one) and there is no"
            " default.");
    const scalar Cd = entry->lookupScalar("dischargeCoefficient");
    if (!(Cd > 0.0) || Cd > 1.0)
        throw std::runtime_error(c.who + ": dischargeCoefficient " + fmt(Cd)
            + " is outside (0, 1].");

    //  THE BORE HAS ONE HOME: the item's own sheet when it was designed, else
    //  the geometry the unit was rated with.
    scalar dTube = 0.0;
    const auto it = c.item.values.find("tubeID");
    if (it != c.item.values.end()) dTube = it->second;
    const auto kit = c.result.kpis.find(c.unitName);
    if (kit != c.result.kpis.end())
    {
        const auto k = kit->second.find("tubeID");
        if (k != kit->second.end())
        {
            if (dTube > 0.0 && std::abs(k->second - dTube) > 1.0e-9 * dTube)
                throw std::runtime_error(c.who + ": the item's sheet says the"
                    " tubes have a bore of " + fmt(dTube) + " m and the unit"
                    " was rated with " + fmt(k->second) + " m: one exchanger,"
                    " two tubes.");
            dTube = k->second;
        }
    }
    if (!(dTube > 0.0))
        throw std::runtime_error(c.who + ": scenario tubeRupture needs the bore"
            " of a tube, and neither the item (a `design {}` block) nor the"
            " unit (`model geometry;`) publishes a `tubeID`.");
    const scalar Ao = 2.0 * constant::pi / 4.0 * dTube * dTube * 1.0e6;   // mm2

    const ProcessStream& s = c.result.streams.at(hs);
    row.stream = hs;
    for (scalar sv : s.s)
        if (sv > 0.0)
            throw std::runtime_error(c.who + ": the high-pressure stream '" + hs
                + "' carries solids: no relief equation here passes a slurry.");
    const bool vapour = s.vf >= 1.0 - 1.0e-9;
    if (!vapour && s.vf > 1.0e-9)
        throw std::runtime_error(c.who + ": the high-pressure stream '" + hs
            + "' is carried TWO-PHASE (vapour fraction " + fmt(s.vf)
            + ").  No two-phase relief method is implemented.");

    //  THE HIGH SIDE STANDS AT ITS OWN ACCUMULATED DESIGN PRESSURE, the most
    //  it may reach; at the pressure of the run the load is smaller, and is
    //  printed beside.
    const scalar Ph = reliefMath::relievingPressureAbs(c.otherPset_g, false);
    c.d.set(p + "_dTube",      dTube,       "m");
    c.d.set(p + "_Ao",         Ao,          "mm2");
    c.d.set(p + "_Cd",         Cd,          "-");
    c.d.set(p + "_P_high",     Ph * 1e-5,   "bar");
    c.d.set(p + "_P_high_run", s.P * 1e-5,  "bar");
    if (Ph <= Pset)
    {
        row.status = "notCause";
        row.note = "the other side cannot pass " + fmt(Ph * 1e-5)
                 + " bar abs, which does not reach the set pressure, "
                 + fmt(Pset * 1e-5) + " bar abs";
        std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p
                  << ": " << row.note << "\n";
        return;
    }
    if (Ph <= row.P1_Pa)
    {
        row.status = "opens";
        row.note = "the other side reaches " + fmt(Ph * 1e-5) + " bar abs: it"
                   " opens the valve and cannot raise this side to P1, "
                 + fmt(row.P1_Pa * 1e-5) + " bar abs, so no area is needed for"
                   " it";
        std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p
                  << ": " << row.note << "\n";
        return;
    }

    scalar rho = 0.0;
    if (!vapour)
        rho = phaseDensity::of(c.result, hs, "reliefValve '" + c.unitName + "'").rho;
    //  The flow through the two openings from `Pup` to P1, kg/h.
    const auto through = [&](scalar Pup)
    {
        if (Pup <= row.P1_Pa) return scalar(0.0);
        if (!vapour)
            return reliefMath::liquidFlow(Ao, rho / reliefMath::waterRefDensity,
                (Pup - row.P1_Pa) * 1.0e-3, Cd) * 1.0e-3 * 60.0 * rho;
        const Vapour v = vapourAt(c.tp, s.T, Pup, s.z, c.who);
        return reliefMath::gasFlow(Ao, s.T, v.Z, v.M, v.k, Pup * 1.0e-3,
                                   row.P1_Pa * 1.0e-3, Cd);
    };
    row.W_kg_h = through(Ph);
    const scalar Wrun = through(s.P);
    row.T1_K = s.T;
    row.note = "one tube broken clean, both ends open; the other side at its"
               " own accumulated design pressure; nothing leaves by this side's"
               " outlets";
    if (vapour)
    {
        std::string how;
        row.T1_K = relievedAt(c, p, s.z, s.T, row.P1_Pa, how);
        if (!how.empty()) row.note += "; " + how;
    }
    c.d.set(p + "_W_run",  Wrun,               "kg/h");
    c.d.set(p + "_W",      row.W_kg_h,         "kg/h");
    c.d.set(p + "_P1_abs", row.P1_Pa * 1e-5,   "bar");
    c.d.set(p + "_T1",     row.T1_K,           "K");
    const scalar Wstream = F_massTotal(s, c.tp) * 3600.0;
    std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p
              << ": two openings of a " << fmt(dTube * 1e3) << " mm bore, "
              << fmt(Ao) << " mm2, Cd " << fmt(Cd) << "; '" << hs << "' from "
              << fmt(Ph * 1e-5) << " bar abs (its side's accumulated design"
                 " pressure) to " << fmt(row.P1_Pa * 1e-5) << " bar abs -> W = "
              << fmt(row.W_kg_h) << " kg/h, " << fmt(100.0 * row.W_kg_h / Wstream)
              << " % of that stream; from the pressure of the run, "
              << fmt(s.P * 1e-5) << " bar abs, " << fmt(Wrun) << " kg/h\n";
    if (vapour)
    {
        passVapour(c, row, s.z);
        return;
    }
    if (c.result.streams.at(c.unit.ins.front()).vf > 1.0e-9)
        row.note += "; the valve first passes the gas this liquid pushes out";
    passLiquid(c, row, s.z, rho);
    const auto pb = c.d.values.find(p + "_P_bubble");
    if (pb != c.d.values.end() && pb->second * 1.0e5 > row.P1_Pa * (1.0 + 1.0e-6))
        row.note += "; it already flashes in the broken tube";
}

//  ---- thermalExpansion ------------------------------------------------------
//
//  A LIQUID SHUT IN AND HEATED.  dV = beta V dT and Phi = rho V cp dT/dt: the
//  trapped volume cancels, so only the heat and the liquid decide the rate.
void thermalExpansion(Context& c, const DictPtr& entry, ReliefScenario& row)
{
    const std::string p = "expansion";
    row.prefix = p;
    c.claim(p);
    if (!entry->found("blockedStream"))
        throw std::runtime_error(c.who + ": scenario thermalExpansion declares"
            " no `blockedStream <stream>;`: which liquid is shut in is the"
            " designer's judgement.");
    const std::string in = entry->lookupWord("blockedStream");
    const auto at = std::find(c.unit.ins.begin(), c.unit.ins.end(), in);
    if (at == c.unit.ins.end())
        throw std::runtime_error(c.who + ": " + registryRefusal::message(
            "blocked stream", in, c.unit.ins,
            c.side.empty() ? "Inlets of this unit" : "Inlet of this side"));
    const std::size_t i = static_cast<std::size_t>(at - c.unit.ins.begin());
    const ProcessStream& s = c.result.streams.at(in);
    if (s.vf > 1.0e-9)
        throw std::runtime_error(c.who + ": scenario thermalExpansion: '" + in
            + "' carries vapour (fraction " + fmt(s.vf) + ").  A trapped gas is"
              " compressible and is not this cause.");
    row.stream = in;

    //  THE HEAT IS THE EXCHANGER'S OWN DUTY, and it must enter this liquid.
    const auto kit = c.result.kpis.find(c.unitName);
    scalar Q_kW = 0.0;
    if (kit != c.result.kpis.end() && kit->second.count("Q_kW"))
        Q_kW = kit->second.at("Q_kW");
    if (!(std::abs(Q_kW) > 0.0))
        throw std::runtime_error(c.who + ": scenario thermalExpansion reads the"
            " heat from the unit's own duty, and this unit publishes no"
            " `Q_kW`.");
    if (i >= c.unit.outs.size() || !c.result.streams.count(c.unit.outs[i]))
        throw std::runtime_error(c.who + ": scenario thermalExpansion: no outlet"
            " is paired with '" + in + "', so whether it gains or loses heat"
              " cannot be read.");
    const ProcessStream& o = c.result.streams.at(c.unit.outs[i]);
    if (o.vf <= s.vf && !(o.T > s.T))
        throw std::runtime_error(c.who + ": scenario thermalExpansion: '" + in
            + "' LOSES heat in this unit (" + fmt(s.T) + " K in, " + fmt(o.T)
            + " K out).  Shut in, it cools and contracts: this is no cause of"
              " overpressure on this side.");
    const scalar Phi = std::abs(Q_kW) * 1.0e3;                      // W

    //  One home for the density (`phaseDensity`); its slope by a central
    //  difference on the same door, and the heat capacity as the slope of the
    //  package's own liquid enthalpy, the form the exchanger design uses.
    const scalar rho = phaseDensity::of(c.result, in,
        "reliefValve '" + c.unitName + "'").rho;
    const auto rhoAt = [&](scalar T)
    {
        return liquidProperty::evaluate(c.tp, liquidProperty::Property::density,
                                        T, s.P, s.z).value;
    };
    const scalar dT = 0.05;
    const scalar beta = -(rhoAt(s.T + dT) - rhoAt(s.T - dT)) / (2.0 * dT)
                      / rhoAt(s.T);
    const scalar M  = MWmix(s.z, c.tp);
    const scalar cp = (c.tp.H_stream_formation(s.T + dT, s.P, 0.0, s.z)
                     - c.tp.H_stream_formation(s.T - dT, s.P, 0.0, s.z))
                    / (2.0 * dT) / (M * 1.0e-3);                    // J/(kg K)
    if (!(beta > 0.0) || !(cp > 0.0) || !std::isfinite(beta) || !std::isfinite(cp))
        throw std::runtime_error(c.who + ": scenario thermalExpansion: the"
            " package gives '" + in + "' an expansion coefficient of "
            + fmt(beta) + " 1/K and a heat capacity of " + fmt(cp)
            + " J/kg/K at " + fmt(s.T) + " K.  A liquid that does not expand"
              " when heated (water below 4 C) is no cause of overpressure.");
    const scalar qV = beta * Phi / (rho * cp);                         // m3/s
    row.W_kg_h = qV * rho * 3600.0;
    row.P1_Pa  = reliefMath::relievingPressureAbs(c.Pset_g, false);
    row.T1_K   = s.T;
    c.d.set(p + "_beta",   beta,              "1/K");
    c.d.set(p + "_cp",     cp,                "J/kg/K");
    c.d.set(p + "_Phi",    Phi * 1e-3,        "kW");
    c.d.set(p + "_W",      row.W_kg_h,        "kg/h");
    c.d.set(p + "_P1_abs", row.P1_Pa * 1e-5,  "bar");
    c.d.set(p + "_T1",     row.T1_K,          "K");
    row.note = "'" + in + "' shut in and heated by the duty of the run, the"
               " other side flowing; an area this small is below what is made,"
               " so the smallest valve is fitted";
    std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p << ": '"
              << in << "' shut in with " << fmt(Phi * 1e-3) << " kW entering;"
                 " beta " << fmt(beta) << " 1/K, cp " << fmt(cp) << " J/kg/K,"
                 " rho " << fmt(rho) << " kg/m3 at " << fmt(s.T) << " K -> it"
                 " grows by " << fmt(qV * 6.0e4) << " L/min\n";
    passLiquid(c, row, s.z, rho);
}

//  ---- controlValveFailure ---------------------------------------------------
//
//  THE CONTROL VALVE THAT FEEDS THE ITEM FAILS WIDE OPEN.  What it passes then,
//  less what it passes in the run, which still leaves by the normal outlets.
void controlValveFailure(Context& c, const DictPtr& entry, ReliefScenario& row)
{
    //  The valve is a unit of the case, and it feeds the protected item.
    std::vector<std::string> feeding;
    for (const auto& u : c.result.topology)
        if (u.type == "valve" && !u.ins.empty() && !u.outs.empty()
            && std::find(c.unit.ins.begin(), c.unit.ins.end(), u.outs.front())
                   != c.unit.ins.end())
            feeding.push_back(u.name);
    if (!entry->found("valve"))
        throw std::runtime_error(c.who + ": scenario controlValveFailure declares"
            " no `valve <unit>;`: the valve that fails is a unit of the case.");
    const std::string name = entry->lookupWord("valve");
    if (std::find(feeding.begin(), feeding.end(), name) == feeding.end())
        throw std::runtime_error(c.who + ": " + registryRefusal::message(
            "valve that feeds this item", name, feeding,
            "Units of type `valve` whose outlet enters it"));
    const FlatUnit* v = nullptr;
    for (const auto& u : c.result.topology) if (u.name == name) v = &u;
    const std::string p = "valve_" + keyFragment(name);
    row.prefix = p;
    c.claim(p);
    if (!entry->found("Cv"))
        throw std::runtime_error(c.who + ": scenario controlValveFailure declares"
            " no `Cv <->;`.  The flow of a valve wide open is its size, and the"
            " size of the valve installed is on its data sheet, not in the run.");
    const scalar Cv = entry->lookupScalar("Cv");
    if (!(Cv > 0.0))
        throw std::runtime_error(c.who + ": Cv " + fmt(Cv) + " is not positive.");

    const std::string in = v->ins.front();
    const ProcessStream& s = c.result.streams.at(in);
    const ProcessStream& o = c.result.streams.at(v->outs.front());
    row.stream = in;
    for (scalar sv : s.s)
        if (sv > 0.0)
            throw std::runtime_error(c.who + ": '" + in + "' carries solids: no"
                " valve equation here passes a slurry.");
    const bool vapour = s.vf >= 1.0 - 1.0e-9;
    if (!vapour && s.vf > 1.0e-9)
        throw std::runtime_error(c.who + ": '" + in + "' reaches the valve"
            " TWO-PHASE (vapour fraction " + fmt(s.vf) + ").  No two-phase valve"
            " equation is implemented.");
    const char* need = vapour ? "xT" : "FL";
    const char* other = vapour ? "FL" : "xT";
    if (entry->found(other) || !entry->found(need))
        throw std::runtime_error(c.who + ": scenario controlValveFailure: '" + in
            + "' is a " + (vapour ? "gas" : "liquid") + ", so the valve's factor"
            " is `" + need + "` (" + (vapour
                ? "the pressure-drop ratio at which a gas chokes in it"
                : "the pressure recovery of a liquid in it")
            + ") and not `" + other + "`.  It depends on the style of the valve"
              " and has no default.");
    const scalar factor = entry->lookupScalar(need);
    if (!(factor > 0.0) || factor > 1.0)
        throw std::runtime_error(c.who + ": " + std::string(need) + " "
            + fmt(factor) + " is outside (0, 1].");

    row.P1_Pa = reliefMath::relievingPressureAbs(c.Pset_g, false);
    const scalar Wnormal = F_massTotal(s, c.tp) * 3600.0;
    c.d.set(p + "_Cv",       Cv,           "-");
    c.d.set(p + "_" + need,  factor,       "-");
    c.d.set(p + "_P_high",   s.P * 1e-5,   "bar");
    c.d.set(p + "_W_normal", Wnormal,      "kg/h");

    const auto stop = [&](const char* status, const std::string& note)
    {
        row.status = status;
        row.note = note;
        std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p
                  << ": " << note << "\n";
    };
    const scalar Pset = c.Pset_g + reliefMath::pAtmPa;
    if (s.P <= Pset)
        return stop("notCause", "'" + in + "' stands at " + fmt(s.P * 1e-5)
            + " bar abs, which does not reach the set pressure, "
            + fmt(Pset * 1e-5) + " bar abs");
    if (s.P <= row.P1_Pa)
        return stop("opens", "'" + in + "' stands at " + fmt(s.P * 1e-5)
            + " bar abs: it opens the relief valve and cannot raise the item to"
              " P1, " + fmt(row.P1_Pa * 1e-5) + " bar abs");

    //  The flow wide open against a downstream pressure `Pd` [Pa], kg/h.
    scalar rho = 0.0, dPchoked = 0.0;
    std::string how;
    std::function<scalar(scalar)> open;
    if (vapour)
    {
        const Vapour g = vapourAt(c.tp, s.T, s.P, s.z, c.who);
        const auto at = [&, g](scalar Pd)
        {
            return reliefMath::valveGasFlow(Cv, factor, s.T, g.Z, g.M, g.k,
                                            s.P * 1e-5, Pd * 1e-5);
        };
        open = [at](scalar Pd) { return at(Pd).W_kg_h; };
        const auto f = at(row.P1_Pa);
        c.d.set(p + "_x", f.x, "-");
        c.d.set(p + "_Y", f.Y, "-");
        how = "x " + fmt(f.x) + (f.x < f.xChoked ? "" : ", choked") + ", Y "
            + fmt(f.Y) + ", Z " + fmt(g.Z);
    }
    else
    {
        rho = phaseDensity::of(c.result, in, "reliefValve '" + c.unitName + "'").rho;
        const Flashing b = flashingOf(c, s.z, s.T, s.P);
        if (!b.known)
            throw std::runtime_error(c.who + ": scenario controlValveFailure: the"
                " package gives no bubble pressure for '" + in + "', and the"
                " drop at which a liquid chokes in a valve needs it.");
        //  A mixture has no critical pressure in its records: the mole-fraction
        //  mean is a rule, and the row says so.
        scalar Pc = 0.0;
        std::size_t n = 0;
        for (std::size_t i = 0; i < s.z.size(); ++i)
            if (s.z[i] > 0.0)
            {
                const scalar pc = c.tp.comp(i).Pc();
                if (!(pc > 0.0))
                    throw std::runtime_error(c.who + ": scenario"
                        " controlValveFailure: component '" + c.tp.comp(i).name()
                        + "' has no critical pressure, and the drop at which a"
                          " liquid chokes in a valve needs it.");
                Pc += s.z[i] * pc;
                ++n;
            }
        if (n > 1) row.note = "critical pressure of the mixture, "
            + fmt(Pc) + " bar, taken as the mole-fraction mean";
        dPchoked = reliefMath::valveLiquidChokedDrop(factor, s.P * 1e-5,
                                                     b.P * 1e-5, Pc);
        if (!(dPchoked > 0.0))
            throw std::runtime_error(c.who + ": scenario controlValveFailure: '"
                + in + "' boils at " + fmt(b.P * 1e-5) + " bar abs at its own"
                " temperature, above the " + fmt(s.P * 1e-5) + " bar abs it"
                " stands at: it is not a liquid at the valve.");
        open = [=](scalar Pd)
        {
            return reliefMath::valveLiquidFlow(Cv,
                std::min((s.P - Pd) * 1e-5, dPchoked),
                rho / reliefMath::waterRefDensity) * rho;
        };
        c.d.set(p + "_Pv",        b.P * 1e-5, "bar");
        c.d.set(p + "_dP_choked", dPchoked,   "bar");
        how = "a drop of " + fmt(std::min((s.P - row.P1_Pa) * 1e-5, dPchoked))
            + " bar, choked above " + fmt(dPchoked) + ", rho " + fmt(rho)
            + " kg/m3";
    }
    //  THE SAME VALVE MUST BE ABLE TO PASS THE RUN'S OWN FLOW.
    const scalar Wrun = o.P < s.P ? open(o.P) : 0.0;
    if (Wrun < Wnormal)
        throw std::runtime_error(c.who + ": scenario controlValveFailure: wide"
            " open, a valve of Cv " + fmt(Cv) + " passes " + fmt(Wrun)
            + " kg/h between the pressures of the run, and '" + name + "'"
              " passes " + fmt(Wnormal) + " kg/h there.  This is not the Cv of"
              " that valve.");
    const scalar Wopen = open(row.P1_Pa);
    c.d.set(p + "_W_open", Wopen, "kg/h");
    if (Wopen <= Wnormal)
        return stop("notCause", "wide open against P1 it passes " + fmt(Wopen)
            + " kg/h, no more than the " + fmt(Wnormal) + " kg/h of the run");
    row.W_kg_h = Wopen - Wnormal;
    row.T1_K   = s.T;
    row.note = "'" + name + "' wide open, upstream at the pressure of the run, no"
               " attached fittings; the normal flow still leaves by the outlets"
             + (row.note.empty() ? "" : "; " + row.note);
    if (vapour)
    {
        std::string dew;
        row.T1_K = relievedAt(c, p, s.z, s.T, row.P1_Pa, dew);
        row.note += "; relieved at the temperature upstream of the valve";
        if (!dew.empty()) row.note += "; " + dew;
    }
    c.d.set(p + "_W",      row.W_kg_h,        "kg/h");
    c.d.set(p + "_P1_abs", row.P1_Pa * 1e-5,  "bar");
    c.d.set(p + "_T1",     row.T1_K,          "K");
    std::cout << "  [relief] reliefValve '" << c.unitName << "' " << p << ": Cv "
              << fmt(Cv) << ", " << need << " " << fmt(factor) << ", '" << in
              << "' from " << fmt(s.P * 1e-5) << " to " << fmt(row.P1_Pa * 1e-5)
              << " bar abs (" << how << ") -> wide open " << fmt(Wopen)
              << " kg/h, less the " << fmt(Wnormal) << " kg/h of the run -> W = "
              << fmt(row.W_kg_h) << " kg/h\n";
    if (vapour) { passVapour(c, row, s.z); return; }
    const scalar Pv = c.d.values.at(p + "_Pv") * 1.0e5;
    passLiquid(c, row, s.z, rho);
    if (Pv > row.P1_Pa * (1.0 + 1.0e-6))
        row.note += "; it already flashes in the control valve";
}

} // namespace reliefScenario
} // namespace Choupo
