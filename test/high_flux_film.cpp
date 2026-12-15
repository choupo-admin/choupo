// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
// C715 E4b: the high-flux film (src/unitOperations/separation/packed/HighFluxFilm.H),
// standalone: g++ -std=c++17 -Wall -Wextra -Wpedantic -I src test/high_flux_film.cpp
//
//  A  Xi's low-flux limit: Xi(Phi) against its series 1 - Phi/2 + Phi^2/12 - Phi^4/720
//     to round-off for |Phi| <= 1e-3, and Xi(0) = 1 exactly.
//  B  the large-flux value: one species through a stagnant carrier, y_I 0.95, y_b 0.30
//     (Phi = ln(0.70/0.05) = 2.639): the film's flux with N_t from Taylor & Kooijman
//     eq 3.82 returns N_t (the bootstrap is consistent) to round-off, and Xi is the
//     closed form y_cI / y_c,logmean.
//  C  the frozen stagnant factor F: for one species it IS 1/(1-y)_logmean; against the
//     linearised drift 1/(1 - ytilde) of design 2.3 it differs by O(dy^2), and at
//     dy = 1e-8 by round-off (the low-flux limit of the default path).
//  D  Ackermann: Treybal 1980 Illustration 3.7 (pp. 80-81): N_A 2.45e-4 kmol/(m2 s) of
//     water toward the interface, h 32.3 W/(m2 K), Cp 1880 J/(kg K), M 18.02, 66 -> 42.2 C:
//     printed q_s 875 W/m2 corrected, 770 uncorrected; Xi(Phi_H -> 0) = 1.
#include "unitOperations/separation/packed/HighFluxFilm.H"

#include <cmath>
#include <algorithm>
#include <cstdio>
#include <initializer_list>

using namespace Choupo::packed::highFlux;

static int fails = 0;
static void check(bool ok, const char* what, double got, double want)
{
    std::printf("%s %-58s got %.17g want %.17g\n", ok ? "PASS" : "FAIL", what, got, want);
    if (!ok) ++fails;
}

int main()
{
    // A
    check(xi(0.0) == 1.0, "A Xi(0) = 1 exactly", xi(0.0), 1.0);
    double worst = 0.0;
    for (double p : {1e-3, -1e-3, 1e-5, -1e-5, 1e-7, -1e-7, 1e-9, -1e-9, 1e-12})
    {
        const double ser = 1.0 - p/2.0 + p*p/12.0 - p*p*p*p/720.0;
        worst = std::max(worst, std::fabs(xi(p) - ser));
    }
    check(worst < 4.0e-16, "A |Xi - series| for |Phi| <= 1e-3 (round-off)", worst, 0.0);

    // B
    {
        const double ck = 2.0e-3, yI = 0.95, yb = 0.30;
        const double Nt = ck*std::log((1.0 - yb)/(1.0 - yI));            // eq 3.82
        const double N1 = flux(ck, yI, yb, Nt);
        check(std::fabs(N1/Nt - 1.0) < 1e-15, "B N_1(film, N_t eq 3.82) / N_t", N1/Nt, 1.0);
        const double ycI = 1.0 - yI, ycb = 1.0 - yb;
        const double lm = (ycb - ycI)/std::log(ycb/ycI);
        check(std::fabs(xi(Nt/ck) - ycI/lm) < 1e-15, "B Xi(2.639) = y_cI / y_c,lm", xi(Nt/ck), ycI/lm);
        std::printf("INFO B Phi %.6f Xi %.6f N_t/(ck (yI-yb)) %.6f linear drift %.6f\n",
                    Nt/ck, xi(Nt/ck), Nt/(ck*(yI - yb)), linearDrift(yI, yb));
    }

    // C
    {
        const double yI = 0.62, yb = 0.41;
        const double F = stagnantFactor(yI, yb, yI, yb);
        const double lm = ((1 - yb) - (1 - yI))/std::log((1 - yb)/(1 - yI));
        check(std::fabs(F*lm - 1.0) < 1e-15, "C F(one species) = 1/(1-y)_lm", F, 1.0/lm);
        double prev = 0.0;
        for (double dy : {1e-2, 1e-3, 1e-4})
        {
            const double y = 0.2;
            const double r = stagnantFactor(y + dy, y - dy, y + dy, y - dy)/linearDrift(y + dy, y - dy) - 1.0;
            std::printf("INFO C dy %.0e  F/drift - 1 = %.3e\n", dy, r);
            if (prev != 0.0) check(std::fabs(prev/r - 100.0) < 1.0, "C F/drift - 1 is O(dy^2)", prev/r, 100.0);
            prev = r;
        }
        const double y = 0.2, dy = 1e-8;
        const double r = stagnantFactor(y + dy, y - dy, y + dy, y - dy)/linearDrift(y + dy, y - dy) - 1.0;
        check(std::fabs(r) < 4e-16, "C F = drift at dy 1e-8 (round-off)", r, 0.0);
        check(stagnantFactor(0.3, 0.3, 0.3, 0.3) == 1.0/0.7, "C F at zero driving force = 1/(1-y)",
              stagnantFactor(0.3, 0.3, 0.3, 0.3), 1.0/0.7);
        check(std::isnan(stagnantFactor(1.0, 0.5, 1.0, 0.5)), "C no carrier at the interface: NaN (refused)", 0, 0);
    }

    // D
    {
        const double h = 32.3, NA = 2.45e-4*1000.0, M = 18.02e-3, cp = 1880.0, dT = 66.0 - 42.2;
        const double phiToward = NA*M*cp/h;                 // Treybal's sign: toward the interface
        const double qs = h*xi(-phiToward)*dT;              // ours: positive from the interface
        check(std::fabs(qs/875.0 - 1.0) < 5e-3, "D Treybal Ill. 3.7 q_s (printed 875 W/m2, 3 digits)", qs, 875.0);
        check(std::fabs(h*dT/770.0 - 1.0) < 5e-3, "D uncorrected h dT (printed 770 W/m2)", h*dT, 770.0);
        check(std::fabs(xi(1e-10) - 1.0) < 1e-10, "D Ackermann's limit Xi(Phi_H -> 0)", xi(1e-10), 1.0);
        check(std::fabs(xi(-50.0) - 50.0) < 1e-12, "D strong flux toward: Xi -> -Phi", xi(-50.0), 50.0);
        check(xi(800.0) >= 0.0 && xi(800.0) < 1e-300, "D strong flux away: Xi -> 0", xi(800.0), 0.0);
    }
    std::printf(fails ? "HIGH_FLUX_FILM_FAIL %d\n" : "HIGH_FLUX_FILM_OK\n", fails);
    return fails ? 1 : 0;
}
