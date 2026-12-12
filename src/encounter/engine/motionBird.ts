import type { MutableActor } from "./actorFactory";
import type { MotionStrategy } from "./motionTypes";
import { accelerateAndMove, advancePoseBySpeed, approachSurface, steer, withDart } from "./motionMath";
import { clamp } from "./simulationMath";
import { isLowMotion } from "./simulationTiming";
import type { SceneScore } from "../../domain";

export const advanceBird: MotionStrategy = (actor, time, deltaSeconds, reducedScale, behavior, progress, context) => {
  const lowMotion = isLowMotion(context.preferences), mode = birdModes[behavior.state]!, motion = birdMotionFor(mode, actor, progress, lowMotion);
  const settled = settleBird(actor, mode, deltaSeconds, reducedScale, context.score);
  if (!mode.perch) steerBird(actor, motion.desiredY, deltaSeconds, mode, context.score);
  // The acceleration cap in accelerateAndMove already ramps speed at a constant, jerk-free rate
  // between modes (measured: adding a further eased speed-target on top raised RMS jerk instead
  // of lowering it, by replacing that brief, minimal-jerk ramp with a longer, continuously curved
  // one), so take-off and landing stay a single constant-acceleration ramp rather than a re-eased
  // target; the hop's own vertical arc below is still a clean parabola.
  const speed = accelerateAndMove(actor, withDart(actor, time, behavior, context.score.baseSpeed * mode.speedScale * reducedScale, context), deltaSeconds, context.score);
  Object.assign(actor, birdPresentationFor({ actor, mode, motion, progress, time, deltaSeconds, speed, maxSpeed: context.score.maxSpeed, reducedScale, lowMotion, settled }));
};

type BirdMode = { perch: number; hop: number; flight: 0 | 1; speedScale: number; yTurn: number; responsiveness: number };
type BirdMotion = { hopArc: number; desiredY: number };
type BirdPresentationInput = { actor: MutableActor; mode: BirdMode; motion: BirdMotion; progress: number; time: number; deltaSeconds: number; speed: number; maxSpeed: number; reducedScale: number; lowMotion: boolean; settled: boolean };

const birdMotionFor = (mode: BirdMode, actor: MutableActor, progress: number, lowMotion: boolean): BirdMotion => {
  const hopArc = mode.hop * (lowMotion ? 0 : 4 * progress * (1 - progress));
  return { hopArc, desiredY: actor.anchorY - hopArc * .055 - mode.flight * Math.sin(progress * Math.PI) * (.14 + Math.abs(actor.turnBias) * .05) };
};

const settleBird = (actor: MutableActor, mode: BirdMode, deltaSeconds: number, reducedScale: number, score: SceneScore): boolean =>
  mode.perch > 0 && approachSurface(actor, actor.x, actor.anchorY, deltaSeconds, score.baseSpeed * .82, reducedScale, score);

const steerBird = (actor: MutableActor, desiredY: number, deltaSeconds: number, mode: BirdMode, score: SceneScore): void => {
  const horizontalDirection = actor.x < .18 ? 1 : actor.x > .82 ? -1 : actor.vx < 0 ? -1 : 1;
  steer(actor, horizontalDirection, (desiredY - actor.y) * mode.yTurn, deltaSeconds, mode.responsiveness, score);
};

const birdPresentationFor = ({ actor, mode, motion, progress, time, deltaSeconds, speed, maxSpeed, reducedScale, lowMotion, settled }: BirdPresentationInput): Pick<MutableActor, "angle" | "stretchX" | "stretchY" | "scale" | "motionEnergy" | "propulsion" | "posePhase" | "state" | "wing"> => {
  const wing = Math.sin(time * .019) * mode.flight;
  // Renderer wing: 5 Hz flap in flight, one half-flick on a hop, open and steady in low motion, 0 when perched.
  const flap = mode.flight ? lowMotion ? .5 : Math.sin(time / 1000 * Math.PI * 2 * 5) : mode.hop && !lowMotion ? Math.sin(progress * Math.PI) : 0;
  return {
    wing: flap,
    angle: lowMotion ? 0 : clamp(actor.vy * .22, -.13, .13), stretchX: 1 + wing * .035, stretchY: 1 - wing * .055,
    scale: actor.baseScale * (1 + motion.hopArc * .035 + mode.flight * .045), motionEnergy: clamp(speed / maxSpeed + Math.abs(wing) * .35, 0, 1), propulsion: mode.flight ? Math.abs(wing) : motion.hopArc,
    // Wingbeat cadence tracks actual flight speed instead of wall time. The reference speed scales
    // with reducedScale too, so low motion mode's slower cruise still spans the same relative part
    // of the cadence curve rather than saturating at its floor and reverting to a fixed rate.
    posePhase: mode.flight ? advancePoseBySpeed(actor.posePhase, deltaSeconds, speed, maxSpeed * .55 * reducedScale, lowMotion ? .45 : 1.35) : actor.posePhase,
    state: mode.perch && settled && actor.currentSpeed <= .01 ? "paused" : "moving",
  };
};

const birdModes: Record<string, BirdMode> = {
  perching: { perch: 1, hop: 0, flight: 0, speedScale: 0, yTurn: 9, responsiveness: 6 },
  hopping: { perch: 0, hop: 1, flight: 0, speedScale: .95, yTurn: 9, responsiveness: 6 },
  flying: { perch: 0, hop: 0, flight: 1, speedScale: 2.35, yTurn: 5, responsiveness: 2.6 },
  reappearing: { perch: 0, hop: 0, flight: 1, speedScale: 2.35, yTurn: 5, responsiveness: 2.6 },
};
