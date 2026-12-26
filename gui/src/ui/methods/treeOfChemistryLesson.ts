/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  The tree of chemistry, as DATA (commission C191 A; handbook chapter, C535).
  The chapter states what is computed from the records in
  data/standards/routes/ and nothing else; its single engine run is the
  conversion reactor of the witness tutorials/steady/reactors/
  screen01_methanol_routes, which evaluates the stoichiometry of the CO2
  hydrogenation route that the records also state.

  WHERE THE CITATIONS GO.  Most statements describe DATA, so the authority
  is a record and a route name: the Hock cleavage is `hockCleavage` in
  routes/olefins.dat, the cracker slate is `naphthaSteamCracking` in
  routes/feedstocks.dat, methanol from CO2 is `CO2toMethanol` in
  routes/transition.dat.  The atomic weights are src/thermo/AtomicWeights.cpp,
  which the reader parses (src/case/chemistryGraph.ts); the stoichiometric
  arithmetic is src/case/chemistryGraphMath.ts.  No worked number is typed in
  this file: the chapter computes each from the records, and
  tests/treeOfChemistry.test.ts holds each to hand arithmetic.

  EVERY YIELD BAND IN THE RECORDS IS THE CURATOR'S ESTIMATE (`origin
  assumed`, each with its reason); the last section says what that means.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const TREE_OPENING =
  "The commodity chemicals form one directed graph. A node is a substance; an edge is a named production route "
  + "with a balanced equation, a yield band and a citation. Following the edges backwards from a product leads to one or more "
  + "of eleven roots, or to a feedstock that no route makes: seven organic (ethylene, propylene, the C4 olefins, benzene, toluene, the xylenes, and synthesis "
  + "gas with methanol as its first derivative) and four inorganic (ammonia, sulfuric acid, chlorine with caustic soda, "
  + "and the nitric and phosphoric acids). The mass of an input per kilogram of product is the stoichiometric floor "
  + "\\(b\\) divided by the yield \\(y\\); along a chain the ratios multiply; a co-product forms in the ratio of the "
  + "equation; and the hydrogen needed to build a carbon chain is counted per carbon atom, \\(\\eta_\\mathrm{H}\\). "
  + "The stoichiometry is checked atom by atom, and the yield bands are the curator's estimates, marked as such. "
  + "The one engine run of the chapter evaluates the stoichiometry of methanol from carbon dioxide in a conversion reactor.";

export const TREE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Roots and routes",
    body: "A substance is a node of the graph. A route is an edge: it consumes named inputs, makes one target and "
      + "possibly forced co-products, and carries its stoichiometry, a yield band on a named basis element, an era "
      + "(incumbent or transition), the Choupo cases that simulate it (where one exists) and its provenance. "
      + "A root is a substance, or a small set of substances, from which most of the graph is reached; the eleven roots "
      + "of the records group the organic chemicals by their carbon skeleton and the inorganic ones by their "
      + "element. The graph is read in three ways: backwards from a product to its roots (depth), forwards from a "
      + "root to everything reachable from it (dependants), and root by root, the incumbent routes beside the "
      + "transition routes (replacement). Production volumes are carried only for the five figures the IEA publishes, "
      + "each with its source. The chapter on {@operating-window|operating windows} asks at which temperature and pressure six of these routes can run.",
    note: "In the engine. The graph is data, not a unit operation: it is read from data/standards/routes/ by "
      + "src/case/chemistryGraph.ts, and every substance takes its molar mass from its component record or, for a "
      + "substance without a record, from its formula and the atomic-weight table of src/thermo/AtomicWeights.cpp.",
  },
  {
    n: 2,
    title: "Atom balance of a route",
    body: "An edge is a chemical equation, balanced atom by atom. With a negative {@stoichiometric-coefficient|stoichiometric number} for a reactant "
      + "and a positive one for a product, the balance states that each element is conserved over one pass of the "
      + "reaction as written. The target of a route is the substance it is built to make; every other substance on its "
      + "right-hand side is a forced co-product, derived from the equation and listed in no record. An equation "
      + "whose balance fails would transfer its error to every mass computed from it, so the balance is the first test "
      + "applied to a record.",
    formula: String.raw`\sum_{i}\nu_i\,n_{e,i}=0\qquad\text{for every element } e`,
    where: [
      { sym: "\\nu_i", means: "stoichiometric number of species i in the route: negative for a reactant, positive for a product" },
      { sym: "n_{e,i}", means: "atoms of element e in one molecule (or repeat unit) of species i" },
      { sym: "e", means: "an element, summed over separately" },
      { sym: "i", means: "index over the species of the route" },
    ],
    derivation: [
      { step: "One pass of the reaction as written changes species i by \\(\\nu_i\\) moles, and each mole of it carries as many atoms of element e as one molecule holds." },
      { step: "Atoms of an element are neither made nor destroyed, so the net change in atoms of e over all species is zero.",
        eq: String.raw`\sum_i \nu_i\,n_{e,i}=0` },
    ],
    note: "In the engine. conversionReactor (src/unitOperations/reactor/ConversionReactor.cpp) computes the outlet "
      + "as \\(n_{i}^{\\mathrm{out}}=n_{i}^{\\mathrm{in}}+\\nu_i\\,\\xi\\) from the reaction of constant/reactions, so its outlet "
      + "conserves each element exactly when the reaction is balanced, which is what the sum above states.",
  },
  {
    n: 3,
    title: "Mass of each input per kilogram of product",
    body: "From the equation, one mole of target consumes \\(|\\nu_i|/\\nu_t\\) moles of input \\(i\\). Multiplied by the "
      + "molar masses, this is the stoichiometric floor \\(b_i\\), a fixed number for the route in kilograms of input per "
      + "kilogram of target. A plant needs more, because part of the feed leaves as other products. The yield \\(y\\), the "
      + "fraction of a named basis element of the feed that ends in the target, raises the need to \\(b_i/y\\). The records "
      + "give \\(y\\) as a band, so the answer is a band, and a larger yield gives a smaller need, so the ends of the band "
      + "exchange. Applying one yield to every input is exact for an input that carries the basis element; for one "
      + "that does not (chlorine in a chlorination, oxygen in an oxidation) it supposes that input is lost in the same "
      + "proportion as the basis element, so its band is the basis element's. For a separation the feed per kilogram is "
      + "\\(1/y\\) on a mass basis, and for a process yield (a cracker's slate) it is \\(1/s_t\\), where \\(s_t\\) is the "
      + "target's share of the slate.",
    formula: String.raw`m_i=\frac{|\nu_i|\,M_i}{\nu_t\,M_t\,y}\qquad m_i\in\Big[\frac{b_i}{y_\mathrm{hi}},\ \frac{b_i}{y_\mathrm{lo}}\Big]`,
    where: [
      { sym: "m_i", means: "mass of input i consumed per kilogram of the route's target", unit: "kg/kg" },
      { sym: "\\nu_i", means: "stoichiometric number of input i (negative; its magnitude is used)" },
      { sym: "M_i", means: "molar mass of input i, read from its component record", unit: "kg/kmol" },
      { sym: "\\nu_t", means: "stoichiometric number of the target (positive)" },
      { sym: "M_t", means: "molar mass of the target", unit: "kg/kmol" },
      { sym: "y", means: "the route's yield: the fraction of the basis element in the feed that ends in the target, above 0 and at most 1" },
      { sym: "b_i", means: "the stoichiometric floor: the mass of input i per kilogram of target at y = 1", unit: "kg/kg" },
      { sym: "y_\\mathrm{lo}", means: "the lower end of the curator's yield band" },
      { sym: "y_\\mathrm{hi}", means: "the upper end of the curator's yield band" },
    ],
    derivation: [
      { step: "Moles of input i per mole of target, at the stoichiometry:",
        eq: String.raw`\frac{|\nu_i|}{\nu_t}` },
      { step: "Converted to kilograms with the molar masses, this is the floor:",
        eq: String.raw`b_i=\frac{|\nu_i|\,M_i}{\nu_t\,M_t}` },
      { step: "Only the fraction y of the feed's basis element becomes target, so the feed needed is the floor divided by y:",
        eq: String.raw`m_i=\frac{b_i}{y}` },
      { step: "For y anywhere in its band, the least input is at the highest yield and the most at the lowest:",
        eq: String.raw`\frac{b_i}{y_\mathrm{hi}}\le m_i\le\frac{b_i}{y_\mathrm{lo}}` },
    ],
    note: "In the engine. conversionReactor takes a conversion \\(X\\) of the {@limiting-reactant|limiting reactant}, \\(\\xi=X\\,n_\\mathrm{lim}/|\\nu_\\mathrm{lim}|\\) "
      + "(src/unitOperations/reactor/ConversionReactor.cpp), and carries no yield: at \\(X=1\\) it evaluates the floor \\(b_i\\) "
      + "and nothing more. The division by \\(y\\) and the band are the chapter's arithmetic on the records "
      + "(src/case/chemistryGraphMath.ts). Validity. Reaction routes with a stated basis element; a separation or a slate "
      + "uses the other two forms above.",
  },
  {
    n: 4,
    title: "Chains of routes",
    body: "A product is rarely one route from its root. Poly(vinyl chloride) comes from vinyl chloride, which comes from "
      + "dichloroethane, which comes from ethylene and chlorine: three routes, three yields. The kilograms of raw "
      + "material per kilogram of product are the product of the per-route ratios, and the band of the answer is the "
      + "product of the bands, lower ends together and upper ends together; those ends are the extremes of the "
      + "assumption that every yield is at one end of its band at once. Where a substance has more than one route, one "
      + "is selected and the alternatives are listed; where two branches consume the same raw material their needs add. "
      + "The walk ends at a root member, or at a feedstock that no route of the graph makes, or on a loop, but only for "
      + "a substance already on the path to itself. A recycle through a co-product is not closed: in the balanced "
      + "vinyl chloride plant the hydrogen chloride from the cracker feeds the oxychlorination step, and the record "
      + "marks that route as a declared cycle; the walk expands hydrogen chloride through its own route and charges "
      + "fresh chlorine and hydrogen for hydrogen chloride the plant makes itself.",
    formula: String.raw`m_\mathrm{raw}=\sum_{\text{branches}}\ \prod_{k\in\text{path}}\frac{b_k}{y_k}`,
    where: [
      { sym: "m_\\mathrm{raw}", means: "kilograms of a raw material (a root member or feedstock) per kilogram of the selected product", unit: "kg/kg" },
      { sym: "b_k", means: "the stoichiometric floor of the raw material on route k, as in the previous section", unit: "kg/kg" },
      { sym: "y_k", means: "the yield band of route k" },
      { sym: "k", means: "index over the routes on one path from the product to the raw material" },
    ],
    derivation: [
      { step: "Route k makes one kilogram of its target from \\(b_k/y_k\\) kilograms of its input; that input is the target of the route behind it." },
      { step: "Consumption in series multiplies the ratios of the routes along the path, and branches that end in the same raw material add:",
        eq: String.raw`m_\mathrm{raw}=\sum_{\text{branches}}\ \prod_{k\in\text{path}}\frac{b_k}{y_k}` },
    ],
    note: "In the engine. A flowsheet of reactors in series evaluates the same product when its units are run in sequence; "
      + "the graph's walk (depthTree in src/case/chemistryGraphMath.ts) is the arithmetic without the flowsheet. "
      + "Validity. No recycle is closed, and yields are taken independent of one another.",
  },
  {
    n: 5,
    title: "Forced co-products",
    body: "The rest of a route's right-hand side is made whether the market wants it or not. The cumene route to phenol is "
      + "the standard case. The Hock cleavage of cumene hydroperoxide gives one mole of phenol and one mole of acetone "
      + "at any operating condition, so the acetone supply is set by the phenol demand. For a reaction the co-product "
      + "mass per kilogram of target follows the stoichiometry and does not depend on the yield band: the yield states "
      + "how much feed is lost to side products, not the ratio at which the pair forms. A steam cracker is the same "
      + "idea without an equation: its feed has no molecular formula, so the record states a slate, kilograms of each "
      + "product per kilogram of naphtha, and the co-products of ethylene per kilogram of ethylene are the ratios of "
      + "two slate shares, which are bands.",
    formula: String.raw`c_j=\frac{\nu_j\,M_j}{\nu_t\,M_t}\qquad c_j=\frac{s_j}{s_t}\ \text{(a slate)}`,
    where: [
      { sym: "c_j", means: "mass of co-product j forced per kilogram of the target", unit: "kg/kg" },
      { sym: "\\nu_j", means: "stoichiometric number of co-product j (positive)" },
      { sym: "M_j", means: "molar mass of co-product j", unit: "kg/kmol" },
      { sym: "\\nu_t", means: "stoichiometric number of the target (positive)" },
      { sym: "M_t", means: "molar mass of the target", unit: "kg/kmol" },
      { sym: "s_j", means: "mass of co-product j per kilogram of feed in the process-yield slate", unit: "kg/kg feed" },
      { sym: "s_t", means: "the same for the target", unit: "kg/kg feed" },
    ],
    derivation: [
      { step: "One pass of the reaction forms \\(\\nu_j\\) moles of co-product j and \\(\\nu_t\\) moles of target; in kilograms:",
        eq: String.raw`c_j=\frac{\nu_j\,M_j}{\nu_t\,M_t}` },
      { step: "Both numerators and denominators scale with the extent alone, so the ratio is independent of the yield and of the feed lost to side reactions." },
    ],
    note: "In the engine. A conversionReactor forms co-products in the ratio of the stoichiometric numbers at any "
      + "conversion (outlet \\(n_i^{\\mathrm{in}}+\\nu_i\\,\\xi\\)), which is the ratio above in moles. Validity. A forced co-product is "
      + "listed, never sold or credited.",
  },
  {
    n: 6,
    title: "Dependants of a root",
    body: "Run forwards from a root, the graph fans out: ethylene is the starting point of the polyethylene, the PVC, "
      + "the polystyrene, the polyester, the vinyl acetate and a large part of the oxygenates. The forward view lists "
      + "for a substance every route that consumes it, every substance reachable from it along the target arrows "
      + "(nearest first), and the leaves, the products that nothing else consumes. The count of dependants measures "
      + "how many plants share a feed; it is a map of dependence, not a forecast of demand, since the graph carries "
      + "production volumes only for the five figures the IEA publishes.",
    note: "In the engine. Not computed by the engine; the walk is the function downstream in "
      + "src/case/chemistryGraphMath.ts over the records. Validity. A substance is counted once, at its nearest depth.",
  },
  {
    n: 7,
    title: "Hydrogen per carbon atom",
    body: "Replacing a root means making the same molecule from other atoms. Fossil methanol is made from carbon monoxide "
      + "and hydrogen that came from methane; the transition route makes it from carbon dioxide and hydrogen that "
      + "came from electrolyzed water. The quantity common to every step of a carbon chain is the moles of H\\(_2\\) "
      + "the equation consumes for each carbon atom it builds in the target, \\(\\eta_\\mathrm{H}\\). It is derived from the "
      + "stoichiometry and never stored: CO\\(_2\\) to methanol takes three, CO\\(_2\\) to methane four, the reverse "
      + "water-gas shift one. A negative value means the step releases hydrogen (toluene from methanol), and a step "
      + "that carries no H\\(_2\\) term shows none, because its hydrogen entered upstream, inside the substance it consumes.",
    formula: String.raw`\eta_\mathrm{H}=\frac{-\nu_\mathrm{H2}}{\nu_t\,n_\mathrm{C}}`,
    where: [
      { sym: "\\eta_\\mathrm{H}", means: "moles of H2 consumed per carbon atom of the target", unit: "mol H₂ per mol C" },
      { sym: "\\nu_\\mathrm{H2}", means: "stoichiometric number of H2 in the route (negative when H2 is a reactant)" },
      { sym: "\\nu_t", means: "stoichiometric number of the target (positive)" },
      { sym: "n_\\mathrm{C}", means: "carbon atoms in one molecule of the target, from its formula in the component record" },
    ],
    derivation: [
      { step: "One pass of the reaction consumes \\(-\\nu_\\mathrm{H2}\\) moles of H2 and forms \\(\\nu_t\\) moles of target." },
      { step: "Each mole of target holds \\(n_\\mathrm{C}\\) moles of carbon atoms, so the carbon formed is \\(\\nu_t\\,n_\\mathrm{C}\\) and the ratio is:",
        eq: String.raw`\eta_\mathrm{H}=\frac{-\nu_\mathrm{H2}}{\nu_t\,n_\mathrm{C}}` },
    ],
    note: "In the engine. A conversionReactor on CO\\(_2\\) + 3 H\\(_2\\) (the witness of the example) consumes hydrogen and carbon dioxide "
      + "in the ratio of the stoichiometric numbers, so the engine's moles give \\(\\eta_\\mathrm{H}\\) directly. Validity. Defined "
      + "for a route with a stoichiometry and a carbon-bearing target.",
  },
  {
    n: 8,
    title: "Replacement of a root",
    body: "The Haber-Bosch edge, nitrogen plus three hydrogen to two ammonia, is written once in the records, because green "
      + "ammonia is the same reaction. What changes is the origin of the hydrogen: the water-gas shift behind a "
      + "methane reformer in the incumbent plant, water electrolysis in the transition one. The same holds for "
      + "methanol, for ethylene supplied by bio-ethanol or methanol-to-olefins, and for aromatics supplied by lignin. "
      + "Every edge downstream of a root is unchanged when the root is replaced; the transition acts on the root or "
      + "on its feeder. For each root the records are classified: a transition route builds the root itself, a "
      + "transition route yields it as a co-product, only a feeder is replaced, or no transition route is recorded. "
      + "Where a source states an energy intensity for a route, it is shown with the word that names its origin.",
    note: "In the engine. Classification by the era word of each record (replacement in src/case/chemistryGraphMath.ts). "
      + "Validity. A classification of records, not an assessment of cost or availability.",
  },
  {
    n: 9,
    title: "Families of routes",
    defines: [{ id: "reaction-family", name: "Reaction family", terms: ["reaction family", "reaction families"] }],
    body: "Must every new route be learned from nothing?  A kitchen makes many dishes with a few moves: boil, fry, bake.  Chemistry does the same.  A reaction family is the set of routes that make the same move.  "
      + "An oxidation brings oxygen in, a hydrogenation brings hydrogen in, and a dehydration sends water out.  The 168 routes of the tree fall into 28 families.\n\n"
      + "The family of a route already says three things.  It says what has to be fed beside the main raw material.  It says what leaves beside the product.  And it often says whether the reactor must be cooled or heated.  "
      + "The filter below draws one family on the whole tree and fades the rest.  Choosing a route in the list names its substances on the map.\n\n"
      + "The heat comes from the heats of formation, the heat of building each substance from its elements.  Add those of the products and subtract those of the reactants, as the formula says.  A negative sum is heat given off.  "
      + "The records allow this for 83 of the 140 routes that have an equation.  Some heats of formation are estimates from the groups of atoms in the molecule, and the list says so.  Each substance is in the state of its record at 25 °C.  Most are gases.  Sulfuric and nitric acid are liquids, and the sugars, the minerals and sulfur are solids.  "
      + "A heat below 44 kJ is called small here.  One mole of water gives off that much when it condenses, so a smaller heat can change its sign when water is liquid.\n\n"
      + "A family is a habit and not a law.  Two dehydrations show it: methanol to dimethyl ether gives off heat, and ethanol to ethylene takes it in.  Some routes also fit two families.  "
      + "Vinyl acetate takes up oxygen and is an ester.  Each route is counted once, under the step it is known by.",
    formula: String.raw`\Delta H = \frac{1}{\nu_t}\sum_i \nu_i\,\Delta H_{\mathrm{f},i}`,
    where: [
      { sym: "\\Delta H", means: "heat of the reaction at 298.15 K per mole of the target, negative when heat is given off", unit: "kJ/mol" },
      { sym: "\\nu_i", means: "stoichiometric number of species i: negative for a reactant, positive for a product" },
      { sym: "\\nu_t", means: "stoichiometric number of the target (positive)" },
      { sym: "\\Delta H_{\\mathrm{f},i}", means: "heat of formation of species i, from its component record; zero for an element", unit: "kJ/mol" },
    ],
    leadsTo: { tool: "operating-window", toolLabel: "Operating windows", stepTitle: "How much heat: beds, tubes and gauze",
      body: "That section shows how four reactors carry away the heat of a reaction, and why a hot bed stops short of full conversion." },
  },
  {
    n: 10,
    title: "Status of the numbers",
    body: "Every yield band and slate share in the records is the curator's estimate of the route as the standard "
      + "references describe it, marked with the origin word assumed and a stated reason. The stoichiometry is checked "
      + "atom by atom, and it fixes the floor \\(b\\) and the forced co-product ratio exactly; the band depends on the "
      + "estimates. The figures read from a source are the IEA production volumes and four ammonia intensities (three of "
      + "energy, one of direct CO\\(_2\\)), each with its location in the report. The masses of the chapter are therefore of the "
      + "right order and in the right ratios, and their bands state what is believed of a plant, not what a plant "
      + "measured. A route that has a Choupo case links to it; a route without one is labeled so.",
    note: "In the engine. The stoichiometric floor is the one quantity that an engine run reproduces (the engine example of the third section); the "
      + "bands have no engine counterpart. Validity. Bands are intervals of belief, not confidence intervals.",
  },
];

export const TREE_LIMITS: readonly LessonLimit[] = [
  { id: "bands", title: "Yield and slate bands",
    body: "All of the yield and slate bands are the curator's, marked assumed with a reason, and are drawn as bands for "
      + "that reason. The stoichiometric floor is the only part of a mass that is independent of them." },
  { id: "complete", title: "Coverage of the graph",
    body: "The records hold the commodity chains of a course on the chemical industry. Fischer-Tropsch beyond one "
      + "representative edge, specialty chemistry, the higher glycols, titanium dioxide, polyurethane as a polymer and "
      + "many other routes lie outside them, and a check on the records cannot see a route that is absent." },
  { id: "co-product-credit", title: "Co-product credit",
    body: "The mass of an input per kilogram of product counts only the route's own feed. The hydrogen chloride that a "
      + "vinyl chloride cracker releases and the oxychlorination step consumes is not netted against the chlorine, and "
      + "a forced co-product is listed, never sold or credited." },
  { id: "not-economics", title: "Prices, capacities and environmental inventory",
    body: "The graph carries no prices and no environmental inventory, and capacities only for the five IEA volumes. Which "
      + "route prevails is a question of economics and location, taken up in the chapter on screening routes to a "
      + "product and in the Choupo cases linked from the routes." },
  { id: "energy", title: "Energy and CO2 intensities",
    body: "Only some routes carry an energy figure, and of those only the four ammonia intensities are read from a source. "
      + "The others are the curator's, and the origin word is shown beside each." },
  { id: "family-heats", title: "Heats of the families",
    body: "A family shows the routes of this tree and no others, so what its members share is a count and not a proof.  The heats hold at 298.15 K and in the states of the records.  "
      + "In a plant many of these reactions run hot, or in a liquid.  A heat is left out where one heat of formation is not on record.  An estimated heat of formation can be wrong by several kilojoules, and it cannot tell one xylene from another, so the change of m-xylene into p-xylene reads zero." },
  { id: "citations", title: "Citation of the sources",
    body: "The text sources of the records (listed in the table of sources, with license and verification) are cited by "
      + "work; no book chapter or equation number is quoted for a yield band, and the stoichiometric relations of "
      + "this chapter are derived in the text." },
];

export const TREE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "forced-acetone",
    q: "With molar masses of 94.11 kg/kmol for phenol and 58.08 kg/kmol for acetone, what mass of acetone per year is formed "
      + "with a phenol plant of 200 kt/yr that uses cumene oxidation and Hock cleavage?",
    options: ["200 kt/yr", "324 kt/yr", "123 kt/yr", "57 kt/yr"],
    correct: 2,
    feedback: "The cleavage forms phenol and acetone in a one-to-one molar ratio, so the mass ratio is the ratio of the molar "
      + "masses, 58.08/94.11 = 0.617 kg of acetone per kilogram of phenol; 0.617 \u00d7 200 = 123 kt/yr. The yield bands "
      + "change how much cumene is needed, not this ratio; 324 kt/yr inverts the ratio.",
    steps: [5],
    origins: ["page"],
  },
  {
    id: "bands-multiply",
    q: "Two routes in series have floors of 0.60 and 0.50 kg/kg and yield bands of 0.90 to 0.95 and 0.80 to 0.90. "
      + "What is the band of raw material per kilogram of final product?",
    options: [
      "0.351 to 0.417 kg/kg",
      "0.300 to 0.351 kg/kg",
      "0.417 to 0.500 kg/kg",
      "0.300 to 0.417 kg/kg",
    ],
    correct: 0,
    feedback: "The floors multiply to 0.30 and the yields in series multiply: the largest product is 0.95 \u00d7 0.90 = 0.855 and "
      + "the smallest 0.90 \u00d7 0.80 = 0.72, so the need runs from 0.30/0.855 = 0.351 to 0.30/0.72 = 0.417 kg/kg.",
    steps: [3, 4],
  },
  {
    id: "h2-per-carbon",
    q: "The reaction 2 CO\u2082 + 6 H\u2082 \u2192 C\u2082H\u2085OH + 3 H\u2082O is balanced in C, H and O. What is its hydrogen per carbon atom of the target?",
    options: ["6", "3", "2", "1"],
    correct: 1,
    feedback: "Minus the stoichiometric number of H\u2082 (\u2212(\u22126) = 6) divided by the target's stoichiometric number (1) and its "
      + "two carbon atoms is 3. The same arithmetic gives 3 for CO\u2082 to methanol, 4 for CO\u2082 to methane and 1 for the "
      + "reverse water-gas shift.",
    steps: [7],
    origins: ["page"],
  },
  {
    id: "what-moves",
    q: "When ammonia is made from electrolytic hydrogen, which part of the graph changes?",
    options: [
      "Every product downstream of ammonia",
      "The Haber-Bosch stoichiometry",
      "Nothing, green ammonia is a different substance",
      "The route that supplies the hydrogen to the ammonia edge",
    ],
    correct: 3,
    feedback: "The ammonia edge is written once, because the reaction is the same. What is replaced is the feeder, water "
      + "electrolysis in place of the shift behind a reformer. The edges downstream do not move.",
    steps: [8],
  },
  {
    id: "assumed-bands",
    q: "What does the label 'assumed' on a yield band mean in this chapter?",
    options: [
      "The band was measured on a plant and then rounded",
      "The band is the curator's estimate, with a stated reason, not read back against a published table",
      "The band is the stoichiometric floor",
      "The band was computed by the Choupo engine",
    ],
    correct: 1,
    feedback: "Every yield band in the records is the curator's estimate of the route as the standard references describe "
      + "it. Only the IEA volumes and four ammonia intensities are read from a source. The stoichiometry, by contrast, "
      + "is checked atom by atom.",
    steps: [3, 10],
  },
  {
    id: "co2-per-methanol",
    q: "With molar masses of 44.01 kg/kmol for CO\u2082 and 32.04 kg/kmol for methanol, what mass of CO\u2082 is consumed per "
      + "tonne of methanol made from CO\u2082 and H\u2082 at a yield of 0.95 on carbon?",
    options: ["1.37 t", "0.77 t", "1.30 t", "1.45 t"],
    correct: 3,
    feedback: "The floor is 44.01/32.04 = 1.374 t per tonne, and the need is the floor divided by the yield: 1.374/0.95 = 1.45 t. "
      + "Multiplying by the yield gives 1.30 t, and the inverted molar-mass ratio gives 0.77 t.",
    steps: [3],
    origins: ["page"],
  },
  {
    id: "ammonia-hydrogen",
    q: "With molar masses of 2.016 kg/kmol for H\u2082 and 17.03 kg/kmol for NH\u2083, what is the stoichiometric floor of hydrogen "
      + "for 185 Mt/yr of ammonia made by N\u2082 + 3 H\u2082 \u2192 2 NH\u2083?",
    options: ["32.9 Mt/yr", "65.8 Mt/yr", "16.4 Mt/yr", "92.5 Mt/yr"],
    correct: 0,
    feedback: "The floor is 3 \u00d7 2.016/(2 \u00d7 17.03) = 0.1776 kg of hydrogen per kilogram of ammonia, and 0.1776 \u00d7 185 = 32.9 Mt/yr. "
      + "Omitting the factor 2 of the ammonia coefficient doubles it to 65.8 Mt/yr.",
    steps: [3, 8],
    origins: ["page", "reference"],
  },
  {
    id: "family-of-a-route",
    q: "A route turns isopropanol into acetone and hydrogen gas.  Which family is it, and what does the reactor need?",
    options: [
      "An oxidation; the reactor must be cooled",
      "A dehydration; water must be removed",
      "A hydrogenation; hydrogen must be fed",
      "A condensation; nothing special",
      "A dehydrogenation; the reactor must be heated",
    ],
    correct: 4,
    feedback: "Hydrogen leaves as a gas, so it is a dehydrogenation.  All seven members of that family take in heat, and this one takes in 55.6 kJ per mole of acetone.  "
      + "An oxidation gives the same acetone only if oxygen takes the hydrogen away as water, and then the heat changes sign.",
    steps: [9],
    origins: ["page"],
  },
  {
    id: "ester-heat",
    q: "The heats of formation are \u2212432.3 kJ/mol for acetic acid, \u2212200.9 for methanol, \u2212408.8 for methyl acetate and \u2212241.8 for water, all as gases.  What is the heat of making one mole of methyl acetate?",
    options: ["+17.4 kJ", "+224 kJ", "\u221217.4 kJ", "\u22121284 kJ"],
    correct: 2,
    feedback: "Products minus reactants: (\u2212408.8 \u2212 241.8) \u2212 (\u2212432.3 \u2212 200.9) = \u221217.4 kJ.  The four esterifications with a heat on record are all small.  "
      + "The same kinds of bond are broken and made.  So temperature hardly moves the equilibrium, and a plant pulls the reaction along by removing the water or the ester.  Leaving the water out of the sum gives +224 kJ.",
    steps: [9],
    origins: ["page"],
  },
];
