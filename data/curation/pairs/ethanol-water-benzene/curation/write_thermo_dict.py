import json, sys
case, key = sys.argv[1], sys.argv[2]
p = case + '/curation/ternary_fit.json'
doc = json.load(open(p)); doc['chosen'] = key; s = doc['sets'][key]; v = s['parameters']
json.dump(doc, open(p, 'w'), indent=1); open(p, 'a').write('\n')
f = lambda t: f"{t:.8f}"
names = ['ethanol', 'water', 'benzene']
DG = [(0,1,2),(1,0,2),(0,2,1),(2,0,1),(1,2,0),(2,1,0)]
terms = "\n".join(f"                {{ i {names[i]}; j {names[j]}; k {names[k]}; dg {f(d)}; }}" for (i,j,k), d in zip(DG, v[8:]))
open(case + '/constant/thermoPhysPropDict', 'w').write(f"""/*---------------------------------------------------------------------------*\\
  data/curation/pairs/ethanol-water-benzene -- the property system the ENGINE
  verifies (system/propsDict): extended NRTL (Theory Guide sec:nrtl-ternary),
  ethanol-water HELD at the catalogue record, the two benzene pairs and the
  six ternary terms as PROPOSED by the outside least squares
  bin/curate/fit_ternary_tielines.py (curation/ternary_fit.json, set
  alpha {s['alpha_ethanol_benzene']:.2f}; curation/engine_verify.py refuses to run when the numbers
  below and that file differ).  The same numbers are the named set
  `ternaryEWB` of the two catalogue pair records; the ternary terms are not
  pair data and are carried by each case that uses the set.
  tau_ij = a_ij + b_ij / T + sum_k x_k dg_ijk / (R T); b in K, dg in J/mol;
  a term {{ i; j; k; dg; }} makes tau_ij linear in x_k.
\\*---------------------------------------------------------------------------*/

recordType    thermophysicalPropertySystem;
schemaVersion 1;

components       ( ethanol  water  benzene );

equilibrium
{{
    formulation gammaGamma;

    liquid
    {{
        activityModel
        {{
            model NRTL;
            binaryParameters
            {{
                ethanol-water   {{ }}      // HELD: the catalogue record
                benzene-water   {{ i benzene; j water;   a_ij {f(v[4])}; b_ij {f(v[5])}; a_ji {f(v[6])}; b_ji {f(v[7])}; alpha {s['alpha_benzene_water']:.2f}; }}
                ethanol-benzene {{ i ethanol; j benzene; a_ij {f(v[0])}; b_ij {f(v[1])}; a_ji {f(v[2])}; b_ji {f(v[3])}; alpha {s['alpha_ethanol_benzene']:.2f}; }}
            }}
            ternaryTerms
            (
{terms}
            );
        }}
    }}

    liquidPhases
    (
        {{ name liquid1; }}
        {{ name liquid2; }}
    );

    vapour
    {{
        fugacityModel idealGas;
    }}
}}
""")
