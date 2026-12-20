/*---------------------------------------------------------------------------*\
  Choupo -- the parts of a distillation column (C589 slice 2)
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later

  WHAT IT IS.  A column is ONE unit of the flowsheet and, in the plant,
  several pieces of equipment: the tower (`shell`), a condenser, a reflux drum
  or a decanter, a reboiler.  This record is the column's own statement of
  WHICH pieces its model implies, in physical order, and of the named streams
  that run between them INSIDE the node (`overhead`, `condensate`, `reflux`).
  The solver writes it, where the numbers are; the sizer and the layout READ
  it, so that "what is on top of this column" has ONE home.

  WHAT IT IS NOT.  Not a flowsheet stream: the internal streams are kept out
  of `result.streams`, `0/`, `converged/` and the stream table (one pipe, one
  row; a restart reads the stage profile only).  Not re-flashed: every state
  is the one the column solved, and no reader may price it again on another
  package.  A product is never copied; a part's `out` names it by role
  (`product:distillate`, `product:bottoms`) and the flowsheet resolves the
  role to a stream name.

  The tag of a part is the sizer's `EquipmentSizing::equipmentTag` of the item
  that realises it, so the item id (`<unit>/<tag>`) is unchanged.  A part the
  sizer cannot build (the decanter vessel) is still a part: the sizer refuses
  it by name and the layout walks upstream to the part that is placed.

  THE BOTTOM (C589 slice 3a).  The reboiler part takes `sumpLiquid` (the
  liquid leaving the bottom tray of the column, read from the stage below the
  reboiler stage) and gives `boilup` (the vapour back to the column) and the
  bottoms product, named by role.  The reboiler's own envelope closes in mass
  (sumpLiquid = boilup + bottoms).  A column with a feed or a draw ON the
  reboiler stage, or a model that has no sump liquid of its own (the
  total-reflux march), publishes no bottom streams: refused by omission, never
  invented.
\*---------------------------------------------------------------------------*/
#pragma once

#include <map>
#include <optional>
#include <string>
#include <vector>

#include "core/Types.H"
#include "streams/ProcessStream.H"

namespace Choupo
{

struct ColumnPart
{
    std::string kind;       // shell | condenser | refluxDrum | decanter | reboiler | stageExchanger
    std::string tag;        // == EquipmentSizing::equipmentTag of the item
    std::string variant;    // condenser: total | partial | decanter; else ""
    //  Names in ColumnParts::streams, or `product:<role>` for a flowsheet
    //  product (never copied here).
    std::vector<std::string> in, out;
    std::string dutyKpi;    // "Q_condenser_kW", "Q_reboiler_kW", or ""
    //  C1011: A DUTY THE CASE NAMED.  Set only on a part whose duty the static table of
    //  EnergyItems.H cannot know (`Q_<name>_kW`): the KPI of the temperature the heat crosses
    //  at.  Non-empty is what makes the part a named duty (`reporting::namedHeatDuties`).
    std::string tempKpi;
    int         stage = 0;  // the stage it sits on (1 = top); 0 = not a stage's
};

//  The decanter's return heater: the two returned layers leave at two
//  temperatures, which a ProcessStream (one T) cannot carry.  Its own record;
//  the Q is the column's `Q_refluxHeater_kW`.  Never flashed across a model
//  boundary.
struct ColumnReturnHeater
{
    scalar  F       = 0.0;      // returned flow            [kmol/s]
    scalar  aW      = 1.0;      // share that is the whole layer
    scalar  T_whole = 0.0, T_split = 0.0;       // [K]
    sVector x_whole, x_split;
    scalar  Q_kW    = 0.0;
};

struct ColumnParts
{
    std::vector<ColumnPart>              parts;      // physical order, top to bottom
    std::map<std::string, ProcessStream> streams;    // INTERNAL streams only
    std::optional<ColumnReturnHeater>    returnHeater;
    //  The reboiler's own energy envelope on the solver's traffic,
    //  H(boilup) + H(bottoms) - H(sumpLiquid) [kW], where the model path
    //  computed it (the same number as KPI `Q_reboiler_ownEnvelope_kW`).
    std::optional<scalar>                reboilerEnvelope_kW;
    //  A column at total reflux draws no product: its graph names none.
    bool                                 atTotalReflux = false;

    //  The graph a condenser variant implies; ONE function, called once by
    //  the column for every model path.  `variant`: total | partial |
    //  decanter.  `drum`: a total or partial condenser feeds a reflux drum.
    //  `noProducts`: a column at total reflux draws nothing (no distillate, no
    //  bottoms), so no part names a product.
    static ColumnParts graph(const std::string& variant, bool noProducts = false);

    const ColumnPart* byKind(const std::string& kind) const;
    const ColumnPart* byTag(const std::string& tag) const;
    //  The part whose `out` lists `product:<role>`, or null.
    const ColumnPart* ownerOfProduct(const std::string& role) const;
    //  The tags a product's port may sit on, nearest first: the owner, then
    //  every part upstream of it (the part producing one of its `in`).
    std::vector<std::string> portChain(const std::string& role) const;
};

//  THE NUMBERS THE TOP OF A COLUMN SOLVED, handed over by the model path that
//  has them (kmol/s, K, Pa).  Plain data: the helper below turns them into the
//  internal streams, so no model path writes a stream by hand.
struct ColumnTopStates
{
    std::string variant;                    // total | partial | decanter
    scalar  P = 0.0;                        // [Pa]
    scalar  D = 0.0, R = 0.0;               // distillate flow, reflux ratio
    scalar  refluxF = -1.0;                 // >= 0: the reflux flow itself (total reflux: D = 0)
    sVector xD;                             // the distillate's / overhead's composition
    //  total and decanter: the overhead is V[0] at y_1 = xD and T[0]
    scalar  Vtop = 0.0, T1 = 0.0;
    scalar  Tcond = 0.0;                    // total: where the condensate leaves
    //  partial: stage 1 IS the condenser (at T1); the vapour comes from stage 2
    scalar  Vin = 0.0, T2 = 0.0, L1 = 0.0;
    sVector y2, x1;
    //  decanter
    scalar  decC = 0.0, Tdec = 0.0, wOrg = 1.0;
    bool    split = false;
    sVector xOrg, xReflux;
    bool    hasReturn = false;
    scalar  aW = 1.0, TWhole = 0.0, TSplit = 0.0, Q_heater_kW = 0.0;
    sVector xW, xS;                         // the whole layer, the other layer
};

//  THE NUMBERS THE BOTTOM SOLVED (kmol/s, K, Pa): the liquid from the tray above
//  the reboiler stage, and the vapour leaving the reboiler stage.
struct ColumnBottomStates
{
    //  C765: the sump liquid leaves the bottom tray (index N-2) at ITS pressure, the boilup the
    //  reboiler (index N-1) at its own; one number each, equal on a uniform column.
    scalar  Psump = 0.0;                    // sumpLiquid: P[N-2]
    scalar  Pboil = 0.0;                    // boilup:     P[N-1]
    scalar  Lsump = 0.0, Tsump = 0.0;       // sumpLiquid: L[N-2], T[N-2]
    sVector xsump;                          //   x[N-2]
    scalar  Vb = 0.0, Tb = 0.0;             // boilup: V[N-1], T[N-1]
    sVector yb;                             //   y_N
    std::optional<scalar> Q_env_kW;
};

//  Fills `parts.streams` with `sumpLiquid` and `boilup` (and the envelope).
void publishColumnBottom(ColumnParts& parts, const ColumnBottomStates& b);

//  Fills `parts.streams` with `overhead`, `condensate`, `reflux` (and the
//  return heater's record) from `top`.  States as solved; no enthalpy, no
//  flash.
void publishColumnTop(ColumnParts& parts, const ColumnTopStates& top);

} // namespace Choupo
