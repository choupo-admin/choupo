# optim10_interior_point_membrane -- the process optimiser on the interior-point solver

The problem is that of `optim04_membrane_recovery_scaling` (maximise brackish-RO water
recovery over the feed pressure and the number of modules, subject to the gypsum and
calcite wall-scaling limits), solved by the OPT-IN method `method interiorPoint;`.

## What the method is, in five lines

1. The bounded, constrained problem goes to Choupo-IP, the primal-dual interior-point
   optimizer with a filter line search (Wachter & Biegler, Math. Prog. 106 (2006) 25-57,
   Algorithm A) that the Gibbs reactor's `model interiorPoint` uses.
2. Each bound is a logarithmic barrier and each inequality an equality with a bounded
   slack: no iterate leaves the box, and no active set is guessed.
3. The simulator has no derivatives: the gradient and the constraint Jacobian are the SQP
   back-end's fixed-step finite differences (`fdMode forward` or `central`, `fdStep`), the
   same routine; next to a bound the side outside the box is not evaluated.
4. The Hessian is a damped BFGS approximation built from those gradients, at no extra
   simulation.
5. The run prints the optimizer's own trace, then the iterations, the barrier parameter and
   the KKT error at exit, the active bounds and the multipliers, and the caveat that the
   optimum is only as valid as the model at that point.

Theory: Theory Guide, "Interior point for the process optimiser".
Options: `options { maxIter 40; fdStep 1e-3; fdMode central; ipTol 1e-5; }` (`ipTol` is
the tolerance on the scaled KKT error; `fdMode auto` is refused under this method).

## Run it

```
runCase tutorials/steady/optimisation/optim10_interior_point_membrane     # interiorPoint
runCase tutorials/steady/optimisation/optim04_membrane_recovery_scaling   # sqp, same start
```

## ONE run per method, from the same start (feed 14 bar, 5 modules)

| method | iterations | simulations | recovery | feed pressure, Pa | modules | calcite multiplier |
|---|---|---|---|---|---|---|
| `interiorPoint` (central differences) | 28 | 125 | 0.3974483 | 1000003.7 | 6.113619 | 1.1808 |
| `sqp` (central differences, optim04) | 2 | 25 | 0.3974514 | 1000000.0 | 6.113726 | 1.1808 |

Read it plainly.  Both land on the same optimum: the calcite limit active with the same
shadow price, the feed pressure at its minimum.  The recoveries differ by 3.1e-6 (8e-6 of
the value): the interior-point iterate stops a distance of about mu / z inside an active
bound (here 3.7 Pa above the 10 bar minimum, at mu = 1.8e-6), where the SQP sits on it.
On this small, smooth problem the SQP is five times cheaper: it identifies the two active
restrictions in its first QP, while the barrier method follows the central path with a
quasi-Newton Hessian (19 of its 27 BFGS updates were damped, and iterations 7 to 19 wander
before the model of the curvature settles).  The method is for problems with many bounds
and inequalities whose active set is not obvious; it is not the cheaper tool here.
