/*---------------------------------------------------------------------------*\
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  SaltSolutionTables --- the properties of an aqueous salt solution from a
  Patek-Klomfar formulation record (src/thermo/electrolyte/PatekLiBr.{H,cpp};
  first record: LiBr-water, Int. J. Refrig. 29 (2006) 566).  The record is
  data/standards/parameters/PatekLiBr/<formulation>.dat; the pure-water
  vapour pressure is components/water.dat `vaporPressure`.  Three modes,
  exactly ONE per op:

      {
          name   one;
          type   saltSolutionTables;
          formulation LiBr-water;
          point  { T 320 K; w 0.55; }           // p, rho, cp, h, s and the
          output { file point.csv; }            //   margin to crystallisation
      }                                         //   [output optional]
      {
          name   isosteres;
          type   saltSolutionTables;
          formulation LiBr-water;
          isosteres { w (0.45 0.55 0.60); from 280 K; to 450 K; n 18; }
          output { file isosteres.csv; }        // one row per (w, T)
      }
      {
          name   line;
          type   saltSolutionTables;
          formulation LiBr-water;
          crystallisation { }
          output { file crystallisation.csv; }  // the measured points, with p
      }                                         //   at each one in the window

  A point beyond the crystallisation line, outside the window, or beyond the
  last measured crystallisation point is REFUSED by the model, the margin in
  K in the sentence.  In `isosteres` such a row is NOT evaluated: the CSV
  writes its status word (`crystallises`, `noLine`, `outsideWindow`) and,
  for `crystallises`, its (negative) margin; the run prints the refusal
  sentence for the first one of each isostere and counts them
  (`n_refused`).  An evaluated row carries its margin to crystallisation in
  K (`margin_K`) and whether it is a lower bound (`marginAtLeast`, 1 when w
  is below the first measured point).

  Units: the CSVs are canonical SI per kg of solution (p [Pa], rho [kg/m3],
  cp [J/(kg K)], h [J/kg], s [J/(kg K)]); the published tables and the
  diagnostics speak kPa and kJ.  h and s are on the formulation's datum
  (IAPWS-95: liquid water at the triple point has u = 0, s = 0), not the
  engine's element datum.  Every run announces the citation and the worst
  deviation of the paper's check values (Table 9), held at load.
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class SaltSolutionTables : public PropertyOperation
{
public:
    const std::string& type() const override { static const std::string t = "saltSolutionTables"; return t; }
    int run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity) override;
    std::map<std::string, scalar> diagnostics() const override { return diag_; }
    std::string diagnosticUnit(const std::string& key) const override;
    std::vector<PublishedTable> publishedTables() const override { return tables_; }
    std::string defaultViews(const std::string& opName) const override;

private:
    std::map<std::string, scalar> diag_;
    std::vector<PublishedTable> tables_;
    std::string mode_;
};

} // namespace Choupo
