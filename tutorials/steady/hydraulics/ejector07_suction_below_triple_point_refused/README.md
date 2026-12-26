# ejector07_suction_below_triple_point_refused: when the jet would be ice

The ejector of `ejector01` (which explains the parts), asked to pull dry air from 400 Pa, 0.004 bar. The engine
**refuses** the run, on purpose, and says why.

Below 611.657 Pa and 273.16 K (the triple point of water) liquid water is not a stable phase: what condenses is ice.
Steam at 8 bar that expands to 400 Pa cools below that temperature and part of it condenses. The property package
would go on calling it liquid and return a number for a state that does not exist, so the unit stops:

    ejector 'stage1': liquid below the triple point of water
      REMEDY: raise the suction pressure (water: above 611.657 Pa).

## The number to check

Water's equilibrium with its own vapor at 400 Pa is colder than at 611.657 Pa, and that is already 273.16 K: any wet
steam at 400 Pa is colder than the triple point. The message gives the temperature the liquid would have had, 267.44 K,
and its share, about a quarter of the jet.

## What this says about ejectors

Nothing here says that an ejector cannot work at such a pressure. It says that ice would form in its jet, that this
unit has no ice, and that the honest answer is then a refusal, not an estimate. There is no result to pin: the suite
runs the case and requires a failed run whose text contains `liquid below the triple point of water`. The other limits
of the unit (declared efficiencies, no measured ejector, no geometry) are those of `ejector01`.
