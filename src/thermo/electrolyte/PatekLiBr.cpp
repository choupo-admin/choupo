/*---------------------------------------------------------------------------*\
  PatekLiBr -- see PatekLiBr.H.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "thermo/electrolyte/PatekLiBr.H"
#include "core/Constants.H"
#include "core/Dimensions.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

namespace {

//  A unit definition (ITS-90: 0 degC = 273.15 K), not a property: the
//  crystallisation points are printed in degC, as Boryta printed them.
constexpr scalar kelvinAtZeroCelsius = 273.15;
//  A unit definition, not a property: the standard molality of the ideal state
//  ai (NBS p. 2-21: unit mean ionic molality), the m° of ln(m gamma+- / m°).
constexpr scalar standardMolality = 1.0;   // mol/kg

std::string num(scalar v, int prec = 6)
{
    std::ostringstream os;
    os << std::setprecision(prec) << v;
    return os.str();
}

//  A list of the same length as `n` (the block's coefficient count), or
//  `n` zeros when the block omits an OPTIONAL exponent list.
std::vector<scalar> listOf(const DictPtr& d, const std::string& key,
                           std::size_t n, bool optional, const std::string& where)
{
    if (!d->found(key))
    {
        if (optional) return std::vector<scalar>(n, 0.0);
        throw std::runtime_error(where + ": `" + key + "` is missing.");
    }
    auto v = d->lookupList(key);
    if (v.size() != n)
        throw std::runtime_error(where + ": `" + key + "` carries "
            + std::to_string(v.size()) + " entries but the coefficient list"
            " carries " + std::to_string(n) + " -- one exponent per term;"
            " re-read the paper's table.");
    return v;
}

PatekLiBr::Terms readTerms(const DictPtr& rec, const std::string& block,
                           bool hasN, const std::string& where)
{
    const std::string w = where + " " + block;
    if (!rec->found(block))
        throw std::runtime_error(w + ": block missing.");
    auto d = rec->subDict(block);
    PatekLiBr::Terms t;
    t.a = d->lookupList("a");
    if (t.a.empty())
        throw std::runtime_error(w + ": `a` is empty.");
    t.m = listOf(d, "m", t.a.size(), false, w);
    t.n = listOf(d, "n", t.a.size(), !hasN, w);
    t.t = listOf(d, "t", t.a.size(), false, w);
    return t;
}

PatekLiBr::Series readSeries(const DictPtr& wat, const std::string& block,
                             const std::string& where)
{
    const std::string w = where + " pureSolvent." + block;
    if (!wat->found(block))
        throw std::runtime_error(w + ": block missing.");
    auto d = wat->subDict(block);
    PatekLiBr::Series s;
    s.alpha = d->lookupList("alpha");
    if (s.alpha.empty())
        throw std::runtime_error(w + ": `alpha` is empty.");
    s.beta  = listOf(d, "beta", s.alpha.size(), false, w);
    s.gamma = listOf(d, "gamma", s.alpha.size(), true, w);
    return s;
}

} // namespace

scalar PatekLiBr::Terms::sum(scalar x, scalar xShift, scalar y) const
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < a.size(); ++i)
        s += a[i] * std::pow(x, m[i]) * std::pow(xShift - x, n[i]) * std::pow(y, t[i]);
    return s;
}

scalar PatekLiBr::Terms::sumOverX(scalar x, scalar xShift, scalar y) const
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < a.size(); ++i)
        s += a[i] * std::pow(x, m[i] - 1.0) * std::pow(xShift - x, n[i]) * std::pow(y, t[i]);
    return s;
}

scalar PatekLiBr::Series::sum(scalar u, scalar r) const
{
    scalar s = 0.0;
    for (std::size_t i = 0; i < alpha.size(); ++i)
        s += alpha[i] * std::pow(u, beta[i]) * std::pow(r, gamma[i]);
    return s;
}

PatekLiBr PatekLiBr::fromRecord(const DictPtr& rec, const DictPtr& waterRec,
                                const std::string& where, const DictPtr& saltRec)
{
    PatekLiBr o;
    o.citation_ = rec->lookupWordOrDefault("citation", "");
    if (o.citation_.empty())
        throw std::runtime_error(where + ": `citation` is missing -- a"
            " formulation record names its paper.");
    o.salt_ = rec->lookupWordOrDefault("salt", "salt");

    auto mm = rec->subDict("molarMass");
    o.Msalt_ = mm->lookupScalar("salt");
    o.Mw_    = mm->lookupScalar("solvent");
    o.Tc_ = rec->lookupScalar("Tc");
    o.pc_ = rec->lookupScalar("pc");
    o.Tt_ = rec->lookupScalar("Tt");
    o.T0_ = rec->lookupScalar("T0");
    o.xShift_ = rec->lookupScalar("xShift");
    if (!(o.Msalt_ > 0.0 && o.Mw_ > 0.0 && o.Tc_ > 0.0 && o.pc_ > 0.0
          && o.Tt_ > 0.0 && o.T0_ >= 0.0))
        throw std::runtime_error(where + ": molar masses, Tc, pc, Tt must be"
            " positive and T0 non-negative.");

    o.pT_   = readTerms(rec, "pressure",     true,  where);
    o.rhoT_ = readTerms(rec, "density",      false, where);
    o.cpT_  = readTerms(rec, "heatCapacity", true,  where);
    o.hT_   = readTerms(rec, "enthalpy",     true,  where);
    o.sT_   = readTerms(rec, "entropy",      true,  where);
    o.rhoc_ = rec->subDict("density")->lookupScalar("rhoc");
    o.cpt_  = rec->subDict("heatCapacity")->lookupScalar("cpt");
    o.hc_   = rec->subDict("enthalpy")->lookupScalar("hc");
    o.sc_   = rec->subDict("entropy")->lookupScalar("sc");
    //  Phi_H, Phi_S divide the salt terms by x: every term must carry x^m, m >= 1.
    for (const auto* blk : { &o.hT_, &o.sT_ })
        for (std::size_t i = 0; i < blk->m.size(); ++i)
            if (blk->m[i] < 1.0)
                throw std::runtime_error(where + " " + (blk == &o.hT_ ? "enthalpy" : "entropy")
                    + ": term " + std::to_string(i + 1) + " has m = " + num(blk->m[i])
                    + " < 1 -- the salt's apparent molar quantity (sum / x) would"
                    " diverge at x = 0; the (1-x)-weighted water term carries the"
                    " pure solvent.");

    auto wat = rec->subDict("pureSolvent");
    o.rhoW_ = readSeries(wat, "liquidDensity", where);
    o.cpW_  = readSeries(wat, "heatCapacity",  where);
    o.hW_   = readSeries(wat, "enthalpy",      where);
    o.sW_   = readSeries(wat, "entropy",       where);

    //  Eq. (28): the water record's `vaporPressure`, read, not copied.
    if (!waterRec || !waterRec->found("vaporPressure"))
        throw std::runtime_error(where + ": the water record carries no"
            " `vaporPressure` -- Eq. (28) is read from it.");
    auto vp = waterRec->subDict("vaporPressure");
    if (vp->lookupWordOrDefault("model", "") != "Wagner")
        throw std::runtime_error(where + ": the water record's vaporPressure"
            " is model '" + vp->lookupWordOrDefault("model", "")
            + "', but Eq. (28) is the Wagner form ln(p/pc) = (Tc/T) sum a u^e.");
    auto red = vp->subDict("reducing");
    o.psTc_ = red->lookupScalar("T", Dims::temperature);
    o.psPc_ = red->lookupScalar("P", Dims::pressure);
    o.psE_  = vp->lookupList("exponents");
    o.psA_  = vp->lookupList("coefficients");
    if (o.psE_.size() != o.psA_.size() || o.psA_.empty())
        throw std::runtime_error(where + ": the water record's vaporPressure"
            " has " + std::to_string(o.psE_.size()) + " exponents and "
            + std::to_string(o.psA_.size()) + " coefficients.");
    //  The formulation's Tc and pc ARE Eq. (28)'s reducing constants
    //  (Table 11 footer): two records, one number.
    if (std::abs(o.psTc_ - o.Tc_) > 1.0e-9 * o.Tc_
        || std::abs(o.psPc_ - o.pc_) > 1.0e-9 * o.pc_)
        throw std::runtime_error(where + ": the record's Tc = " + num(o.Tc_, 9)
            + " K, pc = " + num(o.pc_, 9) + " Pa differ from the water record's"
            " vaporPressure reducing constants (" + num(o.psTc_, 9) + " K, "
            + num(o.psPc_, 9) + " Pa) -- the formulation is written on IAPWS's.");

    auto v = rec->subDict("validity");
    o.Tmin_ = v->lookupScalar("Tmin");
    o.Tmax_ = v->lookupScalar("Tmax");
    o.wMax_ = v->lookupScalar("wMax");
    if (!(o.Tmin_ < o.Tmax_ && o.wMax_ > 0.0 && o.wMax_ < 1.0))
        throw std::runtime_error(where + ": validity needs Tmin < Tmax and"
            " 0 < wMax < 1.");

    //  The crystallisation line: the measured points, sorted by w.
    auto sol = rec->subDict("solubility");
    o.solCitation_ = sol->lookupWordOrDefault("citation", "");
    const auto t = sol->lookupList("t");
    const auto sdT = listOf(sol, "sdT", t.size(), false, where + " solubility");
    const auto w = listOf(sol, "w", t.size(), false, where + " solubility");
    const auto sdW = listOf(sol, "sdW", t.size(), false, where + " solubility");
    if (t.size() < 2)
        throw std::runtime_error(where + " solubility: at least two points.");
    for (std::size_t i = 0; i < t.size(); ++i)
        o.cryst_.push_back({ t[i] + kelvinAtZeroCelsius, sdT[i], w[i] / 100.0, sdW[i] / 100.0 });
    std::stable_sort(o.cryst_.begin(), o.cryst_.end(),
        [](const CrystalPoint& a, const CrystalPoint& b) { return a.w < b.w; });
    for (std::size_t i = 1; i < o.cryst_.size(); ++i)
        if (!(o.cryst_[i].w > o.cryst_[i - 1].w))
            throw std::runtime_error(where + " solubility: two points at w = "
                + num(100.0 * o.cryst_[i].w) + " wt % -- the line is read as"
                " T_cryst(w) and needs distinct w.");

    //  THE PAPER'S CHECK VALUES (Table 9), held at load: each within one unit
    //  of its last printed digit.  A misread coefficient fails here.
    const char* names[5] = { "p", "rho", "cp", "h", "s" };
    for (const auto& r : rec->lookupDictList("checks"))
    {
        const scalar x = r->lookupScalar("x"), T = r->lookupScalar("T");
        const auto digits = r->lookupList("digits");
        if (digits.size() != 5)
            throw std::runtime_error(where + " checks: `digits` needs five"
                " entries (p rho cp h s).");
        const scalar got[5] = { o.p(T, x), o.rho(T, x), o.cp(T, x), o.h(T, x), o.s(T, x) };
        for (int k = 0; k < 5; ++k)
        {
            if (!r->found(names[k])) continue;
            CheckRow c;
            c.x = x; c.T = T; c.property = names[k];
            c.want = r->lookupScalar(names[k]);
            c.got  = got[k];
            c.unit = std::pow(10.0, std::floor(std::log10(std::abs(c.want))) - digits[k] + 1.0);
            if (!(std::abs(c.got - c.want) <= c.unit * (1.0 + 1.0e-9)))
                throw std::runtime_error(where + ": check value " + names[k]
                    + "(x = " + num(x) + ", T = " + num(T) + " K) = "
                    + num(c.got, 10) + ", the paper prints " + num(c.want, 10)
                    + " -- off by more than one unit of its last digit ("
                    + num(c.unit) + "); a coefficient was mistranscribed.");
            o.checks_.push_back(c);
        }
    }
    if (o.checks_.empty())
        throw std::runtime_error(where + ": `checks` is empty -- the record"
            " carries the paper's own computed values, and they are held.");

    if (saltRec) o.loadSaltDatum_(rec, saltRec, where);
    else
        o.datum_.hOwed = o.datum_.sOwed = "no component record of the salt was"
            " given to PatekLiBr::fromRecord (components/" + o.salt_ + ".dat)";
    return o;
}

//  ---- the salt datum ---------------------------------------------------------
//  On the engine datum a solution is n_w h_w(T) + n_s [Phi_H(T, m) + B_h], h_w the
//  engine's water.  At the anchor (298.15 K, 0.1 MPa) the NBS tables print the
//  apparent enthalpy of formation of LiBr in n H2O, DfH(n), defined (p. 2-22) on
//  n mol H2O(l) at its own DfH: so n_s DfH(n) = H - n_w DfH(H2O, l), i.e.
//  Phi_H,engine(298.15, m(n)) = DfH(n) and B_h = DfH(n) - Phi_H(298.15, m(n)).
void PatekLiBr::loadSaltDatum_(const DictPtr& rec, const DictPtr& saltRec,
                               const std::string& where)
{
    const std::string w = where + " saltDatum";
    const std::string cname = saltRec->lookupWordOrDefault("name", "");
    if (cname != salt_)
        throw std::runtime_error(w + ": the component record given is '" + cname
            + "', but the formulation is for salt '" + salt_ + "' -- the salt"
            " constants belong to one salt.");
    if (!saltRec->found("dissociatesTo"))
        throw std::runtime_error(w + ": components/" + cname + ".dat carries no"
            " `dissociatesTo` -- an apparent molar quantity is per mole of the"
            " dissolved salt, and the record must say it is one.");

    if (!rec->found("saltDatum"))
    {
        datum_.hOwed = datum_.sOwed = "the record carries no `saltDatum` block";
        return;
    }
    auto sd = rec->subDict("saltDatum");

    //  The NBS anchor block and one printed, unflagged row of its dilution table.
    auto nbsBlock = [&](const std::string& ww) -> DictPtr
    {
        if (!rec->found("anchors") || !rec->subDict("anchors")->found("nbs"))
            throw std::runtime_error(ww + ": the record carries no"
                " `anchors.nbs` block -- the anchor it names.");
        auto nbs = rec->subDict("anchors")->subDict("nbs");
        if (!nbs->found("T"))
            throw std::runtime_error(ww + ": anchors.nbs carries no `T`"
                " (the tables' temperature) -- the anchor is a state.");
        if (!nbs->found("dilution"))
            throw std::runtime_error(ww + ": anchors.nbs carries no"
                " `dilution` block.");
        return nbs;
    };
    auto nbsRow = [&](const DictPtr& nbs, scalar n, const std::string& ww) -> DictPtr
    {
        const auto rows = nbs->subDict("dilution")->lookupDictList("rows");
        DictPtr row;
        for (const auto& r : rows)
            if (std::abs(r->lookupScalar("n") - n) <= 1.0e-12 * n) { row = r; break; }
        if (!row)
            throw std::runtime_error(ww + ": no row n = " + num(n)
                + " in anchors.nbs.dilution -- the anchor must be a printed row.");
        if (row->found("flag"))
            throw std::runtime_error(ww + ": the row n = " + num(n)
                + " is flagged '" + row->lookupWordOrDefault("flag", "")
                + "' -- a flagged row is never an anchor.");
        return row;
    };
    auto anchorN = [&](const DictPtr& e, const std::string& ww) -> scalar
    {
        if (!e->found("n"))
            throw std::runtime_error(ww + ": `n` (mol water per mol salt,"
                " the anchor row) is missing.");
        return e->lookupScalar("n");
    };

    if (!sd->found("enthalpy"))
        datum_.hOwed = "`saltDatum` carries no `enthalpy` anchor";
    else
    {
        const std::string we = w + ".enthalpy";
        auto e = sd->subDict("enthalpy");
        const std::string anchor = e->lookupWordOrDefault("anchor", "");
        if (anchor != "nbs.dilution")
            throw std::runtime_error(we + ": anchor '" + anchor + "' -- the"
                " one implemented form is `nbs.dilution` (a row of anchors.nbs.dilution:"
                " the apparent DfH of the salt in n H2O).");
        const scalar n = anchorN(e, we);
        auto nbs = nbsBlock(we);
        auto row = nbsRow(nbs, n, we);
        datum_.T = nbs->lookupScalar("T", Dims::temperature);
        datum_.nAnchor = n;
        datum_.mAnchor = 1.0 / (n * Mw_);
        datum_.DfHAnchor = row->lookupScalar("DfH", Dims::molarEnergy);
        datum_.Bh = datum_.DfHAnchor - PhiH(datum_.T, datum_.mAnchor);
        datum_.hEstablished = true;
        datum_.hSource = "anchors.nbs.dilution row n = " + num(n) + " ("
            + nbs->subDict("dilution")->lookupWordOrDefault("page", "") + "), "
            + num(datum_.T) + " K";
    }

    if (!sd->found("entropy"))
    {
        datum_.sOwed = "`saltDatum` carries no `entropy` anchor: the record's anchors"
            " hold no entropy of the salt at a finite molality (the NBS dilution rows"
            " print S as dashes), and the ideal-state S alone does not fix it";
        return;
    }

    //  B_s.  On the third-law scale (G = H - TS, the ideal state ai at unit
    //  molality, the solvent's chemical potential mu_w = mu_w* - nu R T M_w m phi):
    //      Phi_G,engine = DfG-scale G(ai) + nu R T [ln(m gamma+- / m°) - phi]
    //      Phi_H,engine = DfH(ai) + PhiL
    //      Phi_S,engine = (Phi_H - Phi_G)/T = S(ai) + PhiL/T - nu R ln(m gamma+-/m°) + nu R phi
    //  for a 1:1 salt (m+- = m).  S(ai), DfH(ai), DfH(n) from anchors.nbs;
    //  gamma+-, phi from the activity table the anchor names, interpolated in m.
    const std::string ws = w + ".entropy";
    auto e = sd->subDict("entropy");
    const std::string anchor = e->lookupWordOrDefault("anchor", "");
    if (anchor != "hamer.table10")
        throw std::runtime_error(ws + ": anchor '" + anchor + "' -- the one"
            " implemented form is `hamer.table10` (the osmotic and mean activity"
            " coefficients of anchors.hamer.table10, with S(ai), DfH(ai) of"
            " anchors.nbs.ideal and DfH(n) of anchors.nbs.dilution).");
    const scalar n = anchorN(e, ws);
    auto nbs = nbsBlock(ws);
    auto row = nbsRow(nbs, n, ws);
    if (!nbs->found("ideal"))
        throw std::runtime_error(ws + ": anchors.nbs carries no `ideal` block"
            " (the salt's ideal state ai: DfH and S).");
    auto ideal = nbs->subDict("ideal");
    const scalar T = nbs->lookupScalar("T", Dims::temperature);

    //  nu from the component record; the form (m+- = m) is the 1:1 salt's.
    auto dis = saltRec->subDict("dissociatesTo");
    scalar nu = 0.0;
    for (const auto& k : dis->keys())
    {
        const scalar c = dis->lookupScalar(k);
        if (c != 1.0)
            throw std::runtime_error(ws + ": components/" + cname + ".dat"
                " dissociatesTo gives " + num(c) + " " + k + " per formula unit --"
                " the implemented form (m+- = m) is written for a 1:1 salt.");
        nu += c;
    }
    if (nu != 2.0)
        throw std::runtime_error(ws + ": components/" + cname + ".dat"
            " dissociatesTo lists " + num(nu) + " ions -- the implemented form"
            " is written for a 1:1 salt.");

    auto anc = rec->subDict("anchors");
    if (!anc->found("hamer") || !anc->subDict("hamer")->found("table10"))
        throw std::runtime_error(ws + ": the record carries no `anchors.hamer.table10`"
            " block -- the activity table the anchor names.");
    auto ham = anc->subDict("hamer");
    if (!ham->found("T"))
        throw std::runtime_error(ws + ": anchors.hamer carries no `T` (the"
            " table's temperature) -- the anchor is a state.");
    const scalar Th = ham->lookupScalar("T", Dims::temperature);
    if (std::abs(Th - T) > 1.0e-9 * T)
        throw std::runtime_error(ws + ": anchors.hamer is at " + num(Th, 8)
            + " K, anchors.nbs at " + num(T, 8) + " K -- the two must describe"
            " one state.");
    auto tab = ham->subDict("table10");
    struct ActRow { scalar m, phi, gamma; };
    std::vector<ActRow> act;
    for (const auto& r : tab->lookupDictList("rows"))
    {
        ActRow a{ r->lookupScalarIn("m", Dims::molality, "mol/kg"),
                  r->lookupScalar("phi"), r->lookupScalar("gamma") };
        if (!(a.gamma > 0.0))
            throw std::runtime_error(ws + ": anchors.hamer.table10 row m = "
                + num(a.m) + " has gamma = " + num(a.gamma) + " -- not positive.");
        if (!act.empty() && !(a.m > act.back().m))
            throw std::runtime_error(ws + ": anchors.hamer.table10 rows are not in"
                " increasing m (" + num(act.back().m) + " then " + num(a.m) + ").");
        act.push_back(a);
    }
    const scalar mA = 1.0 / (n * Mw_);
    std::size_t i = 0;
    while (i + 1 < act.size() && !(mA >= act[i].m && mA <= act[i + 1].m)) ++i;
    if (act.size() < 2 || i + 1 >= act.size())
        throw std::runtime_error(ws + ": the anchor molality m = " + num(mA, 8)
            + " mol/kg (n = " + num(n) + ") is not bracketed by two printed rows of"
            " anchors.hamer.table10 (" + (act.empty() ? std::string("no rows")
            : num(act.front().m) + " .. " + num(act.back().m) + " mol/kg")
            + ") -- the record must carry the printed rows around the anchor.");
    const scalar t = (mA - act[i].m) / (act[i + 1].m - act[i].m);
    const scalar lnG = (1.0 - t) * std::log(act[i].gamma) + t * std::log(act[i + 1].gamma);
    const scalar phi = (1.0 - t) * act[i].phi + t * act[i + 1].phi;

    const scalar Sai = ideal->lookupScalar("S", Dims::molarEntropy);
    const scalar DfHai = ideal->lookupScalar("DfH", Dims::molarEnergy);
    const scalar PhiL = row->lookupScalar("DfH", Dims::molarEnergy) - DfHai;
    const scalar R = constant::R;
    const scalar PhiSeng = Sai + PhiL / T - nu * R * (std::log(mA / standardMolality) + lnG)
                         + nu * R * phi;
    datum_.SIdeal = Sai;
    datum_.PhiLAnchor = PhiL;
    datum_.lnGammaAnchor = lnG;
    datum_.phiAnchor = phi;
    datum_.mLo = act[i].m;
    datum_.mHi = act[i + 1].m;
    datum_.nu = nu;
    datum_.PhiSEngineAnchor = PhiSeng;
    datum_.Bs = PhiSeng - PhiS(T, mA);
    datum_.sEstablished = true;
    datum_.sOwed.clear();
    datum_.sSource = "anchors.hamer.table10 rows m = " + num(act[i].m) + ", "
        + num(act[i + 1].m) + " mol/kg (" + tab->lookupWordOrDefault("page", "")
        + "), anchors.nbs.ideal S, DfH and dilution row n = " + num(n) + ", "
        + num(T) + " K";
}

scalar PatekLiBr::Bh() const
{
    if (!datum_.hEstablished)
        throw std::runtime_error("PatekLiBr: the salt's enthalpy constant B_h is"
            " not established -- " + datum_.hOwed + ".  Without it the solution's"
            " enthalpy cannot be put on the engine datum (elements, 298.15 K).");
    return datum_.Bh;
}

scalar PatekLiBr::Bs() const
{
    if (!datum_.sEstablished)
        throw std::runtime_error("PatekLiBr: the salt's entropy constant B_s is"
            " not established -- " + datum_.sOwed + ".  Without it the solution's"
            " entropy cannot be put on the engine's third-law scale.");
    return datum_.Bs;
}

//  ---- the equations ---------------------------------------------------------

scalar PatekLiBr::ps(scalar T) const
{
    //  Eq. (28), evaluated in closed form at any T < Tc: below the triple
    //  point it is the paper's extrapolation (metastable liquid, p. 569).
    const scalar u = 1.0 - T / psTc_;
    scalar s = 0.0;
    for (std::size_t i = 0; i < psA_.size(); ++i) s += psA_[i] * std::pow(u, psE_[i]);
    return psPc_ * std::exp(psTc_ / T * s);
}

scalar PatekLiBr::theta(scalar T, scalar x) const
{
    return T - pT_.sum(x, xShift_, T / Tc_);
}

scalar PatekLiBr::rhoWater(scalar T) const { return rhoc_ * (1.0 + rhoW_.sum(1.0 - T / Tc_, 1.0)); }
scalar PatekLiBr::cpWater (scalar T) const { return cpt_ * cpW_.sum(1.0 - T / Tc_, T / Tt_); }
scalar PatekLiBr::hWater  (scalar T) const { return hc_ * (1.0 + hW_.sum(1.0 - T / Tc_, 1.0)); }
scalar PatekLiBr::sWater  (scalar T) const { return sc_ * (1.0 + sW_.sum(1.0 - T / Tc_, 1.0)); }

scalar PatekLiBr::rho(scalar T, scalar x) const
{
    return (1.0 - x) * rhoWater(T) + rhoc_ * rhoT_.sum(x, xShift_, T / Tc_);
}

scalar PatekLiBr::cp(scalar T, scalar x) const
{
    return (1.0 - x) * cpWater(T) + cpt_ * cpT_.sum(x, xShift_, Tc_ / (T - T0_));
}

scalar PatekLiBr::h(scalar T, scalar x) const
{
    return (1.0 - x) * hWater(T) + hc_ * hT_.sum(x, xShift_, Tc_ / (T - T0_));
}

scalar PatekLiBr::s(scalar T, scalar x) const
{
    return (1.0 - x) * sWater(T) + sc_ * sT_.sum(x, xShift_, Tc_ / (T - T0_));
}

//  ---- the salt's apparent molar quantities ---------------------------------

scalar PatekLiBr::xOfMolality(scalar molality) const
{
    return molality * Mw_ / (1.0 + molality * Mw_);
}

scalar PatekLiBr::molalityOfX(scalar x) const
{
    return x / ((1.0 - x) * Mw_);
}

scalar PatekLiBr::PhiH(scalar T, scalar molality) const
{
    return hc_ * hT_.sumOverX(xOfMolality(molality), xShift_, Tc_ / (T - T0_));
}

scalar PatekLiBr::PhiS(scalar T, scalar molality) const
{
    return sc_ * sT_.sumOverX(xOfMolality(molality), xShift_, Tc_ / (T - T0_));
}

//  ---- composition, Eqs. (6)-(8) -------------------------------------------

scalar PatekLiBr::xOfW(scalar w) const
{
    return (w / Msalt_) / (w / Msalt_ + (1.0 - w) / Mw_);
}

scalar PatekLiBr::wOfX(scalar x) const
{
    return x * Msalt_ / molarMass(x);
}

//  ---- the crystallisation line ---------------------------------------------

scalar PatekLiBr::Tcryst_(scalar w) const
{
    for (std::size_t i = 1; i < cryst_.size(); ++i)
        if (w <= cryst_[i].w)
        {
            const auto& a = cryst_[i - 1];
            const auto& b = cryst_[i];
            return a.T + (b.T - a.T) * (w - a.w) / (b.w - a.w);
        }
    return cryst_.back().T;
}

PatekLiBr::Margin PatekLiBr::crystallisationMargin(scalar T, scalar w) const
{
    const auto& first = cryst_.front();
    const auto& last  = cryst_.back();
    if (w > last.w)
        throw std::runtime_error("PatekLiBr: w = " + num(100.0 * w) + " wt % "
            + salt_ + " is beyond the last measured crystallisation point ("
            + num(100.0 * last.w) + " wt %, " + num(last.T - kelvinAtZeroCelsius)
            + " degC; " + solCitation_ + ") -- with no measured crystallisation"
            " temperature at this composition the margin to crystallisation"
            " cannot be stated, so the state is refused (the formulation's own"
            " window reaches w = " + num(100.0 * wMax_) + " wt %).");
    Margin m;
    if (w < first.w)
    {
        //  Below the first point the line is colder than it: the margin is at
        //  least T - T(first point).
        m.Tcryst = first.T;
        m.atLeast = true;
    }
    else
        m.Tcryst = Tcryst_(w);
    m.K = T - m.Tcryst;
    return m;
}

PatekLiBr::MassState PatekLiBr::atMass(scalar T, scalar w) const
{
    if (!(T >= Tmin_ && T <= Tmax_))
        throw std::runtime_error("PatekLiBr: T = " + num(T) + " K is outside"
            " the formulation's window " + num(Tmin_) + " .. " + num(Tmax_)
            + " K (" + citation_ + ").");
    if (!(w >= 0.0 && w <= wMax_))
        throw std::runtime_error("PatekLiBr: w = " + num(100.0 * w) + " wt % "
            + salt_ + " is outside the formulation's window 0 .. "
            + num(100.0 * wMax_) + " wt %.");
    const Margin m = crystallisationMargin(T, w);
    if (m.K < 0.0)
        throw std::runtime_error("PatekLiBr: (T = " + num(T) + " K, w = "
            + num(100.0 * w) + " wt % " + salt_ + ") is " + num(-m.K, 4)
            + " K BELOW the crystallisation line (T_cryst = " + num(m.Tcryst, 6)
            + " K at this w, interpolated between the measured points of "
            + solCitation_ + ") -- the solution crystallises there; heat it by"
            " at least " + num(-m.K, 4) + " K or dilute it.");
    MassState st;
    st.x = xOfW(w);
    const scalar M = molarMass(st.x);
    st.p   = p(T, st.x);
    st.rho = rho(T, st.x) * M;
    st.cp  = cp(T, st.x) / M;
    st.h   = h(T, st.x) / M;
    st.s   = s(T, st.x) / M;
    st.margin = m;
    return st;
}

} // namespace electrolyte
} // namespace Choupo
