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
-------------------------------------------------------------------------------
Function
    Choupo::solver::certifyPresentLiquidStability

Description
    (implementation; see PresentComponentsCertificate.H)
    The stability certificate on the PRESENT components only (C655).
    certifyLiquidStability refuses a feed with a component at z <= 0, but a
    published liquid of a many-component case often has one (a component the
    feed never carried).  That is no loss: a trial composition holding an
    absent component has a tangent-plane distance of +infinity (its
    h_i = ln(z_i gamma_i) is -infinity), so the proof on the reduced simplex
    of the present components IS the proof on the full one.

    The adaptor wraps the model: the reduced vector is padded with zeros to
    the full length, the model's own gamma and interval enclosure of ln gamma
    are evaluated there, and the present components' entries are returned.
    The model is never copied or changed.  A model that cannot enclose its
    ln gamma answers NOT CERTIFIABLE with its own reason, as before.

\*---------------------------------------------------------------------------*/

#include "solver/PresentComponentsCertificate.H"

#include <string>
#include <vector>

namespace Choupo::solver {

namespace {

//  The model restricted to the present components: pads with zeros, asks the
//  full model, returns the present entries.
class ReducedActivityModel : public ActivityModel
{
public:
    ReducedActivityModel(const ActivityModel& full, std::vector<std::size_t> present)
    : full_(full), present_(std::move(present)), name_(full.modelName()) {}

    std::size_t n() const override { return present_.size(); }

    sVector gamma(scalar T, const sVector& x) const override
    {
        const sVector g = full_.gamma(T, pad(x));
        sVector r(present_.size());
        for (std::size_t k = 0; k < present_.size(); ++k) r[k] = g[present_[k]];
        return r;
    }

    const std::string& modelName() const override { return name_; }

    std::string notCertifiableReason() const override
    {
        return full_.notCertifiableReason();
    }

    void lnGammaInterval(scalar T, const std::vector<Interval>& x,
                         std::vector<Interval>& lnGamma,
                         std::vector<Interval>& excessPart) const override
    {
        std::vector<Interval> xf(full_.n(), Interval(0.0));
        for (std::size_t k = 0; k < present_.size(); ++k) xf[present_[k]] = x[k];
        std::vector<Interval> lg, ex;
        full_.lnGammaInterval(T, xf, lg, ex);
        lnGamma.resize(present_.size());
        excessPart.resize(present_.size());
        for (std::size_t k = 0; k < present_.size(); ++k)
        {
            lnGamma[k]    = lg[present_[k]];
            excessPart[k] = ex[present_[k]];
        }
    }

private:
    sVector pad(const sVector& x) const
    {
        sVector xf(full_.n(), 0.0);
        for (std::size_t k = 0; k < present_.size(); ++k) xf[present_[k]] = x[k];
        return xf;
    }

    const ActivityModel& full_;
    std::vector<std::size_t> present_;
    std::string name_;
};

} // namespace

StabilityCertificate certifyPresentLiquidStability(
    const ActivityModel& model, scalar T, scalar P, const sVector& x,
    const StabilityCertificateOptions& opt)
{
    std::vector<std::size_t> present;
    sVector zr;
    scalar sum = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i)
        if (x[i] > 0.0) { present.push_back(i); zr.push_back(x[i]); sum += x[i]; }
    if (x.size() != model.n() || present.size() < 2 || !(sum > 0.0))
    {
        StabilityCertificate r;
        r.model = model.modelName();
        r.T = T; r.P = P; r.eps = opt.eps; r.boxBudget = opt.maxBoxes;
        r.verdict = StabilityVerdict::NotCertifiable;
        r.reason = x.size() != model.n()
            ? "the liquid has " + std::to_string(x.size())
              + " components and the activity model " + std::to_string(model.n())
            : "fewer than two components are present in the liquid:"
              " a single component has no composition to test";
        return r;
    }
    for (auto& v : zr) v /= sum;
    if (present.size() == x.size()) return certifyLiquidStability(model, T, P, zr, opt);
    const ReducedActivityModel reduced(model, present);
    StabilityCertificate c = certifyLiquidStability(reduced, T, P, zr, opt);
    //  The point of an UNSTABLE verdict is on the reduced simplex: put it back
    //  on the full component list (absent components at zero).
    if (!c.point.empty())
    {
        sVector full(x.size(), 0.0);
        for (std::size_t k = 0; k < present.size(); ++k) full[present[k]] = c.point[k];
        c.point = full;
    }
    return c;
}

} // namespace Choupo::solver
