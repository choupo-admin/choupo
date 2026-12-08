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
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  LinearAlgebraPlainFigures -- the plain-words schematics of chapters 1 and 6
  of `linear-algebra-without-pain` (DEV.md 4c C652, Vitor 2026-12-08: "MUITOS
  ESQUEMAS e explicar de forma tao simples que NUNCA MAIS SE ESQUECE").  One
  picture per idea, drawn before its equation.  STUB: the names are fixed; the
  drawings are filled in by their own slice.
\*---------------------------------------------------------------------------*/

function Stub({ id, caption }: { id: string; caption: string }): JSX.Element {
  return <svg data-diagram={id} viewBox="0 0 10 10" width="100%" role="img" aria-label={caption} />;
}

/** Newton in one unknown: the tangent at x meets zero at the next x. */
export function NewtonTangent1D(): JSX.Element {
  return <Stub id="newton-tangent-1d" caption="Newton in one unknown: the tangent at x meets zero at the next x" />;
}

/** The Jacobian of a three-tray column as a grid of unknown-to-equation arrows: a band. */
export function JacobianGridBand(): JSX.Element {
  return <Stub id="jacobian-grid-band" caption="The Jacobian of a three-tray column as a grid of unknown-to-equation arrows: a band" />;
}

/** The same grid with Murphree efficiency: the upper triangle fills in. */
export function JacobianGridMurphree(): JSX.Element {
  return <Stub id="jacobian-grid-murphree" caption="The same grid with Murphree efficiency: the upper triangle fills in" />;
}

/** A walker in fog sees only the ground at the feet: the slope says which way is down. */
export function FogHillside(): JSX.Element {
  return <Stub id="fog-hillside" caption="A walker in fog sees only the ground at the feet: the slope says which way is down" />;
}

/** A narrow valley takes a short step, a wide valley a long one: the curvature says how far. */
export function NarrowWideValley(): JSX.Element {
  return <Stub id="narrow-wide-valley" caption="A narrow valley takes a short step, a wide valley a long one: the curvature says how far" />;
}

/** Contours of a bowl, a saddle and a ridge, with their Hessians and eigen-directions. */
export function BowlSaddleRidgeContours(): JSX.Element {
  return <Stub id="bowl-saddle-ridge" caption="Contours of a bowl, a saddle and a ridge, with their Hessians and eigen-directions" />;
}

/** A horse saddle: down to the sides, up front and back. */
export function HorseSaddle(): JSX.Element {
  return <Stub id="horse-saddle" caption="A horse saddle: down to the sides, up front and back" />;
}

/** The pretend bowl drawn over a saddle: every step goes down. */
export function PretendBowlOverSaddle(): JSX.Element {
  return <Stub id="pretend-bowl" caption="The pretend bowl drawn over a saddle: every step goes down" />;
}

/** A walker stopped on a mountain pass: flat ground, but not the bottom. */
export function MountainPassWalker(): JSX.Element {
  return <Stub id="mountain-pass" caption="A walker stopped on a mountain pass: flat ground, but not the bottom" />;
}

/** The final check: up in every direction is a minimum; down in one is a saddle. */
export function LookAround(): JSX.Element {
  return <Stub id="look-around" caption="The final check: up in every direction is a minimum; down in one is a saddle" />;
}

/** f, its gradient, and the Jacobian of the gradient, which is the Hessian. */
export function HessianBridge(): JSX.Element {
  return <Stub id="hessian-bridge" caption="f, its gradient, and the Jacobian of the gradient, which is the Hessian" />;
}

/** The true bowl and the bowl BFGS has learnt after 0, 1 and 2 steps. */
export function BfgsLearnsBowl(): JSX.Element {
  return <Stub id="bfgs-learns-bowl" caption="The true bowl and the bowl BFGS has learnt after 0, 1 and 2 steps" />;
}
