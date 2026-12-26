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
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"

#include <algorithm>
#include <cctype>
#include <cmath>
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
        row.lowerBound = true;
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
    scalar Tseed = 0.0;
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
    const auto bp = BubblePoint::compute(c.tp, x, P1, Tseed);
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

} // namespace reliefScenario
} // namespace Choupo
