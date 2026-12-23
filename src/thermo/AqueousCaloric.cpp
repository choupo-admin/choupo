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
\*---------------------------------------------------------------------------*/

//  aqueousCaloric -- the caloric state of an aqueous electrolyte solution.
//  The contract and the refusals are stated in AqueousCaloric.H; the
//  equations as implemented in docs/design/c661-a1-theory.tex
//  (sec:aqueous-caloric).

#include "thermo/AqueousCaloric.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "thermo/Component.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/electrolyte/PatekLiBr.H"   // B_s named in the dedicated announcement (C776 S3)
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <algorithm>
#include <cctype>
#include <cmath>
#include <iostream>
#include <map>
#include <mutex>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace aqueousCaloric {

namespace {

constexpr scalar xFloor = 1.0e-12;   // the floor H_liquid_formation uses

std::string lower(std::string s)
{
    std::transform(s.begin(), s.end(), s.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
    return s;
}

//  The charge of a component: sum nu z over its DECLARED aqueous bridge
//  (aqueousMapping: an ion component maps to itself, a salt to its ions), the
//  species' charges read from their records -- which the case must carry
//  because its speciation reads them.  0 for a component with no bridge
//  (water, an organic, a lumped salt): no record is looked up for it.
scalar componentCharge(const ThermoPackage& pkg, std::size_t i)
{
    const auto& map = pkg.aqueousChemistry().aqueousMapping;
    const auto it = map.find(ComponentId(pkg.components()[i].name()));
    if (it == map.end()) return 0.0;
    scalar z = 0.0;
    for (const auto& st : it->second)
    {
        const DictPtr r = electrolyte::findAqueousSpecies(st.species.key);
        if (r && r->found("z")) z += st.nu * r->lookupScalar("z");
    }
    return z;
}

//  R5 over the APPARENT components: charge is conserved by every speciation,
//  so the aqueous-species basis carries the components' net charge.
scalar componentRelativeCharge(const ThermoPackage& pkg, const sVector& x)
{
    scalar net = 0.0, gross = 0.0;
    const auto& comps = pkg.components();
    for (std::size_t i = 0; i < comps.size() && i < x.size(); ++i)
    {
        if (!(x[i] > xFloor)) continue;
        const scalar z = componentCharge(pkg, i);
        net += z * x[i];
        gross += std::abs(z) * x[i];
    }
    return gross > 0.0 ? std::abs(net) / gross : 0.0;
}

std::size_t waterIndex(const ThermoPackage& pkg)
{
    //  The package's declared aqueous solvent (default water): one home.
    const std::size_t i = pkg.findAqueousSolvent();
    return i < pkg.components().size() ? i : pkg.components().size();
}

//  A nonvolatile with no enthalpy rung of its own: no liquid Cp, no dissolved
//  (crystalline + dHsoln) route, not on the ion-derived leg, no charge.  On a
//  molecular package beside water this is a LUMPED salt (R2).
bool isLumpedSalt(const ThermoPackage& pkg, std::size_t i)
{
    const Component& c = pkg.components()[i];
    if (!c.isNonvolatile() || c.hasCpLiquid()) return false;
    if (pkg.onIonDerivedLeg(i)) return false;
    if (componentCharge(pkg, i) != 0.0) return false;
    return !pkg.hasEnthalpyDatum(i);
}

Refusal refuseWith(Refusal r, const std::string& text, std::string* why)
{
    if (why) *why = text;
    return r;
}

//  G of the single-salt liquid at T (per mole of liquid, mole fractions x).
struct SaltPieces
{
    Solution sol;
    scalar   hWater = 0.0, sWater = 0.0, h0 = 0.0, s0 = 0.0;
};

SaltPieces saltPieces(const ThermoPackage& pkg, scalar T, const sVector& x)
{
    const ElectrolyteModel& el = pkg.electrolyte();
    const std::size_t is = el.soluteIndex(), iw = el.solventIndex();
    const Component& w = pkg.components()[iw];
    SaltPieces p;
    scalar nuC = 1.0, nuA = 1.0, zC = 1.0, zA = 1.0;
    el.saltStoichiometry(nuC, nuA, zC, zA);
    p.sol.nWater = x[iw];
    p.sol.MwKg   = w.MW() * 1.0e-3;
    const scalar m = x[is] / (x[iw] * p.sol.MwKg);
    p.hWater = pkg.speciesPhaseEnthalpy(iw, T, constant::Pref, "liquid",
                   ThermoPackage::ReferenceContext::StandardPhase);
    p.sWater = w.s_formation(T, "liquid");
    p.sol.gWaterStar = p.hWater - T * p.sWater;
    p.sol.lnAw = std::log(el.waterActivity(m, T));
    p.h0 = el.aqueousSaltEnthalpy(0.0, T);      // the standard part: L_phi(0) = 0
    p.s0 = el.standardSaltEntropy(T);
    p.sol.standardG = x[is] * (p.h0 - T * p.s0);
    const scalar lnG = std::log(el.gammaPM(m, T));
    //  The aqueous species: nu_c cations and nu_a anions per formula unit.  Only
    //  nu_c ln gamma_c + nu_a ln gamma_a = nu ln gamma_pm is defined for a
    //  neutral salt, so each ion carries ln gamma_pm.
    p.sol.species = { { "cation", nuC * x[is],  zC, lnG },
                      { "anion",  nuA * x[is], -zA, lnG } };
    return p;
}

//  ---- THE MULTI-SPECIES AQUEOUS-SPECIES BASIS (C661 A1b) -------------------------------
//
//  The standard state of one aqueous species at T on the hypothetical ideal
//  1 mol/kg, H+(aq) = 0:
//    master      h = hfAq + cpAq (T - Tr),  s = sAq + cpAq ln(T/Tr)  (its record;
//                no cpAq: flat, the same reading the enthalpy rung makes);
//    H+          0;
//    derived     from its formation  sum nu master + nu_w H2O = species  and the
//                K(T) THE SOLVER USES:  g = sum nu g_m + nu_w g*_w - RT ln K,
//                h = sum nu h_m + nu_w h*_w + dH_r(T),  dH_r = R T^2 dlnK/dT.
//  `w` is the water the formation consumes, chained to the masters.
struct StdState { scalar h = 0.0, g = 0.0, w = 0.0; };

class StandardStates
{
public:
    StandardStates(const electrolyte::SpeciationSolver& solver, scalar T,
                   scalar hWater, scalar gWater)
        : solver_(solver), T_(T), hW_(hWater), gW_(gWater) {}

    //  Empty `missing` on success; else the species with no hfAq or sAq.
    const StdState& of(const std::string& sp, std::string& missing)
    {
        const auto it = memo_.find(sp);
        if (it != memo_.end()) return it->second;
        StdState st;
        if (sp != solver_.solventIdentity().lyonium)
        {
            const electrolyte::SpeciationReaction* rx = nullptr;
            for (const auto& r : solver_.reactions())
                if (r.species == sp) { rx = &r; break; }
            if (rx)
            {
                const scalar lnK = std::log(10.0)
                    * electrolyte::SpeciationSolver::logK_T(rx->logK25, rx->hasDH,
                                                            rx->dH, rx->kt, T_);
                st.h = rx->nuWater * hW_ + electrolyte::SpeciationSolver::dH_T(
                           rx->hasDH, rx->dH, rx->kt, T_);
                st.g = rx->nuWater * gW_ - constant::R * T_ * lnK;
                st.w = rx->nuWater;
                for (const auto& [m, nu] : rx->masters)
                {
                    if (m == sp) continue;
                    const StdState& ms = of(m, missing);
                    st.h += nu * ms.h; st.g += nu * ms.g; st.w += nu * ms.w;
                }
            }
            else
            {
                const DictPtr rec = electrolyte::findAqueousSpecies(sp);
                if (!rec || !rec->found("hfAq") || !rec->found("sAq"))
                {
                    if (missing.empty()) missing = sp;
                }
                else
                {
                    const scalar Tr = 298.15;
                    const scalar cp = rec->lookupScalarOrDefault("cpAq", 0.0);
                    st.h = rec->lookupScalar("hfAq") + cp * (T_ - Tr);
                    st.g = st.h - T_ * (rec->lookupScalar("sAq") + cp * std::log(T_ / Tr));
                }
            }
        }
        return memo_.emplace(sp, st).first->second;
    }

private:
    const electrolyte::SpeciationSolver& solver_;
    scalar T_, hW_, gW_;
    std::map<std::string, StdState> memo_;
};

struct TruePieces
{
    Solution    sol;                 // nWater = the solver's solvent (its kgw)
    scalar      nWaterTrue = 0.0;    // element-true free water
    scalar      hWater = 0.0, sWater = 0.0;
    scalar      standardH = 0.0;     // sum n_j h_j
    scalar      G = 0.0;
    scalar      maxAffinity = 0.0;   // max |A/RT| over the formations present
    std::string affinityAt;
    scalar      affinityG = 0.0;     // sum n_j A_j [J]: G(species) - G(components)
    std::size_t nReactions = 0;
    scalar      charge = 0.0;        // |sum z m| / sum |z| m on the aqueous species
    scalar      phi = 1.0, pH = 7.0, I = 0.0;
    std::string refusal;             // non-empty: why it cannot be priced
    Refusal     refusalCode = Refusal::none;
};

TruePieces truePieces(const ThermoPackage& pkg, scalar T, const sVector& x)
{
    TruePieces p;
    const electrolyte::ReactiveVLE& eng = *pkg.reactiveEngine();
    const electrolyte::ReactiveVLEConfig& cfg = eng.config();
    const electrolyte::SpeciationSolver& solver = eng.speciation();
    const std::size_t iw = cfg.solventIdx;
    const Component& w = pkg.components()[iw];

    //  THE SAME SOLVE reactionEnthalpy prices H on (plain, electroneutral).
    const electrolyte::SpeciationResult res = eng.speciatePlain(T, x);
    electrolyte::IonState st;
    st.I = res.I;
    st.T = T;
    for (const auto& r : res.rows)
    {
        if (!(r.molality > 0.0)) continue;
        st.name.push_back(r.name);
        st.molality.push_back(r.molality);
        st.charge.push_back(r.z);
    }
    //  ln gamma_j and phi from the solver's OWN activity object, one evaluate
    //  at the solved state.  M_w is the package's (the kgw the molalities
    //  were formed on), so n_w ln a_w is the Gibbs-Duhem partner.
    if (cfg.activityModel == "meissner")
    {
        p.refusalCode = Refusal::noLnGammaAccessor;
        p.refusal = "the aqueous activity model 'meissner' is refused by name: its"
            " per-ion gammas (eq. 5.28) and its water activity (eq. 5.31 in a"
            " mixture) are two separate correlations, not one excess-Gibbs"
            " surface, and its q(T) rule has the wrong sign of d ln gamma/dT for"
            " NaCl, KCl, KBr, NaBr, BaCl2 and NaOH (Cisternas & Galleguillos"
            " 1989), so an enthalpy or entropy derived from it would be wrong;"
            " use pitzerHMW or bromley";
        return p;
    }
    const auto lg = lnGammaAndPhi(solver.activity(), st, T, cfg.solventMW);
    if (!lg)
    {
        p.refusalCode = Refusal::davies;
        p.refusal = "the aqueous activity model '" + cfg.activityModel + "' supplies"
            " no osmotic coefficient: the solver then sets a_w with phi = 1, which"
            " is not the Gibbs-Duhem partner of its ln gamma";
        return p;
    }

    p.sol.nWater = x[iw];
    p.sol.MwKg   = cfg.solventMW;
    p.sol.lnAw   = lg->lnAw;
    p.hWater = pkg.speciesPhaseEnthalpy(iw, T, constant::Pref, "liquid",
                   ThermoPackage::ReferenceContext::StandardPhase);
    p.sWater = w.s_formation(T, "liquid");
    p.sol.gWaterStar = p.hWater - T * p.sWater;
    p.phi = lg->phi;
    p.pH  = res.pH;
    p.I   = res.I;

    StandardStates stds(solver, T, p.hWater, p.sol.gWaterStar);
    std::string missing;
    const scalar kgw = x[iw] * cfg.solventMW;
    const scalar RT = constant::R * T;
    scalar waterInSpecies = 0.0, net = 0.0, gross = 0.0;
    std::map<std::string, scalar> lnA;
    for (std::size_t j = 0; j < st.name.size(); ++j)
    {
        const StdState& s0 = stds.of(st.name[j], missing);
        const scalar n = kgw * st.molality[j];
        p.sol.species.push_back({ st.name[j], n, st.charge[j], lg->lnGamma[j] });
        p.sol.standardG += n * s0.g;
        p.standardH     += n * s0.h;
        waterInSpecies  += n * s0.w;
        net   += st.charge[j] * st.molality[j];
        gross += std::abs(st.charge[j]) * st.molality[j];
        lnA[st.name[j]] = std::log(st.molality[j]) + lg->lnGamma[j];
    }
    if (!missing.empty())
    {
        p.refusalCode = Refusal::notIonPriced;
        p.refusal = "aqueous species '" + missing + "' has no hfAq or no sAq in its"
            " record: no standard Gibbs energy for it (curate aqueousThermo in"
            " species/" + missing + ".dat)";
        return p;
    }
    p.charge = gross > 0.0 ? std::abs(net) / gross : 0.0;
    if (p.charge > chargeTolerance)
    {
        std::ostringstream o;
        o << "the solved aqueous species carry a net charge (|sum z m| / sum |z| m = "
          << p.charge << " > " << chargeTolerance << ")";
        p.refusalCode = Refusal::chargedBasis;
        p.refusal = o.str();
        return p;
    }

    //  The free water that conserves the elements: the solvent component, plus
    //  the water each component's reference form carries (NaOH = Na + OH,
    //  OH = H2O - H), minus the water bound in the solved species.  H is
    //  priced on exactly these amounts (terms.relativeH reads 0).
    scalar waterInComponents = 0.0;
    for (std::size_t i = 0; i < pkg.components().size() && i < x.size(); ++i)
    {
        if (i == iw || !(x[i] > 0.0)) continue;
        for (const auto& b : pkg.components()[i].aqueousMapping())
            waterInComponents += x[i] * b.nu * stds.of(b.species.key, missing).w;
    }
    p.nWaterTrue = x[iw] + waterInComponents - waterInSpecies;

    //  I2: the affinity of every formation present, A/RT = ln K - ln Q, on
    //  the door's own activities.  With g_derived built from K this is
    //  exactly  -(mu_species - sum nu mu_master - nu_w mu_w)/RT.
    for (const auto& rx : solver.reactions())
    {
        const auto sp = lnA.find(rx.species);
        if (sp == lnA.end()) continue;
        scalar lnQ = sp->second - rx.nuWater * lg->lnAw;
        bool complete = true;
        for (const auto& [m, nu] : rx.masters)
        {
            const auto it = lnA.find(m);
            if (it == lnA.end()) { complete = false; break; }
            lnQ -= nu * it->second;
        }
        if (!complete) continue;
        const scalar a = std::log(10.0) * electrolyte::SpeciationSolver::logK_T(
            rx.logK25, rx.hasDH, rx.dH, rx.kt, T) - lnQ;
        ++p.nReactions;
        if (std::abs(a) > p.maxAffinity) { p.maxAffinity = std::abs(a); p.affinityAt = rx.species; }
        for (const Species& j : p.sol.species)
            if (j.name == rx.species) p.affinityG -= j.n * a * RT;
    }

    p.G = gibbs(p.sol, T)
        + (p.nWaterTrue - x[iw]) * (p.sol.gWaterStar + RT * p.sol.lnAw);
    return p;
}

AqueousState evaluateMultiSpecies(const ThermoPackage& pkg, scalar T, const sVector& x,
                                  bool gibbsHelmholtz)
{
    AqueousState st;
    const TruePieces p = truePieces(pkg, T, x);
    if (!p.refusal.empty())
    {
        st.refusal = p.refusalCode;
        st.reason  = p.refusal;
        return st;
    }
    st.H = pkg.H_liquid_formation(T, x);                   // READ, never recomputed
    st.G = p.G;
    st.S = (st.H - st.G) / T;
    st.priced = true;

    const scalar RT = constant::R * T;
    const scalar kgw = p.sol.nWater * p.sol.MwKg;
    scalar sumN_lnm = 0.0, sumN_lng = 0.0, sumM = 0.0;
    for (const Species& j : p.sol.species)
    {
        sumN_lnm += j.n * std::log(j.n / kgw);
        sumN_lng += j.n * j.lnGamma;
        sumM     += j.n / kgw;
    }
    st.terms.standardH = p.standardH;
    st.terms.standardS = (p.standardH - p.sol.standardG) / T;
    st.terms.solventS  = p.nWaterTrue * p.sWater;
    st.terms.mixingS   = -constant::R * (sumN_lnm - kgw * sumM);
    st.terms.excessG   = RT * (sumN_lng + p.nWaterTrue * p.sol.lnAw + kgw * sumM);
    st.terms.relativeH = st.H - p.nWaterTrue * p.hWater - p.standardH;
    st.terms.maxAffinity = p.maxAffinity;
    st.terms.affinityG   = p.affinityG;
    st.terms.trueCharge  = p.charge;
    st.terms.freeWater   = p.nWaterTrue;
    st.terms.reactions   = p.nReactions;
    st.terms.species     = p.sol.species.size();
    if (gibbsHelmholtz)
    {
        const scalar dT = 0.05;
        const TruePieces pp = truePieces(pkg, T + dT, x), pm = truePieces(pkg, T - dT, x);
        if (pp.refusal.empty() && pm.refusal.empty())
        {
            const scalar wp = pp.sol.gWaterStar / (T + dT), wm = pm.sol.gWaterStar / (T - dT);
            st.terms.solventGH = p.nWaterTrue
                * (-T * T * (wp - wm) / (2.0 * dT) - p.hWater);
            st.terms.omittedL = -T * T * (pp.G / (T + dT) - pm.G / (T - dT)) / (2.0 * dT)
                              - st.H - st.terms.solventGH;
        }
    }
    const std::string model = pkg.reactiveConfig()->activityModel;
    st.sources = {
        "water: pure-liquid leg of its record (h and s on the elements datum)",
        "master species: h = hfAq + cpAq (T - 298.15), s = sAq + cpAq ln(T/298.15)"
            " from their species records (no cpAq: flat, as the enthalpy rung"
            " reads it); H+(aq) = 0",
        "derived species: g = sum nu g_master + nu_w g*_w - RT ln K(T), the K(T)"
            " the speciation solved with",
        "a_w and gamma_j: " + model + " at the solved speciation (the solver's"
            " own activity object)",
        pkg.reactiveEngine()->heatOfMixingRule().supplied
            ? "H: the package's (ion rungs + heat of the aqueous reactions + the"
              " heat of mixing of " + model + ", -R T^2 sum n_j d ln gamma_j/dT on"
              " the solved species; omittedL is then the residual of the two)"
            : "H: the package's (ion rungs + heat of the aqueous reactions); no heat of"
              " dilution in it (printed as omittedL, not added)" };
    if (model == "bromley")
        st.sources.push_back("omittedL (heat of dilution, bromley): from a"
            " temperature CORRELATION of activity (Bromley eq. 33, Meissner-"
            "Kusik-Tester), not calorimetry: its sign is not reliable");

    //  Announced once per run, and again whenever a liquid's worst affinity
    //  is above the tolerance: G is then not at the minimum the solver claims.
    static std::mutex announceMutex;
    static bool announced = false;
    bool first = false;
    {
        std::lock_guard<std::mutex> lock(announceMutex);
        first = !announced;
        announced = true;
    }
    if (first)
        std::cerr << "[thermo] S_liquid (speciated electrolyte): S = (H - G)/T, G on"
                     " the " << p.sol.species.size() << " aqueous species of the solved"
                     " speciation (" << model << "; first liquid: pH " << p.pH
                  << ", I " << p.I << " mol/kg, phi " << p.phi << ", "
                  << p.nReactions << " formations, max |A/RT| " << p.maxAffinity
                  << ", true-basis charge " << p.charge
                  << ") (docs: sec:aqueous-caloric-speciated)\n";
    if (first && model == "bromley")
        std::cerr << "[thermo] S_liquid (bromley): the heat of dilution is NOT in H"
                     " (omittedL, the Gibbs-Helmholtz residual of the solution part);"
                     " bromley's temperature slope is a CORRELATION of activity data"
                     " (Bromley eq. 33, Meissner-Kusik-Tester), not calorimetry: the"
                     " sign of omittedL is not reliable\n";
    if (p.maxAffinity > affinityTolerance)
    {
        std::ostringstream o;
        o << "the speciation leaves an affinity |A/RT| = " << p.maxAffinity
          << " on the formation of '" << p.affinityAt << "' (tolerance "
          << affinityTolerance << "): G is priced " << std::abs(p.affinityG)
          << " J/mol of liquid away from its equilibrium value at T = " << T << " K";
        if (AdvisoryLog::instance().addAnnouncedOnce("aqueousCaloricAffinity:" + p.affinityAt,
                "thermo", "warning", "aqueous caloric door", o.str()))
            std::cerr << "[thermo] aqueous caloric door: " << o.str() << "\n";
    }
    return st;
}

} // namespace

const char* code(Refusal r)
{
    switch (r)
    {
        case Refusal::none:                return "PRICED";
        case Refusal::notIonPriced:        return "R1_NOT_ION_PRICED";
        case Refusal::lumpedMolecularSalt: return "R2_LUMPED_MOLECULAR_SALT";
        case Refusal::davies:              return "R3_DAVIES_NOT_GIBBS_DUHEM";
        case Refusal::belowSolventBound:   return "R4_BELOW_SOLVENT_BOUND";
        case Refusal::chargedBasis:        return "R5_CHARGED_BASIS";
        case Refusal::noLnGammaAccessor:   return "R6_NO_LN_GAMMA_ACCESSOR";
    }
    return "UNKNOWN";
}

scalar gibbs(const Solution& s, scalar T)
{
    if (!(s.nWater > 0.0))
        throw std::invalid_argument("aqueousCaloric::gibbs: no solvent water");
    const scalar RT = constant::R * T;
    const scalar kgw = s.nWater * s.MwKg;
    scalar g = s.nWater * (s.gWaterStar + RT * s.lnAw) + s.standardG;
    for (const Species& j : s.species)
    {
        if (j.n < 0.0)
            throw std::invalid_argument("aqueousCaloric::gibbs: species '"
                + j.name + "' has a negative amount");
        if (j.n == 0.0) continue;
        g += j.n * RT * (std::log(j.n / kgw) + j.lnGamma);
    }
    return g;
}

scalar relativeCharge(const std::vector<Species>& sp)
{
    scalar net = 0.0, gross = 0.0;
    for (const Species& j : sp) { net += j.z * j.n; gross += std::abs(j.z) * j.n; }
    return gross > 0.0 ? std::abs(net) / gross : 0.0;
}

std::optional<LnGammaPhi> lnGammaAndPhi(const electrolyte::AqueousActivity& model,
                                        const electrolyte::IonState& st, scalar T,
                                        scalar MwKg)
{
    const electrolyte::ActivityResult ar = model.evaluate(st, T);
    if (!ar.osmotic) return std::nullopt;            // Davies: phi = 1 in the solver
    LnGammaPhi out;
    out.phi = ar.osmotic();
    scalar sumM = 0.0;
    for (std::size_t j = 0; j < st.molality.size(); ++j)
    {
        const scalar z = st.charge[j];
        const scalar g = ar.gammaNamed ? ar.gammaNamed(st.name[j], z) : ar.gamma(z);
        out.lnGamma.push_back(std::log(g));
        sumM += st.molality[j];
    }
    out.lnAw = -MwKg * out.phi * sumM;
    return out;
}

std::map<std::string, scalar>
reactionAffinities(const electrolyte::SpeciationResult& res,
                   const std::vector<electrolyte::SpeciationReaction>& rxns,
                   const electrolyte::AqueousActivity& model, scalar T)
{
    electrolyte::IonState st;
    st.I = res.I;
    st.T = T;
    for (const auto& r : res.rows)
    {
        st.name.push_back(r.name);
        st.molality.push_back(r.molality);
        st.charge.push_back(r.z);
    }
    std::map<std::string, scalar> out;
    const auto lg = lnGammaAndPhi(model, st, T);
    if (!lg) return out;
    std::map<std::string, scalar> lnA;
    for (std::size_t j = 0; j < st.name.size(); ++j)
        if (st.molality[j] > 0.0)
            lnA[st.name[j]] = std::log(st.molality[j]) + lg->lnGamma[j];
    for (const auto& rx : rxns)
    {
        auto sp = lnA.find(rx.species);
        if (sp == lnA.end()) continue;               // not in this solution
        scalar lnQ = sp->second - rx.nuWater * lg->lnAw;
        bool complete = true;
        for (const auto& [master, nu] : rx.masters)
        {
            auto it = lnA.find(master);
            if (it == lnA.end()) { complete = false; break; }
            lnQ -= nu * it->second;
        }
        if (!complete) continue;
        const scalar lnK = std::log(10.0) * electrolyte::SpeciationSolver::logK_T(
            rx.logK25, rx.hasDH, rx.dH, rx.kt, T);
        out[rx.species] = lnK - lnQ;
    }
    return out;
}

namespace {
//  C776 S3: the liquid of a package whose electrolyte model answers from a
//  DEDICATED formulation of the exact set (DedicatedFormulation.H).  The
//  formulation's own entropy, on the engine datum:
//      S = n_w s_w(T) + n_s [Phi_S(T, m) + B_s],
//  s_w the engine's pure liquid water (the leg the molecular loop of
//  S_liquid_formation reads), Phi_S + B_s from the formulation; H is READ
//  from H_liquid_formation (n_w h_w + n_s [Phi_H + B_h]); G = H - T S.  No
//  ideal-mixing term is added: the formulation's s(T, x) is the solution's
//  whole entropy, mixing included.
AqueousState evaluateDedicated(const ThermoPackage& pkg, scalar T, const sVector& x)
{
    AqueousState st;
    const ElectrolyteModel& el = pkg.electrolyte();
    const std::size_t is = el.soluteIndex(), iw = el.solventIndex();
    const Component& w = pkg.components()[iw];
    const scalar m = x[is] / (x[iw] * w.MW() * 1.0e-3);
    const scalar hWater = pkg.speciesPhaseEnthalpy(iw, T, constant::Pref, "liquid",
                              ThermoPackage::ReferenceContext::StandardPhase);
    const scalar sWater = w.s_formation(T, "liquid");
    const scalar sSalt  = el.dedicatedSaltEntropy(m, T);
    const scalar hSalt  = el.aqueousSaltEnthalpy(m, T);
    st.H = pkg.H_liquid_formation(T, x);                   // READ, never recomputed
    st.S = x[iw] * sWater + x[is] * sSalt;
    st.G = st.H - T * st.S;
    st.priced = true;
    st.terms.solventS  = x[iw] * sWater;
    st.terms.standardH = x[is] * hSalt;
    st.terms.standardS = x[is] * sSalt;
    st.terms.relativeH = st.H - x[iw] * hWater - x[is] * hSalt;
    const DedicatedFormulation& d = *el.dedicated();
    st.sources = {
        "water: pure-liquid leg of its record (h and s on the elements datum)",
        "salt '" + el.soluteName() + "': Phi_H + B_h and Phi_S + B_s of the dedicated"
            " formulation " + d.model + " (" + d.citation + "), engine datum",
        "a_w: " + d.model + " Eq. (1), p(T,x)/p_s(T) (the surface the flash used)" };
    static std::mutex announceMutex;
    static std::set<std::string> announced;
    bool first = false;
    {
        std::lock_guard<std::mutex> lock(announceMutex);
        first = announced.insert(el.soluteName()).second;
    }
    if (first)
        std::cerr << "[thermo] S_liquid(" << el.soluteName() << "): dedicated formulation "
                  << d.model << ", S = n_w s_w(T) + n_s [Phi_S(T,m) + B_s], B_s = "
                  << d.patekLiBr->Bs() << " J/(mol K); s_w the engine's liquid water"
                     " (docs: sec:dedicated-formulation)\n";
    return st;
}
} // namespace

Refusal classify(const ThermoPackage& pkg, const sVector& x, std::string* why)
{
    const auto& comps = pkg.components();
    const std::size_t iw = pkg.hasElectrolyte() ? pkg.electrolyte().solventIndex()
                                                : waterIndex(pkg);
    if (iw >= comps.size() || iw >= x.size() || !(x[iw] > xFloor))
        return refuseWith(Refusal::notIonPriced,
            "the liquid carries no solvent water: it is no aqueous solution", why);

    //  ---- the single-salt electrolyte package (Pitzer / eNRTL / OlssonNaOH)
    if (pkg.hasElectrolyte())
    {
        const ElectrolyteModel& el = pkg.electrolyte();
        //  C776 S3: a dedicated formulation prices S itself (evaluate); the
        //  set is exact, so no co-solute can be present.
        if (el.dedicated()) return Refusal::none;
        if (!el.hasLnGammaAccessor())
            return refuseWith(Refusal::noLnGammaAccessor, "the " + el.modelName()
                + " model has no ln-gamma accessor on ONE excess-Gibbs surface (its"
                  " water activity and its enthalpy are separate fitted correlations,"
                  " lphiConsistencyGap); its liquid entropy is not defined here", why);
        const std::size_t is = el.soluteIndex();
        for (std::size_t i = 0; i < comps.size() && i < x.size(); ++i)
            if (i != is && i != iw && x[i] > xFloor)
                return refuseWith(Refusal::notIonPriced, "component '" + comps[i].name()
                    + "' is a molecular co-solute: its enthalpy sits on a pure-liquid"
                      " datum with ideal mixing while the salt's activity ignores it,"
                      " so no one G holds both", why);
        if (!el.hasAqueousReference())
            return refuseWith(Refusal::notIonPriced, "salt '" + el.soluteName()
                + "' has no aqueous ion reference (hfAq of its ions): its enthalpy is"
                  " not on the ion datum", why);
        if (!el.hasAqueousEntropy())
            return refuseWith(Refusal::notIonPriced, "salt '" + el.soluteName()
                + "' has an ion with no sAq: no standard entropy of the ion reference", why);
        if (!comps[iw].hasCpLiquid())
            return refuseWith(Refusal::notIonPriced,
                "the solvent water has no liquid heat capacity", why);
        scalar nuC = 1.0, nuA = 1.0, zC = 1.0, zA = 1.0;
        el.saltStoichiometry(nuC, nuA, zC, zA);
        const scalar gross = nuC * zC + nuA * zA;
        if (gross > 0.0 && std::abs(nuC * zC - nuA * zA) / gross > chargeTolerance)
            return refuseWith(Refusal::chargedBasis, "salt '" + el.soluteName()
                + "' is not electroneutral (nu_c z_c != nu_a z_a)", why);
        return Refusal::none;
    }

    //  ---- a reactive package (C631) or a molecular package with ions --------
    const bool reactive = pkg.hasReactiveEquilibrium();
    if (!reactive)
        for (std::size_t i = 0; i < comps.size() && i < x.size(); ++i)
            if (x[i] > xFloor && isLumpedSalt(pkg, i))
                return refuseWith(Refusal::lumpedMolecularSalt, "component '"
                    + comps[i].name() + "' is a salt LUMPED as one molecular particle:"
                      " the flash counts it as ONE particle (a_w = x_w) and it has no"
                      " enthalpy datum, so neither an ion G nor a one-particle G sits"
                      " on the datum H uses", why);

    const scalar q = componentRelativeCharge(pkg, x);
    if (q > chargeTolerance)
    {
        std::ostringstream o;
        o << "the liquid's aqueous-species basis carries a net charge (|sum z n| / sum |z| n = "
          << q << " > " << chargeTolerance << "): H and S would depend on the"
             " H+(aq) = 0 convention";
        return refuseWith(Refusal::chargedBasis, o.str(), why);
    }

    std::string aqModel;
    if (reactive && pkg.reactiveConfig()) aqModel = pkg.reactiveConfig()->activityModel;
    else if (pkg.aqueousChemistry().declared) aqModel = pkg.aqueousChemistry().activityModel;
    bool hasIon = false;
    for (std::size_t i = 0; i < comps.size() && i < x.size(); ++i)
        if (x[i] > xFloor && (pkg.onIonDerivedLeg(i) || componentCharge(pkg, i) != 0.0))
            hasIon = true;
    if ((reactive || hasIon) && lower(aqModel) == "davies")
        return refuseWith(Refusal::davies, "the aqueous activity is Davies: the solver"
            " sets a_w with phi = 1, which is not the Gibbs-Duhem partner of"
            " ln gamma_Davies, so its equilibrium is no minimum of any G", why);

    if (reactive)
    {
        scalar nTot = 0.0;
        for (const scalar v : x) nTot += std::max(v, 0.0);
        if (x[iw] < electrolyte::ReactiveVLE::reactionHeatSolventBound * nTot)
            return refuseWith(Refusal::belowSolventBound,
                "x_solvent is below the reaction-heat bound of the reactive package"
                " (C631: H steps there; S would inherit the step)", why);
    }

    //  What is left: a solute with no ion-priced enthalpy, or a liquid whose
    //  solutes are all ion-priced (C661 A2: onAqueousSpeciesLeg for a master
    //  ion or a neutral master; C631: onIonDerivedLeg for a strong titrant).
    //  The second is the MULTI-SPECIES AQUEOUS-SPECIES BASIS (C661 A1b): priced on the
    //  reactive engine's own speciation, under an activity model that carries
    //  its osmotic coefficient (pitzerHMW).
    for (std::size_t i = 0; i < comps.size() && i < x.size(); ++i)
        if (x[i] > xFloor && i != iw && !pkg.onIonDerivedLeg(i)
         && !pkg.onAqueousSpeciesLeg(i))
            return refuseWith(Refusal::notIonPriced, "component '" + comps[i].name()
                + "' is not ion-priced (no aqueous ion rung for its enthalpy)", why);
    if (!reactive || !pkg.reactiveEngine())
        return refuseWith(Refusal::notIonPriced, "the package has no reactive"
            " speciation engine: the aqueous species of this liquid are not solved"
            " on it, so there is no speciation to build G on", why);
    if (!pkg.reactiveConfig()->organic.members.empty())
        return refuseWith(Refusal::notIonPriced, "the package declares a second"
            " (organic) liquid: its heat of aqueous reactions is not priced"
            " (C631), so H has no partner G here", why);
    return Refusal::none;
}

AqueousState evaluate(const ThermoPackage& pkg, scalar T, scalar P, const sVector& x,
                      bool gibbsHelmholtz)
{
    (void)P;    // the solutes' pressure leg is A3's; S_stream_formation adds
                // liquidPressureEntropy beside this, unchanged
    AqueousState st;
    if (pkg.hasElectrolyte())
    {
        const ElectrolyteModel& el = pkg.electrolyte();
        const std::size_t is = el.soluteIndex();
        //  No salt in this liquid: H takes the molecular loop (ideal, no
        //  excess: gamma = 1 when x_salt = 0) and the molecular entropy loop
        //  is its exact partner.
        if (is < x.size() && !(x[is] > xFloor)) { st.saltFree = true; return st; }
    }
    st.refusal = classify(pkg, x, &st.reason);
    if (st.refusal != Refusal::none) return st;
    if (!pkg.hasElectrolyte()) return evaluateMultiSpecies(pkg, T, x, gibbsHelmholtz);

    const ElectrolyteModel& el = pkg.electrolyte();
    const std::size_t is = el.soluteIndex(), iw = el.solventIndex();
    if (el.dedicated()) return evaluateDedicated(pkg, T, x);
    const SaltPieces p = saltPieces(pkg, T, x);
    st.H = pkg.H_liquid_formation(T, x);                   // READ, never recomputed
    st.G = gibbs(p.sol, T);
    st.S = (st.H - st.G) / T;
    st.priced = true;

    const scalar RT = constant::R * T;
    const scalar kgw = p.sol.nWater * p.sol.MwKg;
    scalar sumN_lnm = 0.0, sumN_lng = 0.0, sumM = 0.0;
    for (const Species& j : p.sol.species)
    {
        sumN_lnm += j.n * std::log(j.n / kgw);
        sumN_lng += j.n * j.lnGamma;
        sumM     += j.n / kgw;
    }
    st.terms.standardH = x[is] * p.h0;
    st.terms.standardS = x[is] * p.s0;
    st.terms.solventS  = x[iw] * p.sWater;
    st.terms.mixingS   = -constant::R * (sumN_lnm - p.sol.nWater * p.sol.MwKg * sumM);
    st.terms.excessG   = RT * (sumN_lng + p.sol.nWater * (p.sol.lnAw + p.sol.MwKg * sumM));
    st.terms.relativeH = st.H - x[iw] * p.hWater - x[is] * p.h0;
    if (gibbsHelmholtz)
    {
        const scalar dT = 0.05;
        const SaltPieces pp = saltPieces(pkg, T + dT, x), pm = saltPieces(pkg, T - dT, x);
        const scalar gp = gibbs(pp.sol, T + dT) / (T + dT);
        const scalar gm = gibbs(pm.sol, T - dT) / (T - dT);
        const scalar wp = pp.sol.gWaterStar / (T + dT), wm = pm.sol.gWaterStar / (T - dT);
        st.terms.solventGH = x[iw] * (-T * T * (wp - wm) / (2.0 * dT) - p.hWater);
        st.terms.omittedL  = -T * T * (gp - gm) / (2.0 * dT) - st.H - st.terms.solventGH;
    }
    st.sources = {
        "water: pure-liquid leg of its record (h and s on the elements datum)",
        "salt '" + el.soluteName() + "' standard state: h = sum nu hfAq + Cp(T) leg"
            " of the ion reference; s = sum nu sAq + INT cp_eff/T dT of the SAME"
            " Cp(T) (Gibbs-Helmholtz exact on the standard part)",
        "a_w and gamma_pm: " + el.modelName() + " (the surface the flash used)",
        std::string("heat of dilution L_phi in H: ")
            + (el.calorimetricFit() ? "ON (calorimetric fit); S carries L_phi/T"
                                    : "OFF; printed as omittedL, not added") };
    static std::mutex announceMutex;                  // once per salt per run
    static std::set<std::string> announced;
    bool first = false;
    {
        std::lock_guard<std::mutex> lock(announceMutex);
        first = announced.insert(el.soluteName()).second;
    }
    if (first)
        std::cerr << "[thermo] S_liquid(" << el.soluteName() << "): aqueous ion"
                     " reference, s = sum nu sAq + INT cp_eff/T dT = "
                  << el.standardSaltEntropy(298.15) << " J/(mol K) at 25 C; a_w and"
                     " gamma_pm from " << el.modelName() << "; S = (H - G)/T"
                     " (docs: sec:aqueous-caloric)\n";
    return st;
}

[[noreturn]] void refuse(const AqueousState& st, const std::string& caller)
{
    throw std::runtime_error(caller + ": [" + code(st.refusal) + "] the liquid's"
        " entropy is refused by the aqueous caloric door: " + st.reason + ".");
}

void refuseIfNamed(const ThermoPackage& pkg, const sVector& x, const std::string& caller)
{
    AqueousState st;
    st.refusal = classify(pkg, x, &st.reason);
    if (st.refusal != Refusal::none && st.refusal != Refusal::notIonPriced)
        refuse(st, caller);
}

} // namespace aqueousCaloric
} // namespace Choupo
