import type { SceneId, SceneScore, SimulationPreferences, VariantSelection } from "../../domain";
import type { MutableActor } from "./actorFactory";

type SceneBehavior = SceneScore["behaviors"][number];
export interface ActorMotionContext {
  sceneId: SceneId;
  score: SceneScore;
  variants: VariantSelection;
  preferences: SimulationPreferences;
  elapsedMs: number;
  forcedRestUntilMs: number;
  /** Every animal of the run, for those that keep clear of one another. */
  actors?: readonly MutableActor[];
}
/** Brings an actor to rest; returns true once it has stopped. */
export type SettleStrategy = (actor: MutableActor, deltaSeconds: number, context: ActorMotionContext) => boolean;
export type MotionStrategy = (actor: MutableActor, time: number, deltaSeconds: number, reducedScale: number, behavior: SceneBehavior, progress: number, context: ActorMotionContext) => void;
