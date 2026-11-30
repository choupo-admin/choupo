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

#include "ElectrolyteMixingFit.H"

#include "CasePackage.H"
#include "FitAlgebra.H"
#include "FitGrade.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"
#include "thermo/electrolyte/PitzerHMW.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <algorithm>
#include <map>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo
{

namespace
{

const std::string op = "electrolyteMixingFit";

//  One salt of the ternary: its column / label name, its solid, and the
//  stoichiometry of that solid read from the solver's mineral entry.
struct SaltSpec
{
    std::string name, solid, likeIon;
    const electrolyte::MineralEntry* mineral = nullptr;
    scalar nuLike = 0.0, nuCommon = 0.0;
};

//  The transcriptions' plain table: a header line of names, rows of tokens.
struct PlainTable
{
    std::vector<std::string> names;
    std::vector<std::vector<std::string>> rows;
    int column(const std::string& n) const
    {
        for (std::size_t j = 0; j < names.size(); ++j)
            if (names[j] == n) return static_cast<int>(j);
        return -1;
    }
};

PlainTable readPlainTable(const std::string& path)
{
    std::ifstream f(path);
    if (!f)
        throw std::runtime_error(op + ": cannot read dataset '" + path + "'");
    std::stringstream buf; buf << f.rdbuf();
    std::string text = buf.str();
    //  Strip /* ... */ blocks and // comments.
    for (std::size_t a; (a = text.find("/*")) != std::string::npos; )
    {
        const std::size_t b = text.find("*/", a + 2);
        if (b == std::string::npos)
            throw std::runtime_error(op + ": dataset '" + path
                + "' opens a /* comment it never closes.");
        text.erase(a, b + 2 - a);
    }
    PlainTable t;
    std::istringstream lines(text);
    std::string line;
    while (std::getline(lines, line))
    {
        const std::size_t c = line.find("//");
        if (c != std::string::npos) line.erase(c);
        std::istringstream ls(line);
        std::vector<std::string> tok;
        for (std::string w; ls >> w; ) tok.push_back(w);
        if (tok.empty()) continue;
        if (t.names.empty()) { t.names = tok; continue; }
        if (tok.size() != t.names.size())
            throw std::runtime_error(op + ": dataset '" + path + "': a row has "
                + std::to_string(tok.size()) + " entries and the header names "
                + std::to_string(t.names.size()) + " columns: '" + line + "'");
        t.rows.push_back(tok);
    }
    if (t.names.empty() || t.rows.empty())
        throw std::runtime_error(op + ": dataset '" + path + "' holds no"
            " header line followed by rows.");
    return t;
}

scalar numberOf(const std::string& s, const std::string& where)
{
    std::size_t used = 0;
    scalar v = 0.0;
    try { v = std::stod(s, &used); } catch (...) { used = 0; }
    if (used != s.size() || !std::isfinite(v))
        throw std::runtime_error(op + ": '" + s + "' is not a number (" + where + ")");
    return v;
}

//  One residual: a measured saturation point of ONE solid.
struct Row
{
    scalar T = 0.0;
    sVector m;                  // molality of each salt [mol/kg water]
    int sat = 0;                // index of the saturating salt
    std::string held;           // "" = fitted; otherwise the rule that held it
    bool binary = false;        // no co-salt: blind to theta and psi
    std::string from;           // dataset file name
    //  priced by the engine
    scalar rZero = 0.0;         // residual, free terms zero
    scalar r0 = 0.0;            // residual at the point of linearisation
    scalar a = 0.0, b = 0.0;    // dr/dtheta, dr/dpsi
    scalar s = 1.0;             // dr / d ln m_sat
    scalar I = 0.0;
    scalar rFit = 0.0;          // residual at the fitted values (engine)
    scalar mModel = 0.0;        // re-solved saturation molality
    scalar pct = 0.0;           // 100 (mModel - measured) / measured
};

struct Trial
{
    bool setTheta = false, setPsi = false;
    scalar theta = 0.0, psi = 0.0;
};

struct FitOut
{
    bool ok = false;
    sVector x, se;
    scalar corr = 0.0, cond = 1.0, ssr = 0.0;
    std::size_t n = 0;
};

//  Weighted linear least squares over `set`, columns `cols` (0 theta, 1 psi).
FitOut fitRows(const std::vector<const Row*>& set, const std::vector<int>& cols)
{
    FitOut o;
    const std::size_t P = cols.size();
    o.n = set.size();
    if (o.n < P + 1) return o;
    std::vector<sVector> J(o.n, sVector(P, 0.0));
    sVector r(o.n, 0.0);
    for (std::size_t k = 0; k < o.n; ++k)
    {
        for (std::size_t j = 0; j < P; ++j)
            J[k][j] = (cols[j] == 0 ? set[k]->a : set[k]->b) / set[k]->s;
        r[k] = set[k]->r0 / set[k]->s;
    }
    //  The normal matrix, its inverse (P is 1 or 2) and its conditioning.
    scalar N00 = 0.0, N01 = 0.0, N11 = 0.0;
    for (std::size_t k = 0; k < o.n; ++k)
    {
        N00 += J[k][0] * J[k][0];
        if (P == 2) { N01 += J[k][0] * J[k][1]; N11 += J[k][1] * J[k][1]; }
    }
    sVector invDiag(P, 0.0);
    if (P == 1)
    {
        if (!(N00 > 0.0)) return o;
        invDiag[0] = 1.0 / N00;
    }
    else
    {
        if (!(N00 > 0.0) || !(N11 > 0.0)) return o;
        const scalar c = N01 / std::sqrt(N00 * N11);     // cosine of the columns
        if (!(1.0 - std::fabs(c) > 1e-12)) return o;     // collinear
        o.cond = (1.0 + std::fabs(c)) / (1.0 - std::fabs(c));
        const scalar det = N00 * N11 - N01 * N01;
        invDiag[0] = N11 / det;
        invDiag[1] = N00 / det;
        o.corr = -c;                                     // of the two estimates
    }
    o.x = fitAlgebra::solveDamped(J, r, 0.0);
    for (std::size_t k = 0; k < o.n; ++k)
    {
        scalar e = r[k];
        for (std::size_t j = 0; j < P; ++j) e += J[k][j] * o.x[j];
        o.ssr += e * e;
    }
    const scalar sigma2 = o.ssr / scalar(o.n - P);
    for (std::size_t j = 0; j < P; ++j)
        o.se.push_back(std::sqrt(sigma2 * invDiag[j]));
    o.ok = true;
    return o;
}

//  Where a record is read from: the case overlay first, then standards.
std::string recordHome(const std::string& rel)
{
    namespace fs = std::filesystem;
    if (fs::exists(fs::path("constant") / rel)) return "constant/" + rel;
    if (fs::exists(fs::path(Database::currentRoot()) / "standards" / rel))
        return "data/standards/" + rel;
    return "";
}

}   // namespace

int ElectrolyteMixingFit::run(const DictPtr& dict, const ThermoPackage& /*thermo*/,
                              int verbosity)
{
    diag_.clear();

    //  The engine this op fits is PitzerHMW; a case that declares another
    //  aqueous surface is asking for something else.
    const propertyOps::AqueousSurface surface =
        propertyOps::aqueousSurfaceOf(authoredV2());
    if (surface.present && surface.model != "pitzerHMW")
        throw std::runtime_error(op + ": the case's aqueousProperties declare '"
            + surface.model + "' -- theta and psi are terms of PitzerHMW, and"
            " the residual is priced by that engine.  Declare `model PitzerHMW;`.");
    electrolyte::SpeciationSolver solver("pitzerHMW");

    // ---- the ions and the salts ---------------------------------------------
    auto ionsD = dict->subDict("ions");
    const auto like = ionsD->lookupWordList("like");
    const std::string common = ionsD->lookupWord("common");
    if (like.size() != 2 || like[0] == like[1])
        throw std::runtime_error(op + ": `ions { like ( A B ); common X; }`"
            " needs two different like-sign ions.");
    const scalar zA = solver.chargeOf(like[0]), zB = solver.chargeOf(like[1]);
    const scalar zX = solver.chargeOf(common);
    if (!(zA * zB > 0.0) || !(zA * zX < 0.0))
        throw std::runtime_error(op + ": `like` ions must carry charges of the"
            " same sign and `common` the opposite one (species records say "
            + like[0] + " " + std::to_string(int(zA)) + ", " + like[1] + " "
            + std::to_string(int(zB)) + ", " + common + " "
            + std::to_string(int(zX)) + ").");

    std::vector<SaltSpec> salts;
    for (const auto& sd : dict->lookupDictList("salts"))
    {
        SaltSpec s;
        s.name  = sd->lookupWord("name");
        s.solid = sd->lookupWord("solid");
        for (const auto& me : solver.minerals())
            if (me.mineral == s.solid) s.mineral = &me;
        if (!s.mineral)
            throw std::runtime_error(op + ": solid '" + s.solid + "' (salt "
                + s.name + ") is no solid phase of the case or of the"
                " catalogue (components/<salt>.dat, solidPhases).");
        for (const auto& [ion, nu] : s.mineral->masters)
        {
            if (ion == common) s.nuCommon = nu;
            else if (ion == like[0] || ion == like[1])
            {
                if (!s.likeIon.empty())
                    throw std::runtime_error(op + ": solid '" + s.solid
                        + "' holds both like ions -- a double salt is not"
                        " fitted here.");
                s.likeIon = ion; s.nuLike = nu;
            }
            else
                throw std::runtime_error(op + ": solid '" + s.solid
                    + "' dissolves into '" + ion + "', which is neither a"
                    " `like` ion nor the `common` one.");
        }
        if (s.likeIon.empty() || !(s.nuCommon > 0.0))
            throw std::runtime_error(op + ": solid '" + s.solid + "' must"
                " hold one `like` ion and the `common` ion.");
        salts.push_back(s);
    }
    if (salts.size() != 2 || salts[0].likeIon == salts[1].likeIon)
        throw std::runtime_error(op + ": `salts` needs two entries, one per"
            " like ion.");

    // ---- what is free ---------------------------------------------------------
    //  `hold { theta v; psi v; }` INSTEAD OF `free`: no fit.  The terms are held at the
    //  stated values (the catalogue's, for a check) and every row's residual and
    //  solubility error is printed per field.  C570 S5.
    const bool holdMode = dict->found("hold") && !dict->found("free");
    scalar holdTheta = 0.0, holdPsi = 0.0;
    if (holdMode)
    {
        auto hd = dict->subDict("hold");
        holdTheta = hd->lookupScalar("theta");
        holdPsi   = hd->lookupScalar("psi");
    }
    std::vector<int> cols;                     // 0 theta, 1 psi
    if (!holdMode)
    for (const auto& w : dict->lookupWordList("free"))
    {
        if (w != "theta" && w != "psi")
            throw std::runtime_error(op + ": `free ( " + w + " )` -- the terms"
                " this op regresses are `theta` and `psi`.");
        const int c = (w == "theta") ? 0 : 1;
        if (std::find(cols.begin(), cols.end(), c) == cols.end()) cols.push_back(c);
    }
    std::sort(cols.begin(), cols.end());
    if (cols.empty() && !holdMode)
        throw std::runtime_error(op + ": `free ( )` is empty -- nothing to fit.");
    const std::size_t P = cols.size();
    const bool freeTheta = !cols.empty() && cols.front() == 0, freePsi = !cols.empty() && cols.back() == 1;
    static const char* termName[] = { "theta", "psi" };

    const bool planted = dict->found("planted");
    if (planted && dict->found("proposal"))
        throw std::runtime_error(op + ": `planted {}` and `proposal {}` in one"
            " operation -- a record regressed on planted data would be a"
            " fabricated record.  The self-test writes no proposal.");

    // ---- the engine evaluation ------------------------------------------------
    const scalar ln10 = std::log(10.0);
    auto evaluate = [&](scalar T, const sVector& m, int sat, const Trial& t,
                        electrolyte::SpeciationResult* out,
                        electrolyte::SpeciationInput* inOut) -> scalar
    {
        electrolyte::SpeciationInput in;
        in.T = T;
        in.solvePH = true;
        in.stoichiometricTotals = true;        // totals built from neutral salts
        for (std::size_t k = 0; k < salts.size(); ++k)
            if (m[k] > 0.0)
                for (const auto& [ion, nu] : salts[k].mineral->masters)
                    in.totals[SpeciesId(ion)] += nu * m[k];
        //  The trial values live on THIS thread for the length of ONE solve.
        electrolyte::PitzerHMW::ScopedMixingOverride scope;
        if (t.setTheta) scope.setTheta(like[0], like[1], t.theta);
        if (t.setPsi)   scope.setPsi(like[0], like[1], common, t.psi);
        const auto res = solver.solve(in, 0);
        const auto it = res.SI.find(salts[sat].solid);
        if (it == res.SI.end() || !std::isfinite(it->second))
            throw std::runtime_error(op + ": the speciation returned no"
                " saturation index for '" + salts[sat].solid + "' at T = "
                + std::to_string(T) + " K.");
        if (out) *out = res;
        if (inOut) *inOut = in;
        return ln10 * it->second;
    };
    //  The saturation molality of the row's solid: a secant on ln m of its
    //  salt, co-salt and T held.
    auto saturate = [&](scalar T, sVector m, int sat, const Trial& t) -> scalar
    {
        scalar x = std::log(m[sat]);
        scalar f = evaluate(T, m, sat, t, nullptr, nullptr);
        scalar slope;
        {
            sVector mp = m; mp[sat] = std::exp(x + 1e-4);
            slope = (evaluate(T, mp, sat, t, nullptr, nullptr) - f) / 1e-4;
        }
        for (int it = 0; it < 40 && std::fabs(f) > 1e-11; ++it)
        {
            if (!(slope > 0.0) || !std::isfinite(slope)) break;
            const scalar dx = std::max<scalar>(-0.5, std::min<scalar>(0.5, -f / slope));
            if (std::fabs(dx) < 1e-14) break;
            const scalar xn = x + dx;
            m[sat] = std::exp(xn);
            const scalar fn = evaluate(T, m, sat, t, nullptr, nullptr);
            const scalar sn = (fn - f) / (xn - x);
            if (std::isfinite(sn) && sn > 0.0) slope = sn;
            x = xn; f = fn;
        }
        if (!(std::fabs(f) < 1e-7))
            throw std::runtime_error(op + ": the saturation of '"
                + salts[sat].solid + "' at T = " + std::to_string(T)
                + " K did not close (ln IAP - ln K left at "
                + std::to_string(f) + ").");
        return std::exp(x);
    };

    // ---- the evidence ---------------------------------------------------------
    struct HoldRule { std::string label, column; scalar equals = 0.0, Tmin = 0.0, Tmax = 0.0; int kind = 0; };
    std::vector<HoldRule> rules;
    std::vector<std::string> heldDatasets;
    if (dict->found("heldOut"))
        for (const auto& h : dict->lookupDictList("heldOut"))
        {
            HoldRule r;
            if (h->found("dataset")) { heldDatasets.push_back(h->lookupWord("dataset")); continue; }
            std::ostringstream lab;
            if (h->found("column"))
            {
                r.kind = 1; r.column = h->lookupWord("column");
                r.equals = h->lookupScalar("equals");
                lab << r.column << " = " << r.equals;
            }
            else if (h->found("Tmin") && h->found("Tmax"))
            {
                r.kind = 2; r.Tmin = h->lookupScalar("Tmin"); r.Tmax = h->lookupScalar("Tmax");
                lab << "T in [" << r.Tmin << ", " << r.Tmax << "] K";
            }
            else
                throw std::runtime_error(op + ": a `heldOut` entry is `{ column"
                    " <name>; equals <value>; }`, `{ Tmin; Tmax; }` or"
                    " `{ dataset \"<file>\"; }`.");
            r.label = lab.str();
            rules.push_back(r);
        }
    scalar wTmin = -1e300, wTmax = 1e300;
    if (dict->found("window"))
    {
        auto w = dict->subDict("window");
        wTmin = w->lookupScalar("Tmin"); wTmax = w->lookupScalar("Tmax");
    }

    std::vector<Row> rows;
    std::size_t outsideWindow = 0;
    const std::string mainSet = dict->lookupWord("dataset");
    auto loadSet = [&](const std::string& path, bool allHeld)
    {
        const PlainTable t = readPlainTable(path);
        const int cT = t.column("T_K"), cS = t.column("solid");
        std::vector<int> cm;
        for (const auto& s : salts) cm.push_back(t.column("m_" + s.name + "_molkg"));
        if (cT < 0 || cS < 0 || cm[0] < 0 || cm[1] < 0)
            throw std::runtime_error(op + ": dataset '" + path + "' must carry"
                " the columns `T_K`, `solid`, `m_" + salts[0].name
                + "_molkg` and `m_" + salts[1].name + "_molkg`.");
        const std::string file = std::filesystem::path(path).filename().string();
        for (const auto& tok : t.rows)
        {
            Row base;
            base.T = numberOf(tok[cT], path + ", T_K");
            base.from = file;
            for (int c : cm) base.m.push_back(numberOf(tok[c], path + ", molality"));
            if (base.T < wTmin || base.T > wTmax) { ++outsideWindow; continue; }
            if (allHeld) base.held = "dataset " + file;
            else
                for (const auto& r : rules)
                {
                    bool hit = false;
                    if (r.kind == 1)
                    {
                        const int c = t.column(r.column);
                        if (c < 0)
                            throw std::runtime_error(op + ": heldOut names column '"
                                + r.column + "', which dataset '" + path
                                + "' does not carry.");
                        hit = std::fabs(numberOf(tok[c], path + ", " + r.column)
                                        - r.equals) <= 1e-6 * std::max<scalar>(1.0, std::fabs(r.equals));
                    }
                    else hit = base.T >= r.Tmin && base.T <= r.Tmax;
                    if (hit) { base.held = r.label; break; }
                }
            //  `solid`: one salt name, or `A+B` at an invariant point.
            std::string label = tok[cS];
            std::replace(label.begin(), label.end(), '+', ' ');
            std::istringstream ls(label);
            int nSolids = 0;
            for (std::string w; ls >> w; ++nSolids)
            {
                Row r = base;
                r.sat = -1;
                for (std::size_t k = 0; k < salts.size(); ++k)
                    if (salts[k].name == w) r.sat = static_cast<int>(k);
                if (r.sat < 0)
                    throw std::runtime_error(op + ": dataset '" + path
                        + "' names the solid '" + w + "', which is no `name`"
                        " of `salts`.");
                if (!(r.m[r.sat] > 0.0))
                    throw std::runtime_error(op + ": dataset '" + path
                        + "': a row saturated in " + w + " lists none of it.");
                r.binary = !(r.m[1 - r.sat] > 0.0);
                rows.push_back(r);
            }
        }
    };
    loadSet(mainSet, false);
    for (const auto& h : heldDatasets) loadSet(h, true);

    // ---- the self-test's planted solubilities ----------------------------------
    Trial plantedTrial;
    if (planted)
    {
        auto pd = dict->subDict("planted");
        plantedTrial.setTheta = plantedTrial.setPsi = true;
        plantedTrial.theta = pd->lookupScalar("theta");
        plantedTrial.psi   = pd->lookupScalar("psi");
        for (auto& r : rows)
            r.m[r.sat] = saturate(r.T, r.m, r.sat, plantedTrial);
    }

    // ---- three engine evaluations per row, and the weight -----------------------
    //  The step is small because the residual is linear only as far as the
    //  ions stay free: a weak acid among them (NH4+) shifts its speciation
    //  with gamma, by parts in 1e5, and a large step would measure that.
    const scalar step = 1e-3;
    scalar closedDev = 0.0, Imax = 0.0, Tlo = 1e300, Thi = -1e300;
    bool closedChecked = false;
    auto linearise = [&](const Trial& at, bool first)
    {
      for (auto& r : rows)
      {
        electrolyte::SpeciationResult res;
        electrolyte::SpeciationInput in;
        r.r0 = evaluate(r.T, r.m, r.sat, at, &res, &in);
        std::map<std::string, scalar> freeM;
        for (const auto& sr : res.rows) freeM[sr.name] = sr.molality;
        if (first)
        {
        r.rZero = r.r0;
        r.I = res.I;
        //  Speciation honesty: the free ion must hold its master total.
        for (const auto& [id, total] : in.totals)
        {
            const std::string ion = id.key;
            const scalar fm = freeM.count(ion) ? freeM[ion] : 0.0;
            if (std::fabs(1.0 - fm / total) > 1e-3)
            {
                std::string takers;
                for (const auto& sr : res.rows)
                    if (!sr.isMaster && sr.molality > 1e-3 * total)
                        takers += " " + sr.name;
                throw std::runtime_error(op + ": at T = " + std::to_string(r.T)
                    + " K the free ion " + ion + " holds "
                    + std::to_string(fm / total) + " of its total; the rest is"
                    " in other species (" + (takers.empty() ? " none above 1e-3" : takers)
                    + " ) -- the linear residual of a fully dissociated salt"
                    " does not describe this row.");
            }
        }
        }
        if (freeTheta)
        {
            Trial t = at; t.theta += step;
            r.a = (evaluate(r.T, r.m, r.sat, t, nullptr, nullptr) - r.r0) / step;
        }
        if (freePsi)
        {
            Trial t = at; t.psi += step;
            r.b = (evaluate(r.T, r.m, r.sat, t, nullptr, nullptr) - r.r0) / step;
        }
        if (!first) continue;
        {
            sVector mp = r.m; mp[r.sat] *= std::exp(1e-4);
            r.s = (evaluate(r.T, mp, r.sat, at, nullptr, nullptr) - r.r0) / 1e-4;
            if (!(r.s > 0.0) || !std::isfinite(r.s))
                throw std::runtime_error(op + ": ln IAP of '" + salts[r.sat].solid
                    + "' does not rise with its own salt at T = "
                    + std::to_string(r.T) + " K -- the row cannot be weighted.");
        }
        //  The closed form (anhydrous M_a X_b, co-ion N): 2 a m_N and
        //  m_N (a m_X + b m_M), with the FREE molalities the engine solved.
        const SaltSpec& sp = salts[r.sat];
        if (sp.mineral->nuWater == 0.0 && !r.binary)
        {
            const scalar mN = freeM[salts[1 - r.sat].likeIon];
            const scalar mM = freeM[sp.likeIon], mX = freeM[common];
            const scalar cTheta = 2.0 * sp.nuLike * mN;
            const scalar cPsi   = mN * (sp.nuLike * mX + sp.nuCommon * mM);
            if (freeTheta)
                closedDev = std::max(closedDev, std::fabs(r.a / cTheta - 1.0));
            if (freePsi)
                closedDev = std::max(closedDev, std::fabs(r.b / cPsi - 1.0));
            closedChecked = true;
        }
      }
    };
    Trial best; best.setTheta = freeTheta; best.setPsi = freePsi;
    if (holdMode)
    {
        best.setTheta = best.setPsi = true;
        best.theta = holdTheta; best.psi = holdPsi;
    }
    linearise(best, true);
    if (holdMode)
    {
        Trial none; none.setTheta = none.setPsi = true;
        std::ostringstream os;
        os << "  electrolyteMixingFit (hold) theta(" << like[0] << "," << like[1] << ") = "
           << holdTheta << ", psi(" << like[0] << "," << like[1] << "," << common << ") = "
           << holdPsi << " HELD; nothing is fitted.\n"
           << "  r(zero): both terms zero;  r(held): at the held values.  err% = (m_sat model"
              " - measured) / measured, the saturation re-solved at the held values.\n"
           << std::fixed << "        T/K";
        for (const auto& sl : salts) os << std::setw(10) << ("m_" + sl.name);
        os << "  solid       r(zero)    r(held)   m_sat   err%\n";
        std::vector<scalar> sumAbs(salts.size(), 0.0), maxAbs(salts.size(), 0.0), sumSgn(salts.size(), 0.0);
        std::vector<int> cnt(salts.size(), 0);
        for (auto& r : rows)
        {
            if (r.held.empty() == false) continue;
            r.rZero = evaluate(r.T, r.m, r.sat, none, nullptr, nullptr);
            r.rFit = r.r0;
            r.mModel = saturate(r.T, r.m, r.sat, best);
            r.pct = 100.0 * (r.mModel - r.m[r.sat]) / r.m[r.sat];
            os << std::setprecision(2) << std::setw(11) << r.T << std::setprecision(4);
            for (scalar v : r.m) os << std::setw(10) << v;
            os << "  " << std::left << std::setw(9) << salts[r.sat].name << std::right
               << std::setw(10) << r.rZero << std::setw(10) << r.rFit
               << std::setw(8) << r.mModel << std::setprecision(2) << std::setw(7) << r.pct << "\n";
            sumAbs[r.sat] += std::fabs(r.pct); sumSgn[r.sat] += r.pct; ++cnt[r.sat];
            maxAbs[r.sat] = std::max(maxAbs[r.sat], std::fabs(r.pct));
        }
        os << std::setprecision(3);
        for (std::size_t k = 0; k < salts.size(); ++k)
        {
            const scalar n = cnt[k] ? scalar(cnt[k]) : 1.0;
            os << "  " << salts[k].name << "-saturated rows (" << cnt[k] << "): AAD " << sumAbs[k] / n
               << " %, max " << maxAbs[k] << " %, mean signed " << sumSgn[k] / n << " %\n";
            diag_["held_AAD_pct_" + salts[k].name] = sumAbs[k] / n;
            diag_["held_max_pct_" + salts[k].name] = maxAbs[k];
            diag_["held_mean_pct_" + salts[k].name] = sumSgn[k] / n;
            diag_["held_n_" + salts[k].name] = scalar(cnt[k]);
        }
        std::cout << os.str();
        return 0;
    }

    std::vector<const Row*> fitSet, heldSet, binarySet;
    std::vector<std::vector<const Row*>> fieldSet(salts.size());
    for (const auto& r : rows)
    {
        if (r.binary) { binarySet.push_back(&r); continue; }
        if (!r.held.empty()) { heldSet.push_back(&r); continue; }
        fitSet.push_back(&r);
        fieldSet[r.sat].push_back(&r);
        Imax = std::max(Imax, r.I); Tlo = std::min(Tlo, r.T); Thi = std::max(Thi, r.T);
    }
    if (fitSet.size() < P + 1)
        throw std::runtime_error(op + ": " + std::to_string(fitSet.size())
            + " ternary rows left to fit " + std::to_string(P)
            + " parameter(s) -- too few to say anything about the fit.");

    // ---- ONE linear least-squares step, then its check ---------------------------
    //  The first step from zero IS the fit of a linear residual.  The engine
    //  is then re-linearised AT the result and the step repeated: what the
    //  repeat moves is the measure of how far the residual is from linear on
    //  these rows, and it is printed.
    FitOut fit;
    scalar xTheta = 0.0, xPsi = 0.0, linDev = 0.0, secondStep = 0.0;
    int nSteps = 0;
    for (int pass = 0; pass < 4; ++pass)
    {
        if (pass > 0)
        {
            sVector predicted;
            for (const auto& r : rows)
            {
                scalar v = r.r0;
                for (std::size_t j = 0; j < P; ++j)
                    v += (cols[j] == 0 ? r.a : r.b) * fit.x[j];
                predicted.push_back(v);
            }
            linearise(best, false);
            if (pass == 1)
                for (std::size_t k = 0; k < rows.size(); ++k)
                    linDev = std::max(linDev, std::fabs(rows[k].r0 - predicted[k]));
        }
        fit = fitRows(fitSet, cols);
        if (!fit.ok)
            throw std::runtime_error(op + ": theta and psi cannot be told apart on"
                " these rows (their two columns are collinear) -- fit `free ( theta )`"
                " alone, or add rows of the other field.");
        scalar moved = 0.0;
        for (std::size_t j = 0; j < P; ++j)
        {
            (cols[j] == 0 ? xTheta : xPsi) += fit.x[j];
            moved = std::max(moved, std::fabs(fit.x[j]));
        }
        best.theta = xTheta; best.psi = xPsi;
        ++nSteps;
        if (pass == 1) secondStep = moved;
        if (pass > 0 && moved < 1e-10) break;
    }

    //  The engine AT the fitted values: the residual and the solubility each
    //  row then has.
    for (auto& r : rows)
    {
        r.rFit = evaluate(r.T, r.m, r.sat, best, nullptr, nullptr);
        r.mModel = saturate(r.T, r.m, r.sat, best);
        r.pct = 100.0 * (r.mModel - r.m[r.sat]) / r.m[r.sat];
    }
    auto maxPct = [](const std::vector<const Row*>& set)
    { scalar v = 0.0; for (const Row* r : set) v = std::max(v, std::fabs(r->pct)); return v; };
    auto aadPct = [](const std::vector<const Row*>& set)
    { scalar v = 0.0; for (const Row* r : set) v += std::fabs(r->pct); return set.empty() ? 0.0 : v / scalar(set.size()); };
    const scalar inMax = maxPct(fitSet), heldMax = maxPct(heldSet);

    // ---- each field alone (the discriminator) -------------------------------------
    std::vector<FitOut> field;
    for (const auto& fs : fieldSet) field.push_back(fitRows(fs, cols));
    bool fieldsCompared = field[0].ok && field[1].ok;
    bool fieldsAgree = true;
    if (fieldsCompared)
        for (std::size_t j = 0; j < P; ++j)
        {
            const scalar d = std::fabs(field[0].x[j] - field[1].x[j]);   // corrections about the joint fit
            const scalar u = 2.0 * std::hypot(field[0].se[j], field[1].se[j]);
            //  1e-6 is below the last digit a mixing record carries: a
            //  difference under it is round-off, whatever its uncertainty.
            if (d > u && d > 1e-6) fieldsAgree = false;
        }

    // ---- the grade ------------------------------------------------------------------
    int gIn = -1, gHeld = -1;
    scalar maxCondition = 0.0;
    std::string gradeWhy;
    if (dict->found("grade"))
    {
        auto gd = dict->subDict("grade");
        const sVector lim = gd->lookupList("limits_pct");
        fitGrade::requireLimits(lim, op);
        maxCondition = gd->lookupScalarOrDefault("maxCondition", 0.0);
        gIn = fitGrade::gradeOf(inMax, lim);
        if (!heldSet.empty()) gHeld = fitGrade::gradeOf(heldMax, lim);
        if (maxCondition > 0.0 && fit.cond > maxCondition)
        { gIn = 3; gradeWhy += " condition number above maxCondition;"; }
        if (fieldsCompared && !fieldsAgree)
        { gIn = 3; gradeWhy += " the two fields give different parameters;"; }
    }

    // ---- diagnostics ------------------------------------------------------------------
    if (freeTheta) diag_["param_theta"] = xTheta;
    if (freePsi)   diag_["param_psi"]   = xPsi;
    for (std::size_t j = 0; j < P; ++j)
        diag_[std::string("se_") + termName[cols[j]]] = fit.se[j];
    if (P == 2) { diag_["correlation"] = fit.corr; diag_["condition"] = fit.cond; }
    diag_["nFit"] = scalar(fitSet.size());
    diag_["nHeldOut"] = scalar(heldSet.size());
    diag_["nBinary"] = scalar(binarySet.size());
    diag_["temperature_min_K"] = Tlo;
    diag_["temperature_max_K"] = Thi;
    diag_["ionicStrength_max"] = Imax;
    diag_["rms_weighted"] = std::sqrt(fit.ssr / scalar(fitSet.size()));
    diag_["linearity_max_dev"] = linDev;
    diag_["second_step"] = secondStep;
    if (closedChecked) diag_["closedForm_max_dev"] = closedDev;
    diag_["inSample_AAD_pct"] = aadPct(fitSet);
    diag_["inSample_max_pct"] = inMax;
    if (!heldSet.empty())
    {
        diag_["heldOut_AAD_pct"] = aadPct(heldSet);
        diag_["heldOut_max_pct"] = heldMax;
    }
    if (fieldsCompared) diag_["fields_agree"] = fieldsAgree ? 1.0 : 0.0;
    if (gIn >= 0) diag_["grade_inSample"] = scalar(gIn);
    if (gHeld >= 0) diag_["grade_heldOut"] = scalar(gHeld);
    if (planted)
    {
        diag_["planted_theta"] = plantedTrial.theta;
        diag_["planted_psi"]   = plantedTrial.psi;
        if (freeTheta) diag_["planted_theta_error"] = xTheta - plantedTrial.theta;
        if (freePsi)   diag_["planted_psi_error"]   = xPsi - plantedTrial.psi;
    }

    const bool cations = zA > 0.0;
    auto pairFile = [&](const std::string& ion)
    { return "parameters/Pitzer/pairs/" + (cations ? ion + "-" + common : common + "-" + ion) + ".dat"; };
    const std::string lo = std::min(like[0], like[1]), hi = std::max(like[0], like[1]);
    const std::string thetaLabel = "theta(" + lo + "," + hi + ")";
    const std::string psiLabel   = "psi(" + lo + "," + hi + "," + common + ")";

    // ---- the report -----------------------------------------------------------------------
    if (verbosity >= 1)
    {
        std::ostringstream os;
        os << "  electrolyteMixingFit " << thetaLabel << " / " << psiLabel
           << " on PitzerHMW, free (";
        for (int c : cols) os << " " << termName[c];
        os << " )\n";
        if (planted)
            os << "  [planted] SELF-TEST: every measured saturation molality was"
                  " REPLACED by the engine's own under theta = "
               << plantedTrial.theta << ", psi = " << plantedTrial.psi
               << "; nothing below is a statement about the measurements.\n";
        os << "  residual: ln IAP - ln K(T) of the saturating solid, priced by the"
              " speciation on PitzerHMW;\n"
              "  linear in theta and psi, so the search is ONE weighted linear"
              " least-squares step\n"
              "  (weight 1 / (d residual / d ln m_sat): the objective is the"
              " relative solubility error).\n";
        os << "  HELD FIXED (never fitted here):\n";
        for (const auto& s : salts)
        {
            const std::string home = recordHome("components/" + s.name + ".dat");
            os << "    K(T) of " << s.solid << ": logK25 " << std::setprecision(6)
               << s.mineral->logK25;
            if (s.mineral->hasDH) os << ", dH " << s.mineral->dH << " J/mol";
            os << "  [" << (home.empty() ? "solidPhases." + s.solid : home) << "]\n";
            const std::string ph = recordHome(pairFile(s.likeIon));
            os << "    pair " << s.likeIon << "-" << common << " and its temperature form  ["
               << (ph.empty() ? "no record found by name" : ph) << "]\n";
        }
        if (!freeTheta) os << "    " << thetaLabel << ": the record's value (zero when there is none)\n";
        if (!freePsi)   os << "    " << psiLabel << ": the record's value (zero when there is none)\n";
        for (int c : cols)
        {
            const std::string rel = std::string("parameters/Pitzer/") + termName[c] + "/"
                + lo + "-" + hi + (c == 1 ? "-" + common : "") + ".dat";
            const std::string home = recordHome(rel);
            if (!home.empty())
                os << "    note: a record exists for the free " << termName[c] << " [" << home
                   << "]; the fit does not read it.\n";
        }
        os << std::fixed;
        for (std::size_t j = 0; j < P; ++j)
            os << "    " << std::left << std::setw(7) << termName[cols[j]] << std::right
               << std::setprecision(8) << std::setw(14) << (cols[j] == 0 ? xTheta : xPsi) << "  +/- "
               << std::scientific << std::setprecision(2) << fit.se[j] << std::fixed
               << "  (one standard error)\n";
        if (P == 2)
            os << "    correlation of the two " << std::setprecision(4) << fit.corr
               << ", condition number of the scaled normal matrix "
               << std::setprecision(1) << fit.cond << "\n";
        os << "    fitted rows " << fitSet.size() << ", T " << std::setprecision(2) << Tlo
           << "-" << Thi << " K, ionic strength up to " << std::setprecision(3) << Imax
           << " mol/kg\n";
        os << std::scientific << std::setprecision(2)
           << "    engine at the first step's values against the straight line: "
           << linDev << " in ln IAP at most; repeating the step moved the parameters by "
           << secondStep << " (" << nSteps << " steps taken)";
        if (closedChecked)
            os << "; closed-form sensitivities against the engine's: " << closedDev << " (relative)";
        os << "\n" << std::fixed;
        os << "        T/K";
        for (const auto& s : salts) os << std::setw(10) << ("m_" + s.name);
        os << "  solid       r(zero)    r(fit)   m_sat   err%   role\n";
        for (const auto& r : rows)
        {
            os << std::setprecision(2) << std::setw(11) << r.T << std::setprecision(4);
            for (scalar v : r.m) os << std::setw(10) << v;
            os << "  " << std::left << std::setw(9) << salts[r.sat].name << std::right
               << std::setw(10) << r.rZero << std::setw(10) << r.rFit
               << std::setw(8) << r.mModel << std::setprecision(2) << std::setw(7) << r.pct
               << "   " << (r.binary ? "binary (not fitted)"
                            : r.held.empty() ? "fitted" : "held out: " + r.held) << "\n";
        }
        if (binarySet.empty())
            os << "  No pure-salt row in the evidence: the residual of each"
                  " single-salt K(T) is not shown here.\n";
        else
            os << "  BINARY rows (" << binarySet.size() << "): blind to theta and psi;"
                  " their r is what K(T) and the pair record leave, printed, not absorbed.\n";
        os << std::setprecision(3) << "  IN-SAMPLE (" << fitSet.size()
           << " rows): solubility AAD " << aadPct(fitSet) << " %, max " << inMax << " %";
        if (gIn >= 0) os << " -> grade " << fitGrade::gradeWord(gIn) << " (in-sample)";
        if (!gradeWhy.empty()) os << " --" << gradeWhy;
        os << "\n";
        if (!heldSet.empty())
        {
            os << "  HELD OUT (" << heldSet.size() << " rows never handed to the"
                  " fitter): solubility AAD " << aadPct(heldSet) << " %, max " << heldMax << " %";
            if (gHeld >= 0) os << " -> " << fitGrade::gradeWord(gHeld) << " by the same limits";
            os << "\n";
            std::vector<std::string> labels;
            for (const Row* r : heldSet)
                if (std::find(labels.begin(), labels.end(), r->held) == labels.end())
                    labels.push_back(r->held);
            for (const auto& lab : labels)
            {
                std::vector<const Row*> sub;
                for (const Row* r : heldSet) if (r->held == lab) sub.push_back(r);
                os << "    " << lab << ": " << sub.size() << " rows, AAD " << aadPct(sub)
                   << " %, max " << maxPct(sub) << " %\n";
            }
        }
        else os << "  Nothing held out.\n";
        if (outsideWindow)
            os << "  " << outsideWindow << " rows lie outside the declared window and"
                  " were neither fitted nor graded.\n";
        os << "  EACH FIELD ALONE:\n";
        for (std::size_t k = 0; k < salts.size(); ++k)
        {
            os << "    " << salts[k].name << "-saturated rows (" << fieldSet[k].size() << "):";
            if (!field[k].ok) { os << " too few or collinear -- no separate fit\n"; continue; }
            for (std::size_t j = 0; j < P; ++j)
                os << "  " << termName[cols[j]] << " " << std::setprecision(6)
                   << (cols[j] == 0 ? xTheta : xPsi) + field[k].x[j]
                   << " +/- " << std::scientific << std::setprecision(1) << field[k].se[j] << std::fixed;
            os << "\n";
        }
        if (!fieldsCompared)
            os << "    the two fields cannot be compared: the discriminator is not available.\n";
        else if (fieldsAgree)
            os << "    the two fields agree within twice their combined standard errors.\n";
        else
            os << "    THE TWO FIELDS DISAGREE beyond their uncertainties: a single-salt"
                  " surface or a K(T) is leaking into the mixing terms.\n";
        std::cout << os.str();
    }

    // ---- the proposals --------------------------------------------------------------------
    if (dict->found("proposal"))
    {
        auto pd = dict->subDict("proposal");
        const std::string source = dict->lookupWord("source");
        const std::string inCase = dict->found("fittedInCase")
            ? dict->lookupWord("fittedInCase")
            : std::filesystem::current_path().filename().string();
        std::vector<std::string> caps;
        if (dict->found("gradeCaps")) caps = dict->lookupWordList("gradeCaps");
        std::vector<std::string> labels;
        for (const Row* r : heldSet)
            if (std::find(labels.begin(), labels.end(), r->held) == labels.end())
                labels.push_back(r->held);
        for (std::size_t j = 0; j < P; ++j)
        {
            const std::string term = termName[cols[j]];
            if (!pd->found(term)) continue;
            const std::string file = pd->lookupWord(term);
            if (cols[j] == 0) records::refuseStandardsWrite(op, "theta", file);
            else              records::refuseStandardsWrite(op, "psi", file);
            std::ofstream f(file);
            if (!f) throw std::runtime_error(op + ": cannot write '" + file + "'");
            f << std::setprecision(10);
            f << "// Written by electrolyteMixingFit: the " << term
              << " this case regresses.  A PROPOSAL, case-local.\n";
            f << "recordType electrolyteMixingParameter;\nschemaVersion 1;\n";
            f << "kind " << term << ";\na " << lo << ";\nb " << hi << ";\n";
            if (cols[j] == 1) f << "c " << common << ";\n";
            f << "value " << (cols[j] == 0 ? xTheta : xPsi) << ";\n";
            f << "validity { Tmin " << Tlo << "; Tmax " << Thi
              << "; ionicStrengthMax " << Imax << "; }\n";
            f << "source \"REGRESSED by Choupo (electrolyteMixingFit) to " << source << "\";\n";
            f << "provenance\n{\n";
            f << "    field value;\n";
            f << "    origin regressed;\n";
            f << "    method \"electrolyteMixingFit: ln IAP - ln K(T) of the saturating"
                 " solid on PitzerHMW, one weighted linear least-squares step, free (";
            for (int c : cols) f << " " << termName[c];
            f << " )\";\n";
            f << "    fittedInCase \"" << inCase << "\";\n";
            f << "    reviewStatus autoPromoted;\n";
            // C300: a cap lowers an in-sample clean to warning (a cap beside clean is refused by FitGrade.H)
            const int gWritten = (gIn == 0 && !caps.empty()) ? 1 : gIn;
            if (gIn >= 0)
                f << "    fitGrade " << fitGrade::gradeWord(gWritten) << ";\n"
                     "    fitGradeBasis inSample;\n";
            if (!caps.empty())
            {
                f << "    fitGradeCap (";
                for (const auto& c : caps) f << " " << c;
                f << " );\n";
            }
            f << "    heldFixed (";
            for (const auto& s : salts) f << " \"K(T) of " << s.solid << ", logK25 "
                << s.mineral->logK25 << "\" \"pair " << s.likeIon << "-" << common << "\"";
            f << " );\n";
            f << "    evidence\n    (\n";
            f << "        { role fit; dataset \"" << mainSet << "\"; rows " << fitSet.size() << "; }\n";
            for (const auto& lab : labels)
            {
                std::size_t n = 0;
                for (const Row* r : heldSet) if (r->held == lab) ++n;
                f << "        { role heldOut; rule \"" << lab << "\"; rows " << n << "; }\n";
            }
            f << "    );\n}\n";
            f << "fit\n{\n";
            f << "    standardError " << fit.se[j] << ";\n";
            if (P == 2)
                f << "    correlation " << fit.corr << ";\n    condition " << fit.cond << ";\n";
            f << "    nFit " << fitSet.size() << ";\n    nHeldOut " << heldSet.size() << ";\n";
            f << "    inSampleSolubilityAAD_pct " << aadPct(fitSet) << ";\n";
            f << "    inSampleSolubilityMax_pct " << inMax << ";\n";
            if (!heldSet.empty())
            {
                f << "    heldOutSolubilityAAD_pct " << aadPct(heldSet) << ";\n";
                f << "    heldOutSolubilityMax_pct " << heldMax << ";\n";
            }
            if (gHeld >= 0) f << "    gradeHeldOut " << fitGrade::gradeWord(gHeld) << ";\n";
            if (fieldsCompared) f << "    fieldsAgree " << (fieldsAgree ? "true" : "false") << ";\n";
            f << "    linearityMaxDev " << linDev << ";\n    secondStep " << secondStep << ";\n";
            f << "}\n";
        }
    }
    return 0;
}

} // namespace Choupo
