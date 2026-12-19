// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//  Driver for bin/curate/fit_water_liquid_cp.py -- PRINTS the isobaric molar
//  heat capacity and enthalpy of liquid water from the tree's own IAPWS-95
//  kernel on the ISOBAR THE ENGINE'S LIQUID SURFACE LIVES ON: the base liquid
//  enthalpy is a fixed-pressure function at P_ref = psat(298.15 K), psat the
//  record's own vapour-pressure law (ThermoPackage::liquidPressureLegAt).
//  Above 298 K that pressure lies below psat(T): the liquid is the metastable
//  root, which h_molarLiquid / s_molarLiquid follow.
//
//      P <Pref/Pa>
//      R <T> <cp = T ds/dT> <cp = dh/dT> <h>      (one line per T)
//      X <T> <what>                                (the kernel refuses that T)
//
//  cp comes from a central difference of s (and of h, as a cross-check): the
//  kernel has no liquid-branch cp.  CHOUPO_HOME must name the repository root.
#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/liquidProperty/PureFluidLeaf.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include <cstdio>
#include <cstdlib>
#include <exception>
#include <string>
using namespace Choupo;
int main(int argc, char** argv)
{
    const char* h = std::getenv("CHOUPO_HOME");
    const std::string home(h ? h : ".");
    const double lo = argc > 1 ? std::atof(argv[1]) : 233.15;
    const double hi = argc > 2 ? std::atof(argv[2]) : 623.15;
    const double step = argc > 3 ? std::atof(argv[3]) : 1.0;
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    PureFluidModel::registerBuiltins();
    const Database db;                      // the catalogue root: CHOUPO_HOME
    Component c = db.loadComponent("water");
    const double Pref = c.vp().Psat_Pa(298.15);
    std::printf("P %.10g\n", Pref);
    const PureFluidModel& pm = liquidProperty::referenceFluidModel("IAPWS95", 18.015268);
    const double d = 0.01;
    for (double T = lo; T <= hi + 1e-9; T += step)
    {
        try
        {
            const double cps = T * (pm.s_molarLiquid(T + d, Pref) - pm.s_molarLiquid(T - d, Pref)) / (2 * d);
            const double cph = (pm.h_molarLiquid(T + d, Pref) - pm.h_molarLiquid(T - d, Pref)) / (2 * d);
            std::printf("R %.4f %.8f %.8f %.6f\n", T, cps, cph, pm.h_molarLiquid(T, Pref));
        }
        catch (const std::exception& e) { std::printf("X %.4f %.100s\n", T, e.what()); }
    }
    return 0;
}
