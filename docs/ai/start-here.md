# Choupo: how a case is built, and where each part is documented

This page is reference documentation for the open-source process simulator Choupo
(GPL-3.0-or-later, https://choupo.org).  It describes what a Choupo case contains, which file
documents what, and the workflow in which cases are usually built.  Every file is given as a full
address.  The sentence a user pastes into a chat assistant is [`prompts.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/prompts.md).

## What Choupo is

Choupo is a glass-box process simulator: every equation, iteration and property value is visible in
the source and the output.  A **case** is a folder of plain-text dictionaries: `system/controlDict`,
`system/flowsheetDict` (topology only: units and the streams joining them), `constant/thermoPhysPropDict`
(components and thermodynamic models), and `0/<stream>` (the state of each feed, fixed by two
variables).  The engine computes the numbers (duties, diameters, areas, compositions); a case states
choices.  A case runs in the browser at https://www.choupo.org/app (File, Open Case from AI answer…
or from .zip…, then Run).

## Bundles: one file per domain

Each bundle is one generated file holding the case contract, the domain's pack, the exact dictionary
keys of its units and one minimal shipped case that runs.  The contract comes first.

| Domain | Bundle |
|---|---|
| flowsheet: feeds, units, flashes, columns, reactors, heat and pressure | [`core-flowsheet`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/core-flowsheet.md) |
| salts in water, speciation, precipitation, crystallisers, filters | [`electrolytes-solids`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/electrolytes-solids.md) |
| a missing component or pair, a fit to measured data, properties | [`properties-fit`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/properties-fit.md) |
| sizing, costing and economics of a case that runs | [`design-cost`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/design-cost.md) |

## Reference files

| Subject | File |
|---|---|
| the contract of a case (reply format, grammar, thermodynamics, units, running) | [`brief.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/brief.md) |
| "does Choupo do X?": one line per concept | [`capabilities.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities.md); sections [`heat-pressure`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/heat-pressure.md), [`numerics-control`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/numerics-control.md), [`pharma-plant`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/pharma-plant.md), [`plant-design`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/plant-design.md), [`properties`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/properties.md), [`properties-models`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/properties-models.md), [`reactions`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/reactions.md), [`separations`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/capabilities/separations.md) |
| components and binary pairs (an index of the family files) | [`catalogue.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/catalogue.md) |
| the exact name, key, unit and `model` word of every unit and property operation | [`registry-reference.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/registry-reference.md) (an index of its parts) |
| packs (keys, degrees of freedom, refusals, a minimal example) | [`heat`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/heat.md), [`electrolytes`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/electrolytes.md), [`membranes`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/membranes.md), [`solids`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/solids.md), [`drivers`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/drivers.md), [`transient`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/transient.md), [`props`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/props.md), [`recycles`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/recycles.md), [`reactors`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/reactors.md), [`separations`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/separations.md), [`pressure`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/pressure.md), [`layout`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/layout.md), [`batch-plant`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/batch-plant.md), [`pharmaceutical`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/pharmaceutical.md), [`properties`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/properties.md), [`design-cost`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/packs/design-cost.md) |
| optimising a process, fitting a kinetic, isotherm or membrane law to data | [`optimise-and-fit.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/optimise-and-fit.md) |
| comparing a model with measured data | [`validating-against-data.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/validating-against-data.md) |
| tray-column design | [`column-design.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/column-design.md) |
| learning a method (EduTools, opened in the app or at https://www.choupo.org/edutools/) | [`edutools.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/edutools.md) |
| the first run of a checkout | [`first-run.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/first-run.md) |
| this page, the brief and the capability index in one file | [`start-bundle.md`](https://github.com/choupo-admin/choupo/blob/main/docs/ai/start-bundle.md) |

The same files are served at `https://www.choupo.org/llm/<path>`, each with a Copy button at
https://www.choupo.org/llm/.  A shipped tutorial case is at
`https://github.com/choupo-admin/choupo/blob/main/tutorials/<case>/system/<file>`; a tutorial is a
worked check of a model, not a template.

## Inputs a case needs

1. the product and the route to it (reaction, separation), or the existing process;
2. the rate (kg/h, t/year) and the purity or specification;
3. the feed: composition, temperature, pressure;
4. measured data, if any (equilibrium points, kinetics, a paper, a plant sheet): measured data
   outranks any estimate;
5. the purpose (class exercise, design project, research), which sets how much approximation is acceptable.

A fit, a property or a diagram needs only the items that apply.

## Workflow

A case is usually built in stages, each ending at a point where the user inspects the result:

| Stage | Delivered | Ends when |
|---|---|---|
| 0. Proposal | route, units, thermodynamic model and why, every approximation by name (a missing pair estimated by UNIFAC, a unit that is only balanced, a compound replaced by a neighbour); components and pairs are looked up in the catalogue | the user accepts it |
| 1. Balances | `DESIGN.md` and the smallest flowsheet that closes mass and energy | the user opens it in the app and runs it |
| 2. The run | repairs read from the Streams table, the balance closures and any refusal (`brief.md` section 10) | the balances close and the numbers are accepted |
| 2b. Sensitivity | one or two sweeps that would change a decision (pack `drivers`), offered not imposed | the user reads the curve |
| 3. Equipment design | one item at a time: the options Choupo computes, the choice written with its reason (pack `design-cost` section 1b) | after each item |

Optimisation and fitting follow `optimise-and-fit.md`; property exploration is one operation of
pack `props` at a time.

Conventions that make a case run on the first attempt: a SIMPLE flowsheet with well-posed
specifications (a column specified by a product purity or a balance-set rate, never by two numbers the
balance ties together); choices are written and numbers computed (a column diameter, an exchanger
area or a duty is a result); a key, unit type, component name, parameter value or source that the
documents above do not list does not exist in Choupo; a case folder edited from the app holds the
user's values.
