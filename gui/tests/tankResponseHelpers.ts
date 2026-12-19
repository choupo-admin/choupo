/*  The Bode tool's phase bias, in degrees: its own constant, read here so the test never retypes it. */
import { SAMPLING_PHASE_BIAS_RAD, toDeg } from "../src/ui/methods/bodeMath.js";
export const PHASE_BIAS_DEG_FOR_TEST = Math.abs(toDeg(SAMPLING_PHASE_BIAS_RAD));
