/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  The packing-correlation op -- see PackingCorrelation.H.
\*---------------------------------------------------------------------------*/

#include "PackingCorrelation.H"

#include "thermo/LiquidPropertyDoor.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/distillation/PackingBS.H"
#include "unitOperations/distillation/PackingDelft.H"
#include "unitOperations/distillation/PackingGPDC.H"
#include "unitOperations/distillation/PackingOnda.H"
#include "unitOperations/distillation/PackingRBF.H"
#include "unitOperations/distillation/PackingRecord.H"
#include "unitOperations/distillation/TransferUnits.H"

#include <cmath>
#include <array>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

const scalar kNaN = std::numeric_limits<scalar>::quiet_NaN();

struct Point
{
    scalar L = 0.0;          // liquid superficial velocity, m3/m2 h
    scalar uG = kNaN;        // m/s
    scalar F = kNaN;         // u_G sqrt(rho_G), Pa^0.5
    scalar T = kNaN;         // K
    scalar P = kNaN;         // Pa
    scalar DL = kNaN;        // m2/s override
    scalar lambda = kNaN;
    std::map<std::string, scalar> measured;
    std::string label;
};

//  one quantity name the op knows how to compare
bool isQuantity(const std::string& q)
{
    return q == "ae" || q == "kL" || q == "kG" || q == "kLa" || q == "kGa"
        || q == "dPdz" || q == "holdup" || q == "HG" || q == "HL" || q == "HOG"
        || q == "floodFraction";
}

void setField(Point& p, const std::string& k, scalar v)
{
    if (k == "L") p.L = v;
    else if (k == "uG") p.uG = v;
    else if (k == "F") p.F = v;
    else if (k == "T_C") p.T = v + 273.15;
    else if (k == "T") p.T = v;
    else if (k == "P") p.P = v;
    else if (k == "DL") p.DL = v;
    else if (k == "lambda") p.lambda = v;
    else throw std::runtime_error("packingCorrelation: unknown point field '" + k
        + "' (L [m3/m2 h], uG [m/s], F [Pa^0.5], T [K], T_C [C], P [Pa], DL [m2/s], lambda).");
}

void setMeasured(Point& p, const std::string& k, scalar v, scalar ap)
{
    if (k == "ae_over_ap") { p.measured["ae"] = v * ap; return; }
    if (!isQuantity(k))
        throw std::runtime_error("packingCorrelation: unknown measured quantity '" + k
            + "' (ae, ae_over_ap, kL, kG, kLa, kGa, dPdz, holdup, HG, HL, HOG, floodFraction).");
    p.measured[k] = v;
}

void readPointDict(const DictPtr& d, Point& p, scalar ap)
{
    for (const auto& k : d->keys())
    {
        if (k == "measured" || k == "label") continue;
        setField(p, k, d->lookupScalar(k));
    }
    if (d->found("label")) p.label = d->lookupWord("label");
    if (d->found("measured"))
    {
        auto m = d->subDict("measured");
        for (const auto& k : m->keys()) setMeasured(p, k, m->lookupScalar(k), ap);
    }
}

//  rows of a whitespace data file whose first tokens equal `select`
void readTable(const DictPtr& t, std::vector<Point>& pts, scalar ap)
{
    const std::string file = t->lookupWord("file");
    const std::vector<std::string> sel = t->lookupWordList("select");
    auto cols = t->subDict("columns");
    DictPtr meas = t->found("measured") ? t->subDict("measured") : nullptr;
    std::ifstream in(file);
    if (!in) throw std::runtime_error("packingCorrelation: cannot open table file '" + file
        + "' (a path relative to the case directory).");
    std::string line;
    std::size_t nrow = 0;
    while (std::getline(in, line))
    {
        if (line.empty() || line[0] == '#' || line.compare(0, 2, "//") == 0) continue;
        std::istringstream is(line);
        std::vector<std::string> tok;
        for (std::string w; is >> w;) tok.push_back(w);
        if (tok.size() < sel.size()) continue;
        bool ok = true;
        for (std::size_t i = 0; i < sel.size(); ++i) ok = ok && (tok[i] == sel[i]);
        if (!ok) continue;
        ++nrow;
        Point p;
        auto val = [&](const std::string& key, const DictPtr& d) {
            const std::vector<scalar> cs = d->lookupList(key);
            if (cs.empty() || cs.size() > 2)
                throw std::runtime_error("packingCorrelation: column '" + key + "' is `(col scale)`.");
            const std::size_t c = static_cast<std::size_t>(cs[0]);
            if (c < 1 || c > tok.size())
                throw std::runtime_error("packingCorrelation: column " + std::to_string(c)
                    + " of '" + key + "' is outside the row '" + line + "'.");
            return std::stod(tok[c - 1]) * (cs.size() > 1 ? cs[1] : 1.0);
        };
        for (const auto& k : cols->keys()) setField(p, k, val(k, cols));
        if (meas) for (const auto& k : meas->keys()) setMeasured(p, k, val(k, meas), ap);
        std::ostringstream lb;
        for (const auto& w : sel) lb << w << ' ';
        lb << "row " << nrow;
        p.label = lb.str();
        pts.push_back(p);
    }
    if (nrow == 0)
        throw std::runtime_error("packingCorrelation: no row of '" + file + "' starts with the `select` words.");
}

} // namespace

int PackingCorrelation::run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    diag_.clear();
    const std::string opName = dict->found("name") ? dict->lookupWord("name") : dict->name();
    const std::string who = "packingCorrelation '" + opName + "': ";
    auto put = [&](const std::string& k, scalar v) { diag_[k] = v; };

    //  ---- R9 on its own: given H_G and H_L, no bed --------------------------------
    //  H_OG = H_G + lambda H_L; HETP = H_OG ln(lambda)/(lambda - 1) (limit H_OG at 1);
    //  the liquid-film share lambda H_L / H_OG  (Rocha, Bravo & Fair 1996 Eqs 16-17):
    //  distillation/TransferUnits.H, the one home.
    auto tu = [&](const std::string& pre, scalar HG, scalar HL, scalar lam, bool publish)
    {
        const transferUnits::Heights h = transferUnits::heights(HG, HL, lam);
        if (publish)
        {
            put(pre + "lambda", lam);  put(pre + "HOG", h.HOG);
            put(pre + "HETP", h.HETP); put(pre + "liquidShare", h.liquidShare);
        }
        return std::array<scalar, 3>{ h.HOG, h.HETP, h.liquidShare };
    };
    auto sweepOf = [&](scalar HG, scalar HL)
    {
        if (!dict->found("lambdaSweep")) return;
        const std::vector<scalar> ls = dict->lookupList("lambdaSweep");
        int i = 0;
        if (verbosity >= 1)
            std::cout << "\n  lambda sweep (H_G " << HG << " m, H_L " << HL << " m):\n"
                      << "     lambda      H_OG m     HETP m   liquid share\n";
        for (scalar lam : ls)
        {
            if (!(lam > 0.0)) throw std::runtime_error(who + "lambdaSweep needs lambda > 0.");
            ++i;
            const auto r = tu("sweep" + std::to_string(i) + "_", HG, HL, lam, true);
            if (verbosity >= 1)
                std::cout << "   " << std::setw(8) << lam << std::setw(12) << r[0] << std::setw(11) << r[1]
                          << std::setw(11) << r[2] << "\n";
        }
        put("sweepCount", static_cast<scalar>(i));
    };

    if (dict->found("heights"))
    {
        auto h = dict->subDict("heights");
        const scalar HG = h->lookupScalar("HG"), HL = h->lookupScalar("HL");
        put("HG", HG); put("HL", HL);
        scalar lam = kNaN;
        if (dict->found("lambda")) lam = dict->lookupScalar("lambda");
        else if (dict->found("m") && dict->found("G") && dict->found("L"))
            lam = dict->lookupScalar("m") * dict->lookupScalar("G") / dict->lookupScalar("L");
        if (std::isfinite(lam))
        {
            const auto r = tu("", HG, HL, lam, true);
            if (verbosity >= 1)
                std::cout << "\n  H_OG = " << r[0] << " m   HETP = " << r[1] << " m   liquid share = " << r[2] << "\n";
        }
        sweepOf(HG, HL);
        if (!dict->found("packing")) return 0;
    }

    //  ---- the bed: block, fluids, points ------------------------------------------
    auto pk0 = dict->subDict("packing");
    auto oper = std::make_shared<Dictionary>();
    oper->insert("packing", pk0);
    auto unit = std::make_shared<Dictionary>();
    unit->setName(opName);
    unit->insert("operation", oper);
    const DictPtr resolved = packingRecord::resolveUnit(unit, 0);
    const DictPtr pk = resolved ? resolved->subDict("operation")->subDict("packing") : pk0;
    const packingRecord::PackingBlock pb = packingRecord::readBlock(*pk, who, true, true);
    const bool bs = pb.bs, onda = pb.onda, delft = pb.delft;

    const std::size_t n = thermo.n();
    auto composition = [&](const std::string& blk) {
        sVector z(n, 0.0);
        auto c = dict->subDict(blk)->subDict("composition");
        scalar s = 0.0;
        for (const auto& k : c->keys()) { z[thermo.indexOf(k)] = c->lookupScalar(k); s += z[thermo.indexOf(k)]; }
        if (!(s > 0.0)) throw std::runtime_error(who + blk + " composition sums to zero.");
        for (auto& v : z) v /= s;
        return z;
    };
    const sVector x = composition("liquid"), y = composition("gas");
    std::size_t iSolv = 0;
    for (std::size_t i = 1; i < n; ++i) if (x[i] > x[iSolv]) iSolv = i;
    scalar Mgas = 0.0;
    for (std::size_t i = 0; i < n; ++i) Mgas += y[i] * thermo.comp(i).MW();

    //  diffusivities: declared value, a package solute, or (gas) Fuller's equation with declared volumes
    auto ld = dict->subDict("liquidDiffusivity");
    const bool ldSolute = ld->found("solute");
    const std::size_t iLsol = ldSolute ? thermo.indexOf(ld->lookupWord("solute")) : 0;
    const scalar ldValue = ld->found("value") ? ld->lookupScalar("value") : kNaN;
    auto gd = dict->subDict("gasDiffusivity");
    const bool gdSolute = gd->found("solute");
    const std::size_t iGsol = gdSolute ? thermo.indexOf(gd->lookupWord("solute")) : 0;
    const scalar gdValue = gd->found("value") ? gd->lookupScalar("value") : kNaN;
    const bool gdFuller = gd->found("fuller");
    scalar fvA = 0, fvB = 0, fMA = 0, fMB = 0;
    if (gdFuller)
    {
        auto f = gd->subDict("fuller");
        fvA = f->lookupScalar("soluteVolume"); fMA = f->lookupScalar("soluteMW");
        fvB = f->lookupScalar("carrierVolume"); fMB = f->lookupScalar("carrierMW");
    }
    if (!ldSolute && !std::isfinite(ldValue))
        throw std::runtime_error(who + "`liquidDiffusivity { solute <name>; }` (the package's door) or `{ value <m2/s>; }`"
            " (or a DL per point) is required: the engine does not default a diffusivity.");
    if (!gdSolute && !gdFuller && !std::isfinite(gdValue))
        throw std::runtime_error(who + "`gasDiffusivity { solute <name>; }`, `{ fuller { ... } }` or `{ value <m2/s>; }` is required.");

    //  points
    std::vector<Point> pts;
    const scalar ap = pb.pg.ap;
    if (dict->found("points"))
        for (const auto& d : dict->lookupDictList("points")) { Point p; readPointDict(d, p, ap); pts.push_back(p); }
    if (dict->found("table")) readTable(dict->subDict("table"), pts, ap);
    if (dict->found("tables"))
        for (const auto& d : dict->lookupDictList("tables")) readTable(d, pts, ap);
    if (pts.empty()) throw std::runtime_error(who + "no points: give `points ( {..} )`, `table {..}` or `tables ( {..} )`.");

    scalar opLambda = kNaN;
    if (dict->found("lambda")) opLambda = dict->lookupScalar("lambda");
    else if (dict->found("m") && dict->found("G") && dict->found("L"))
        opLambda = dict->lookupScalar("m") * dict->lookupScalar("G") / dict->lookupScalar("L");
    const scalar opT = dict->found("T") ? dict->lookupScalar("T", Dims::temperature) : kNaN;
    const scalar opP = dict->found("P") ? dict->lookupScalar("P", Dims::pressure) : kNaN;
    const scalar floodCrit = dict->lookupScalarOrDefault("floodCriterion", kNaN);
    //  `floodDrop` (Pa/m): the pressure drop that DEFINES flooding for Rocha-Bravo-Fair and the GPDC, where the
    //  experiment states its own criterion (Wang 2015 p. 29: 1630 Pa/m); absent, the model's (1025 Pa/m, RBF p. 649).
    const scalar floodDrop = dict->lookupScalarOrDefault("floodDrop", kNaN);
    PackingRBF::Geometry pgUse = pb.pg;
    if (std::isfinite(floodDrop)) pgUse.dPflood = floodDrop;
    const scalar lowCut = dict->lookupScalarOrDefault("lowDropCut", 0.0);   // Pa/m: the extra AAD key dPdz_low

    struct Acc { scalar sumAbs = 0, sum = 0; int n = 0; };
    std::map<std::string, Acc> acc;
    int nFlooded = 0, nAboveCrit = 0;
    scalar HG1 = kNaN, HL1 = kNaN;

    if (verbosity >= 1)
        std::cout << "\n========  packingCorrelation '" << opName << "': " << pb.model
                  << (pb.wang ? " + Wang films" : "") << (pb.gpdc ? " + GPDC hydraulics" : "")
                  << ", a_p " << ap << " 1/m  ========\n"
                  << "  point                       L m/h   uG m/s    T K       a_e      k_L      k_G    dP Pa/m  holdup   flood\n";

    int k = 0;
    for (Point& p : pts)
    {
        ++k;
        char tag[16];
        std::snprintf(tag, sizeof tag, "p%03d_", k);
        const std::string pre = tag;
        if (!std::isfinite(p.T)) p.T = opT;
        if (!std::isfinite(p.T)) throw std::runtime_error(who + "point " + std::to_string(k) + " has no T.");
        const scalar P = std::isfinite(p.P) ? p.P : opP;
        if (!std::isfinite(P)) throw std::runtime_error(who + "point " + std::to_string(k) + " has no P (and the op names none).");
        PackingRBF::State st;
        st.rhoG = thermo.density(p.T, P, y, DensityPhase::Vapour);
        st.rhoL = liquidProperty::evaluate(thermo, liquidProperty::Property::density, p.T, P, x).value;
        st.muG = thermo.viscosityGas(p.T, y);
        st.muL = liquidProperty::evaluate(thermo, liquidProperty::Property::viscosity, p.T, P, x).value;
        st.sigma = liquidProperty::evaluate(thermo, liquidProperty::Property::surfaceTension, p.T, P, x).value;
        if (std::isfinite(p.DL)) st.DL = p.DL;
        else if (ldSolute) st.DL = liquidProperty::soluteDiffusivity(thermo, p.T, iLsol, iSolv).value;
        else st.DL = ldValue;
        if (gdSolute)
        {
            scalar inv = 0.0, w = 0.0;
            for (std::size_t j = 0; j < n; ++j)
            {
                if (j == iGsol || !(y[j] > 0.0)) continue;
                inv += y[j] / thermo.diffusivityGas(p.T, P, iGsol, j);
                w += y[j];
            }
            if (!(w > 0.0)) throw std::runtime_error(who + "no carrier gas to diffuse the gas solute through.");
            st.DG = w / inv;
        }
        else if (gdFuller)
        {
            //  Fuller, Schettler & Giddings 1966 (T in K, P in atm, D in cm2/s)
            const scalar d = 1.0e-3 * std::pow(p.T, 1.75) * std::sqrt(1.0 / fMA + 1.0 / fMB)
                / ((P / 101325.0) * std::pow(std::cbrt(fvA) + std::cbrt(fvB), 2));
            st.DG = d * 1.0e-4;
        }
        else st.DG = gdValue;
        //  a DRY point (L = 0) is evaluated at 0.01 m3/m2 h: the dry drop does not read L, the holdup
        //  and film formulas divide by it; it is compared on the dry drop (dPdz_dry).
        const bool dry = (p.L == 0.0);
        st.ULs = (dry ? 0.01 : p.L) / 3600.0;
        if (std::isfinite(p.uG)) st.UGs = p.uG;
        else if (std::isfinite(p.F)) st.UGs = p.F / std::sqrt(st.rhoG);
        else throw std::runtime_error(who + "point " + std::to_string(k) + " has neither uG nor F.");
        const scalar lam = std::isfinite(p.lambda) ? p.lambda : opLambda;
        st.lambda = std::isfinite(lam) ? lam : 1.0;

        PackingBS::Result rb;
        PackingRBF::Result r;
        if (bs) { rb = PackingBS::evaluate(pb.bg, st); r = rb; }
        else r = delft ? PackingDelft::evaluate(pb.dg, st) : PackingRBF::evaluate(pgUse, st);
        if (pb.wang && bs)
        {
            r.kL = PackingRBF::wangKL(pb.pg.ap, pb.MiL, st.rhoL, st.muL, st.DL, st.ULs);
            r.kG = PackingRBF::wangKG(pb.pg.ap, pb.MiG, st.rhoG, st.muG, st.DG, st.UGs);
        }
        if (onda)
        {
            const PackingOnda::Result ro = PackingOnda::evaluate(pb.og, st);
            r.ae = ro.aw; r.kL = ro.kL; r.kG = ro.kG;
        }
        PackingGPDC::Result rg;
        bool flooded = r.flooded;
        scalar dP = r.dP, flood = bs ? rb.floodFraction : r.dP / pgUse.dPflood;
        if (pb.gpdc)
        {
            rg = std::isfinite(floodDrop)
                ? PackingGPDC::evaluate(pb.Fp, st.UGs, st.ULs, st.rhoG, st.rhoL, st.muL, floodDrop)
                : PackingGPDC::evaluate(pb.Fp, st.UGs, st.ULs, st.rhoG, st.rhoL, st.muL);
            flooded = flooded || rg.flooded;
            dP = rg.dP; flood = rg.floodFraction;
        }

        std::map<std::string, scalar> q;
        q["ae"] = r.ae; q["kL"] = r.kL; q["kG"] = r.kG;
        q["kLa"] = r.kL * r.ae; q["kGa"] = r.kG * r.ae;
        q["HG"] = st.UGs / (r.kG * r.ae); q["HL"] = st.ULs / (r.kL * r.ae);
        q["holdup"] = pb.gpdc ? kNaN : r.hL;
        q["dPdz"] = dry ? (pb.gpdc ? kNaN : r.dPdry) : dP; q["floodFraction"] = flood;
        scalar HOG = transferUnits::heights(q["HG"], q["HL"], std::isfinite(lam) ? lam : 0.0).HOG;
        q["HOG"] = HOG;

        put(pre + "L", p.L); put(pre + "uG", st.UGs); put(pre + "F", st.UGs * std::sqrt(st.rhoG));
        put(pre + "T", p.T); put(pre + "P", P); put(pre + "flooded", flooded ? 1.0 : 0.0);
        put(pre + "rhoL", st.rhoL); put(pre + "muL", st.muL); put(pre + "sigma", st.sigma);
        put(pre + "rhoG", st.rhoG); put(pre + "muG", st.muG);
        put(pre + "DL", st.DL); put(pre + "DG", st.DG);
        for (const auto& [name, v] : q) if (std::isfinite(v)) put(pre + name, v);
        if (std::isfinite(lam) && !flooded)
        {
            tu(pre, q["HG"], q["HL"], lam, true);
            if (!std::isfinite(HG1)) { HG1 = q["HG"]; HL1 = q["HL"]; }
        }
        if (!std::isfinite(HG1) && !flooded) { HG1 = q["HG"]; HL1 = q["HL"]; }
        if (flooded) ++nFlooded;

        bool counted = !flooded;
        if (std::isfinite(floodCrit) && p.measured.count("dPdz") && p.measured["dPdz"] >= floodCrit)
        { counted = false; ++nAboveCrit; put(pre + "aboveFloodCriterion", 1.0); }
        for (const auto& [name, meas] : p.measured)
        {
            put(pre + "measured_" + name, meas);
            if (!counted || !std::isfinite(q[name]) || meas == 0.0) continue;
            const scalar dev = 100.0 * (q[name] - meas) / meas;
            put(pre + "dev_" + name, dev);
            std::string key = name;
            if (name == "dPdz") key += (dry ? "_dry" : "_wet");
            Acc& a = acc[key];
            a.sumAbs += std::fabs(dev); a.sum += dev; ++a.n;
            if (name == "dPdz" && !dry && meas < lowCut)
            { Acc& b = acc["dPdz_low"]; b.sumAbs += std::fabs(dev); b.sum += dev; ++b.n; }
        }
        if (verbosity >= 1)
            std::cout << "  " << std::left << std::setw(26) << p.label.substr(0, 26) << std::right
                      << std::setw(8) << p.L << std::setw(9) << std::setprecision(4) << st.UGs
                      << std::setw(9) << p.T << std::setw(10) << q["ae"] << std::setw(9) << q["kL"]
                      << std::setw(9) << q["kG"] << std::setw(10) << dP << std::setw(8) << q["holdup"]
                      << std::setw(8) << flood << (flooded ? "  FLOODED" : "") << "\n";
    }
    put("nPoints", static_cast<scalar>(pts.size()));
    put("nFlooded", static_cast<scalar>(nFlooded));
    put("nAboveFloodCriterion", static_cast<scalar>(nAboveCrit));
    if (verbosity >= 1 && !acc.empty()) std::cout << "  deviation (model - measured)/measured:\n";
    for (const auto& [name, a] : acc)
    {
        put("aad_" + name, a.sumAbs / a.n);
        put("meanDev_" + name, a.sum / a.n);
        put("n_" + name, static_cast<scalar>(a.n));
        if (verbosity >= 1)
            std::cout << "    " << std::left << std::setw(12) << name << std::right << " n " << std::setw(3) << a.n
                      << "   AAD " << std::setw(7) << std::setprecision(4) << a.sumAbs / a.n
                      << " %   mean " << std::setw(8) << a.sum / a.n << " %\n";
    }
    if (std::isfinite(HG1) && !dict->found("heights")) sweepOf(HG1, HL1);
    if (verbosity >= 1) std::cout << "==========================================================\n";
    return 0;
}

} // namespace Choupo
