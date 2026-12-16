#!/usr/bin/env python3
# Copyright (C) 2026 Vítor Geraldes
# SPDX-License-Identifier: GPL-3.0-or-later
"""C715 E4-Z: ln K(T) of Zhang, Que & Chen 2011 reactions (2) and (3), mole-fraction basis,
MEA on its pure-liquid (symmetric) reference, ions unsymmetric.  Inputs:
 Zhang Table 2 (MEA ig dGf, dHf), Table 3 (MEA ig Cp), Table 10 (MEAH+, MEACOO- dGf, dHf, Cp inf aq);
 NBS 1982 p. 2-83 HCO3- ao (dHf -691.99, dGf -586.77 kJ/mol; Cp not printed -> ASSUMED, see cpH);
 H2O(l) CODATA 1989 dHf -285.830, dGf -237.129 kJ/mol (NBS), Cp 75.291 constant (assumed);
 MEA psat: engine record components/monoethanolamine.dat Antoine (log10 bar).
 H3O+ = H2O(l) + H+ with H+ zero at all T (convention).  Ideal gas at P0 = 101325 Pa."""
import numpy as np, sys
R=8.314462618; T0=298.15; P0=101325.0
def cpMEAig(T): return (1.3207e4+2.8158e2*T-0.1513*T**2+3.1287e-5*T**3)/1000.0
def psat(T): return 1e5*10**(5.379683127-2089.088654/(T-55.21793172))
def intg(f,T):
    x=np.linspace(T0,T,2001); y=f(x); return np.trapezoid(y,x)
def lnK(dG0,dH0,dCp,T):
    dH=dH0+intg(dCp,T); dS=(dH0-dG0)/T0+intg(lambda x:dCp(x)/x,T)
    return -(dH-T*dS)/(R*T)-np.log(psat(T)/P0)
def r2(T): return lnK(-103.30e3+189.62e3, -206.70e3+331.64e3, lambda x:cpMEAig(x)-210.22, T)
def r3(T,cpH=0.0): return lnK(-103.30e3-586.77e3+492.99e3+237.129e3, -206.70e3-691.99e3+707.47e3+285.830e3,
                       lambda x:cpMEAig(x)+cpH-(-4.9781e-5)-75.291, T)
Ts=np.linspace(273.15,443.15,69)
for name,f in (("2 MEAH+ dissociation",r2),("3 carbamate reversion",r3)):
    y=np.array([f(t) for t in Ts]); A=np.c_[np.ones_like(Ts),1/Ts,np.log(Ts),Ts]
    c,*_=np.linalg.lstsq(A,y,rcond=None); res=A@c-y
    print(name,"coeffs",["%.6g"%v for v in c],"max|res|=%.2e"%abs(res).max())
    for t in (298.15,313.15,393.15): print("  T=%.2f lnK=%.4f log10K=%.4f"%(t,f(t),f(t)/np.log(10)))
aus6=lambda T:2.1211-8189.38/T-0.007484*T; aus7=lambda T:2.8898-3635.09/T
for t in (298.15,313.15,393.15):
    print("Austgen 6a %.2f lnK=%.4f  7a lnK=%.4f ; r3 with Cp_HCO3=-84: %.4f"%(t,aus6(t),aus7(t),r3(t,-84.0)))
