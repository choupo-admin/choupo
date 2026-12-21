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

/*---------------------------------------------------------------------------*\
  ENRTLActivity -- see ENRTLActivity.H (C715 E4-0d, design note E4-0a Rev 1
  sections 2.1, 2.2 and 4).
\*---------------------------------------------------------------------------*/

#include "thermo/electrolyte/ENRTLActivity.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "core/Dictionary.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/electrolyte/SolventProperties.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <ostream>
#include <sstream>
#include <stdexcept>
#include <functional>
#include <map>
#include <memory>

namespace Choupo {
namespace electrolyte {

namespace {

std::string stripCharge(std::string s)
{
    while (!s.empty() && (s.back() == '+' || s.back() == '-')) s.pop_back();
    return s;
}

DictPtr setRecord(const std::string& set, const std::string& file)
{
    const fs::path p = records::resolveRecord("parameters/eNRTL/" + set + "/" + file);
    if (p.empty() || !fs::exists(p))
        throw std::runtime_error("eNRTL set '" + set + "': parameters/eNRTL/" + set + "/"
            + file + " not found -- a set-owned model reads its parameters from its own"
              " directory only (design note C715 E4-0a, section 2.3).");
    return Dictionary::fromFile(p.string());
}

double speciesMW(const std::string& sp)
{
    if (sp == "H2O") return ENRTLActivity::Mw;
    if (DictPtr r = rawSpeciesRecord(sp))
        if (r->found("MW")) return r->subDict("MW")->lookupScalar("value");
    throw std::runtime_error("eNRTL: species '" + sp + "' has no MW in species/" + sp
                             + ".dat -- a solvent's molar mass enters the mixed-solvent"
                               " mass fractions (eq 7, eq 8).");
}

} // namespace

std::string setLabelSpecies(const std::string& label)
{
    const std::string b = stripCharge(label);
    if (b == "H3O" || b == "H") return "H";
    if (b == "H2O" || b == ThermoPackage::defaultAqueousSolvent()) return "H2O";
    if (rawSpeciesRecord(b)) return b;
    //  a component whose aqueousMapping names exactly one species
    {
        const fs::path c = records::resolveRecord("components/" + b + ".dat");
        if (!c.empty() && fs::exists(c))
        {
            auto d = Dictionary::fromFile(c.string());
            if (d->found("aqueousMapping"))
            {
                const auto m = d->lookupDictList("aqueousMapping");
                if (m.size() == 1) return m[0]->lookupWord("species");
            }
        }
    }
    //  a neutral species whose formula is the label (CO2 -> CO2aq)
    for (const char* cand : { "aq", "(aq)" })
    {
        const std::string s = b + cand;
        if (DictPtr r = rawSpeciesRecord(s))
            if (r->lookupWordOrDefault("formula", "") == b
                && static_cast<int>(r->lookupScalarOrDefault("charge", 1.0)) == 0)
                return s;
    }
    //  the printed protonated amine <amine>H -> species record H<amine>
    if (b.size() > 1 && b.back() == 'H' && rawSpeciesRecord("H" + b.substr(0, b.size() - 1)))
        return "H" + b.substr(0, b.size() - 1);
    throw std::runtime_error("eNRTL set: the label '" + label + "' names no species record,"
        " no component with one aqueousMapping species, and no neutral species of that"
        " formula -- add the species record or correct the set's label.");
}

ENRTLActivity::ENRTLActivity(const std::string& set)
    : set_(set), name_("eNRTL/" + set),
      pHScale_("set " + set + " rational, converted to molal on true water: pH = -log10(m_H gamma'_H)"
               " = -log10(a_H3O,m) + log10 a_w")
{
    DictPtr s = setRecord(set, "set.dat");
    if (s->lookupWordOrDefault("model", "") != "eNRTL")
        throw std::runtime_error("eNRTL set '" + set + "': set.dat declares model '"
            + s->lookupWordOrDefault("model", "") + "', not eNRTL.");
    for (const auto& w : s->lookupWordList("solvents"))
        solventSpecies_.push_back(setLabelSpecies(w));
    {
        //  which derivative of the one G* the set was regressed with (C715 E4-H)
        const std::string d = s->lookupWordOrDefault("derivative", "chenEvans1986");
        if (d == "chenEvans1986") derivative_ = ENRTLDerivative::chenEvans1986;
        else if (d == "refinedBollas2008") derivative_ = ENRTLDerivative::refinedBollas2008;
        else throw std::runtime_error("eNRTL set '" + set + "': derivative '" + d + "' is not one"
                                      " of chenEvans1986, refinedBollas2008.");
    }
    if (solventSpecies_.empty() || solventSpecies_[0] != "H2O")
        throw std::runtime_error("eNRTL set '" + set + "': the first solvent must be water.");
    {
        auto f = s->subDict("fixed");
        rho_ = f->lookupScalar("rho");
        bornRadius_ = f->lookupScalar("bornRadius");
        auto a = f->subDict("alpha");
        alphaMM_         = a->lookupScalar("moleculeMolecule");
        alphaWaterIon_   = a->lookupScalar("waterIon");
        alphaAmineIon_   = a->lookupScalar("alkanolamineIon");
        alphaAcidGasIon_ = a->lookupScalar("acidGasIon");
        auto d = s->subDict("defaultTauDirections");
        auto two = [&](const char* k, ENRTLTau* out)
        {
            const auto v = d->lookupList(k);
            if (v.size() != 2) throw std::runtime_error("eNRTL set: defaultTauDirections " + std::string(k) + " needs 2 numbers");
            out[0] = { v[0], 0.0 }; out[1] = { v[1], 0.0 };
        };
        two("waterIon", defWaterIon_);
        two("alkanolamineIon", defAmineIon_);
        two("acidGasIon", defAcidGasIon_);
    }
    {
        auto d = s->subDict("dielectricConstant");
        for (std::size_t k = 1; k < solventSpecies_.size(); ++k)
        {
            const std::string comp = s->lookupWordList("solvents")[k];
            if (!d->found(comp))
                throw std::runtime_error("eNRTL set '" + set + "': no dielectricConstant for solvent " + comp);
            auto e = d->subDict(comp);
            dielectric_[solventSpecies_[k]] = { e->lookupScalar("D0"), e->lookupScalar("D1"),
                                                e->lookupScalar("T0") };
        }
    }
    {
        auto r = s->subDict("windows")->subDict("regressed");
        const auto Tr = r->lookupList("Trange");
        const auto L  = r->lookupList("loading");
        if (Tr.size() == 2) { TloReg_ = Tr[0]; ThiReg_ = Tr[1]; }
        if (L.size() == 2)  { loadLo_ = L[0]; loadHi_ = L[1]; }
        // The species the loading is counted on are the SET's (its record
        // names them); the code holds no species name of its own.
        if (loadHi_ > 0.0)
        {
            if (!r->found("loadingOf") || !r->found("loadingPer"))
                throw std::runtime_error("eNRTL set '" + set + "': windows.regressed gives a"
                    " `loading` window but not `loadingOf` and `loadingPer` (the species"
                    " counted in the numerator and in the denominator of the loading).");
            loadingOf_  = r->lookupWordList("loadingOf");
            loadingPer_ = r->lookupWordList("loadingPer");
        }
    }
    DictPtr p = setRecord(set, "pairs.dat");
    if (p->lookupWordOrDefault("convention", "") != s->lookupWord("convention"))
        throw std::runtime_error("eNRTL set '" + set + "': pairs.dat does not carry the set's"
                                 " convention " + s->lookupWord("convention") + " (R-A3).");
    std::map<std::pair<std::string,std::string>, std::pair<ENRTLTau,double>> dir;
    for (const auto& e : p->lookupDictList("moleculePairs"))
        dir[{ setLabelSpecies(e->lookupWord("first")), setLabelSpecies(e->lookupWord("second")) }]
            = { ENRTLTau{ e->lookupScalar("a"), e->lookupScalar("b") }, e->lookupScalar("alpha") };
    for (const auto& [k, v] : dir)
    {
        auto back = dir.find({ k.second, k.first });
        Pair pr;
        pr.t12 = v.first; pr.alpha = v.second;
        if (back != dir.end()) pr.t21 = back->second.first;
        molPairs_[k] = pr;
    }
    for (const auto& e : p->lookupDictList("ionPairs"))
    {
        IonPair ip;
        ip.molecule = setLabelSpecies(e->lookupWord("molecule"));
        ip.cation   = setLabelSpecies(e->lookupWord("cation"));
        ip.anion    = setLabelSpecies(e->lookupWord("anion"));
        ip.alpha    = e->lookupScalar("alpha");
        auto t1 = e->subDict("tau_m_ca"), t2 = e->subDict("tau_ca_m");
        ip.tmca = { t1->lookupScalar("a"), t1->lookupScalar("b") };
        ip.tcam = { t2->lookupScalar("a"), t2->lookupScalar("b") };
        ionPairs_.push_back(ip);
    }
}

ActivityDomain ENRTLActivity::validityDomain() const
{
    ActivityDomain d;
    d.subject = "eNRTL (set " + set_ + ")";
    d.source  = "Austgen et al., Ind. Eng. Chem. Res. 28 (1989) 1060: the set states a"
                " temperature and amine window, not an ionic-strength band (domainNote)";
    return d;   // I_max 0: no ionic-strength bound stated
}

void ENRTLActivity::setSolventDensity(const std::string& solvent,
                                      std::function<double(double)> rho)
{
    density_[setLabelSpecies(solvent)] = std::move(rho);
}

ENRTLActivity::Kind ENRTLActivity::kindOf(const std::string& sp, int z) const
{
    if (z != 0) return Kind::ion;
    if (sp == "H2O") return Kind::water;
    for (std::size_t k = 1; k < solventSpecies_.size(); ++k)
        if (solventSpecies_[k] == sp) return Kind::amine;
    for (const auto& [k, v] : molPairs_)
        if (k.first == sp || k.second == sp) return Kind::acidGas;
    return Kind::inert;   // N2aq, O2aq: every tau 0, no ion-pair parameters (design 2.3)
}

ENRTLSolventState ENRTLActivity::solventState(double T, const std::vector<std::string>& species) const
{
    ENRTLSolventState s;
    s.D.assign(species.size(), 0.0); s.dDdT = s.D; s.density = s.D; s.dDensitydT = s.D;
    const double h = 1.0e-3;
    auto rhoW = [&](double t)
    {
        auto it = density_.find("H2O");
        return it != density_.end() ? it->second(t) : 1.0e-3 * Mw / SolventProperties::vWater(t);
    };
    for (std::size_t i = 0; i < species.size(); ++i)
    {
        if (species[i] == "H2O")
        {
            s.D[i] = SolventProperties::epsWater(T);
            s.dDdT[i] = (SolventProperties::epsWater(T + h) - SolventProperties::epsWater(T - h)) / (2 * h);
            s.density[i] = rhoW(T);
            s.dDensitydT[i] = (rhoW(T + h) - rhoW(T - h)) / (2 * h);
            continue;
        }
        auto dc = dielectric_.find(species[i]);
        if (dc == dielectric_.end()) continue;
        const auto& c = dc->second;
        s.D[i] = c[0] + c[1] * (1.0 / T - 1.0 / c[2]);
        s.dDdT[i] = -c[1] / (T * T);
        auto rd = density_.find(species[i]);
        if (rd == density_.end())
            throw std::runtime_error("eNRTL set '" + set_ + "': no liquid density for solvent "
                + species[i] + " -- the caller injects it from liquidProperty::evaluate"
                  " (CLAUDE.md section 6); no constant stands in for it.");
        s.density[i] = rd->second(T);
        s.dDensitydT[i] = (rd->second(T + h) - rd->second(T - h)) / (2 * h);
    }
    return s;
}

ENRTLMixedAqueousParameters ENRTLActivity::parametersFor(const std::vector<std::string>& species,
                                                         const std::vector<int>& charge) const
{
    ENRTLMixedAqueousParameters p;
    p.rho = rho_;
    p.derivative = derivative_;
    for (std::size_t i = 0; i < species.size(); ++i)
    {
        ENRTLMixedAqueousSpecies s;
        s.name = species[i];
        s.charge = charge[i];
        const Kind k = kindOf(species[i], charge[i]);
        s.solvent = (k == Kind::water || k == Kind::amine);
        s.molarMass = s.solvent ? speciesMW(species[i]) : 0.0;
        s.bornRadius = bornRadius_;
        p.species.push_back(s);
    }
    p.allocate();
    const std::size_t n = species.size();
    for (std::size_t i = 0; i < n; ++i)
        for (std::size_t j = i + 1; j < n; ++j)
        {
            if (charge[i] != 0 || charge[j] != 0) continue;
            auto it = molPairs_.find({ species[i], species[j] });
            auto jt = molPairs_.find({ species[j], species[i] });
            if (it != molPairs_.end())
                p.setMoleculePair(i, j, it->second.t12, it->second.t21, it->second.alpha);
            else if (jt != molPairs_.end())
                p.setMoleculePair(i, j, jt->second.t21, jt->second.t12, jt->second.alpha);
            else
                p.setMoleculePair(i, j, {}, {}, alphaMM_);
        }
    for (std::size_t m = 0; m < n; ++m)
    {
        if (charge[m] != 0) continue;
        const Kind km = kindOf(species[m], 0);
        for (std::size_t c = 0; c < n; ++c)
        {
            if (charge[c] <= 0) continue;
            for (std::size_t a = 0; a < n; ++a)
            {
                if (charge[a] >= 0) continue;
                bool done = false;
                for (const auto& ip : ionPairs_)
                    if (ip.molecule == species[m] && ip.cation == species[c] && ip.anion == species[a])
                    { p.setIonPair(m, c, a, ip.tmca, ip.tcam, ip.alpha); done = true; break; }
                if (done) continue;
                switch (km)
                {
                case Kind::water:   p.setIonPair(m, c, a, defWaterIon_[0], defWaterIon_[1], alphaWaterIon_); break;
                case Kind::amine:   p.setIonPair(m, c, a, defAmineIon_[0], defAmineIon_[1], alphaAmineIon_); break;
                case Kind::acidGas: p.setIonPair(m, c, a, defAcidGasIon_[0], defAcidGasIon_[1], alphaAcidGasIon_); break;
                default:            p.setIonPair(m, c, a, {}, {}, alphaWaterIon_); break;
                }
            }
        }
    }
    return p;
}

const ENRTLMixedAqueous& ENRTLActivity::kernelFor(const std::vector<std::string>& species,
                                                  const std::vector<int>& charge) const
{
    std::string key;
    for (std::size_t i = 0; i < species.size(); ++i)
        key += species[i] + ":" + std::to_string(charge[i]) + ";";
    if (kernel_ && key == kernelKey_) return *kernel_;
    ENRTLMixedAqueousParameters p = parametersFor(species, charge);
    kernel_ = std::make_unique<ENRTLMixedAqueous>(std::move(p));
    kernelKey_ = key;
    return *kernel_;
}

double ENRTLActivity::lnGammaInfiniteDilution(const std::string& label, double T) const
{
    const std::string sp = setLabelSpecies(label);
    //  Water and the molecule alone: no ion, so PDH and Born vanish and both
    //  derivative conventions coincide; the kernel's short-range derivative at
    //  n_w = 1, n_sp = 0 IS ln gamma_sp at infinite dilution (pure-liquid scale).
    const ENRTLMixedAqueous K(parametersFor({ "H2O", sp }, { 0, 0 }));   // not the cached kernel
    std::vector<double> d, inf;
    K.refinedPieces(T, { 1.0, 0.0 }, d, inf);
    return d[1];
}

ActivityResult ENRTLActivity::evaluate(const IonState& st, double T) const
{
    ActivityResult r;
    r.A = ENRTLMixedAqueous::aPhi(T, SolventProperties::epsWater(T),
                                  1.0e-3 * Mw / SolventProperties::vWater(T));
    const std::string who = name_;
    r.gamma = [who](double) -> double
    {
        throw std::logic_error(who + ": a charge-only gamma does not exist on this set;"
                               " the solver must ask by name (gammaNamed).");
    };
    if (st.name.empty()) return r;

    std::vector<std::string> species{ "H2O" };
    std::vector<int> charge{ 0 };
    std::vector<double> n{ st.waterRatio * 1000.0 / Mw };
    for (std::size_t k = 0; k < st.name.size(); ++k)
    {
        species.push_back(st.name[k]);
        charge.push_back(static_cast<int>(std::lround(st.charge[k])));
        n.push_back(st.molality[k]);
    }
    const ENRTLMixedAqueous& K = kernelFor(species, charge);
    const ENRTLSolventState s = solventState(T, species);
    std::vector<double> lnG;
    K.lnGammaServed(T, n, s, lnG);
    //  The refined ln gamma is defined on neutral compositions only; at a
    //  speciation cold start (every master free, H+ 1e-7) the kernel serves the
    //  Chen-Evans derivative of the same G as a seed (ENRTLMixedAqueous.H).
    if (derivative_ == ENRTLDerivative::refinedBollas2008 && !K.servesRefined(n))
    {
        const std::string msg = name_ + ": refined eNRTL asked at a composition that is not"
            " electroneutral (relative charge imbalance above 1e-3, a solver's cold start);"
            " the Chen-Evans 1986 derivative of the same G served that call as a seed."
            " The converged state is neutral and is served refined.";
        if (AdvisoryLog::instance().add("model", "info", "eNRTL refined", msg))
            std::cout << "  [advisory] " << msg << "\n";
    }
    lastSpecies_ = species;
    lastLnGamma_ = lnG;

    double N = 0.0, sumM = 0.0;
    for (double v : n) N += v;
    for (double v : st.molality) sumM += v;
    const double rw = st.waterRatio;
    const double xw = n[0] / N;
    const double lnaw = lnG[0] + std::log(xw);
    auto g = std::make_shared<std::map<std::string, double>>();
    for (std::size_t i = 1; i < species.size(); ++i)
    {
        const Kind k = kindOf(species[i], charge[i]);
        double v = std::exp(lnG[i]) * xw / rw;
        if (k == Kind::amine)        v *= Mw / 1000.0;
        else if (species[i] == "H")  v /= std::exp(lnaw);
        (*g)[species[i]] = v;
    }
    r.gammaNamed = [g, who](const std::string& name, double) -> double
    {
        auto it = g->find(name);
        if (it == g->end())
            throw std::logic_error(who + ": no gamma for '" + name + "' in this pass's state.");
        return it->second;
    };
    const double phi = sumM > 0.0 ? -lnaw / (Mw * 1.0e-3 * sumM) : 1.0;
    r.osmotic = [phi]() { return phi; };
    return r;
}

double ENRTLActivity::nGstarRT(double T, const std::vector<std::string>& species,
                               const std::vector<int>& charge,
                               const std::vector<double>& n) const
{
    return kernelFor(species, charge).nGstarRT(T, n, solventState(T, species));
}

double ENRTLActivity::excessEnthalpy(double T, const std::vector<std::string>& species,
                                     const std::vector<int>& charge,
                                     const std::vector<double>& n) const
{
    return -constant::R * T * T
         * kernelFor(species, charge).dnGstarRTdT(T, n, solventState(T, species));
}

double ENRTLActivity::excessEnthalpy(const IonState& st, double T) const
{
    std::vector<std::string> species{ "H2O" };
    std::vector<int> charge{ 0 };
    std::vector<double> n{ st.waterRatio * 1000.0 / Mw };
    for (std::size_t k = 0; k < st.name.size(); ++k)
    {
        species.push_back(st.name[k]);
        charge.push_back(static_cast<int>(std::lround(st.charge[k])));
        n.push_back(st.molality[k]);
    }
    return excessEnthalpy(T, species, charge, n);
}

std::string ENRTLActivity::domainNote(const IonState& st) const
{
    double amine = 0.0, carbon = 0.0;
    for (std::size_t k = 0; k < st.name.size(); ++k)
    {
        const std::string& s = st.name[k];
        const double m = st.molality[k];
        if (std::find(loadingPer_.begin(), loadingPer_.end(), s) != loadingPer_.end()) amine += m;
        if (std::find(loadingOf_.begin(),  loadingOf_.end(),  s) != loadingOf_.end())  carbon += m;
    }
    std::ostringstream os;
    if (ThiReg_ > 0.0 && (st.T < TloReg_ || st.T > ThiReg_))
        os << name_ << ": T = " << std::fixed << std::setprecision(1) << st.T - 273.15
           << " C is beyond the set's regressed window " << TloReg_ - 273.15 << "-"
           << ThiReg_ - 273.15 << " C (the set's regressed window).  ";
    if (amine > 0.0 && loadHi_ > 0.0)
    {
        const double L = carbon / amine;
        if (L < loadLo_ || L > loadHi_)
            os << name_ << ": loading " << std::setprecision(3) << L
               << " mol CO2/mol amine is beyond the regressed " << loadLo_ << "-" << loadHi_ << ".";
    }
    return os.str();
}

void ENRTLActivity::announceParameters(const IonState& /*st*/, std::ostream& os) const
{
    os << "  eNRTL set " << set_ << ": rho " << rho_ << ", Born radius " << bornRadius_
       << " m, " << molPairs_.size() << " molecule-pair directions, " << ionPairs_.size()
       << " molecule-ion-pair records (Table IV); defaults water-ion "
       << defWaterIon_[0].a << "/" << defWaterIon_[1].a << ", amine and acid-gas-ion "
       << defAmineIon_[0].a << "/" << defAmineIon_[1].a << " (p. 1065)\n";
}

} // namespace electrolyte
} // namespace Choupo
