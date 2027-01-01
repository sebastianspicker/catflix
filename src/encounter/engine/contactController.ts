import type { MutableActor } from "./actorFactory";
import { reachOf } from "./hitTest";
import { answerOfCrawling } from "./motionBeetle";
import { coveredShare } from "./motionMath";
import { holdString } from "./motionString";
import { nearestOn } from "./ropeCurve";
import { SCENE_ASPECT, type Point, type SceneEvent, type SceneScore, type SimulationPreferences, type TouchResponse } from "../../domain";
import { scenePhaseAt } from "./simulationTiming";
import { normalize } from "./simulationMath";
import { contactResponseFor } from "./simulationResponses";

interface ContactState {
  forcedRestUntilMs: number;
  /** No live sound until this time: a contact never adds sound. */
  quietUntilMs: number;
  reminder?: Extract<SceneEvent, { type: "contact-reminder" }> | undefined;
  /** Where and when the latest touch landed; a miss leaves a fainter trace. */
  latest?: Point & { atMs: number; strength: number } | undefined;
}
/** A paw that is down on an animal. */
interface Press { actorId: string; origin: Point; downAtMs: number; tried: boolean }
/** A touched animal keeps still under the paw this long before it moves away. A bird in the air comes down first. */
export const HOLD_MS = 900;
/** After that hold, further pats only make it twitch for this long, so steady patting cannot freeze it. */
export const PAT_QUIET_MS = 2_500;
/** A caught animal slips away: no darts and no more than its base speed for this long. */
export const SLIP_MS = 4_000;
const RESPONSE_MS = 650, TWITCH_RESTART_MS = 200, SOUND_QUIET_MS = 4_000, FAINT = .4;

export class ContactController {
  private touchTimes: number[] = [];
  private readonly presses = new Map<number, Press>();
  readonly state: ContactState = { forcedRestUntilMs: 0, quietUntilMs: 0 };

  constructor(private readonly score: SceneScore, private readonly preferences: SimulationPreferences, private readonly nextRandom: () => number) {}

  dismissReminder(): void { this.state.reminder = undefined; }

  touch(actors: MutableActor[], now: number, point: Point, pointerId: number): { result: TouchResponse; events: SceneEvent[] } {
    const { score, preferences } = this;
    if (preferences.playbackMode === "tv-passive" || score.interactionPolicy.allowedResponses.length === 0) return { result: { accepted: false }, events: [] };
    const events = this.release(actors, now, pointerId);
    const calm = this.isCalm(now), actor = calm ? undefined : this.target(actors, point);
    this.state.latest = { x: point.x, y: point.y, atMs: now, strength: actor ? 1 : FAINT };
    if (calm) return { result: { accepted: false }, events };
    let result: TouchResponse = { accepted: false };
    if (actor) {
      this.presses.set(pointerId, { actorId: actor.id, origin: { x: point.x, y: point.y }, downAtMs: now, tried: false });
      result = { accepted: true, response: this.reply(actors, actor, now, point, events) };
    }
    this.countTouch(actors, now, events);
    return { result, events };
  }

  /** A paw dragged off the animal lets go of it. */
  move(actors: MutableActor[], now: number, point: Point, pointerId: number): SceneEvent[] {
    const press = this.presses.get(pointerId), actor = press && actors.find((item) => item.id === press.actorId);
    if (!press || !actor) return [];
    const reach = this.score.interactionPolicy.hitMargin * 2;
    // The paw must also have travelled: a bird coming down from under a still paw is not dragged off.
    const dragged = !this.isOn(actor, point, reach) && Math.hypot(point.x - press.origin.x, (point.y - press.origin.y) / SCENE_ASPECT) > reach;
    return dragged ? this.release(actors, now, pointerId) : [];
  }

  release(actors: MutableActor[], now: number, pointerId: number): SceneEvent[] {
    const press = this.presses.get(pointerId), events: SceneEvent[] = [];
    if (!press) return events;
    this.presses.delete(pointerId);
    const actor = actors.find((item) => item.id === press.actorId);
    // A held catch ends as the last paw lifts; a mere second pat stays pinned for its own short time.
    if (actor?.catchStage === "pinned" && !this.isHeld(actor) && now - press.downAtMs >= this.score.interactionPolicy.catch.holdMs) this.unpin(actor, now, events);
    return events;
  }

  releaseAll(actors: MutableActor[], now: number): SceneEvent[] {
    return [...this.presses.keys()].flatMap((pointerId) => this.release(actors, now, pointerId));
  }

  /** Runs inside the fixed step, before the actors move, so that hold times do not depend on how frames are split. */
  step(actors: MutableActor[], now: number): SceneEvent[] {
    const events: SceneEvent[] = [], { catch: policy, hitMargin } = this.score.interactionPolicy;
    if (this.isCalm(now)) { this.endCatches(actors, now, events); return events; }
    for (const [pointerId, press] of this.presses) {
      const actor = actors.find((item) => item.id === press.actorId);
      if (press.tried || actor?.leavingCover || now + 1e-6 < press.downAtMs + policy.holdMs) continue;
      press.tried = true;
      if (actor?.catchStage === "free" && actor.visible && now >= actor.cooldownUntilMs && this.canBeCaught(actor) && this.isOn(actor, press.origin, hitMargin * 2)) this.pin(actor, now, press.origin, events);
      // A paw that caught nothing holds nothing: left resting on the glass, it must not count for a later catch.
      if (actor?.catchStage !== "pinned") this.presses.delete(pointerId);
    }
    for (const actor of actors) {
      if (actor.catchStage === "pinned" && (now + 1e-6 >= actor.catchSinceMs + policy.maxHoldMs || !this.isHeld(actor) && now + 1e-6 >= actor.catchEndsMs)) this.unpin(actor, now, events);
      else if (actor.catchStage === "limp" && now + 1e-6 >= actor.catchEndsMs) this.slipAway(actor, now);
    }
    return events;
  }

  private isCalm(now: number): boolean { return now < this.state.forcedRestUntilMs || scenePhaseAt(this.score, now).phase === "finale"; }
  private isOn(actor: MutableActor, point: Point, margin: number): boolean { return reachOf(this.score, actor, point, margin) <= 1; }
  /** An animal that is behind cover, or would glide there as it stops, is not caught: that would keep it there. The string's uncovered part can be patted while its knot is hidden. */
  private canBeCaught(actor: MutableActor): boolean {
    const glide = actor.currentSpeed ** 2 / (2 * .62 * this.score.maxAcceleration);
    return coveredShare(actor, this.score) <= .5 && coveredShare({ ...actor, x: actor.x + actor.vx * glide, y: actor.y + actor.vy * glide }, this.score) <= .5;
  }
  private isHeld(actor: MutableActor): boolean { return [...this.presses.values()].some((press) => press.actorId === actor.id); }
  /** An animal behind cover is not a target: the contact would land on the scenery. */
  private target(actors: MutableActor[], point: Point): MutableActor | undefined {
    const { score } = this, { hitMargin, targetMode } = score.interactionPolicy;
    if (targetMode !== "subject-only") return undefined;
    let best: MutableActor | undefined, bestReach = 1;
    for (const actor of actors) {
      // The string's reach already leaves out what cover hides, so the rest of it stays a target.
      if (!actor.visible || score.id !== "red-string" && coveredShare(actor, score) > .5) continue;
      const reach = reachOf(score, actor, point, hitMargin);
      if (reach <= bestReach) { best = actor; bestReach = reach; }
    }
    return best;
  }

  private reply(actors: MutableActor[], actor: MutableActor, now: number, point: Point, events: SceneEvent[]): NonNullable<TouchResponse["response"]> {
    const { score } = this, { allowedResponses, catch: policy } = score.interactionPolicy;
    if (actor.responseUntilMs <= now) actor.responseUntilMs = now + RESPONSE_MS;
    if (now - actor.twitchAtMs >= TWITCH_RESTART_MS) { actor.twitchAtMs = now; actor.twitchSign = actor.twitchSign > 0 ? -1 : 1; if (actor.trail) actor.shiverAt = nearestOn(actor.trail.points, point) / (actor.trail.points.length - 1); }
    // A contact calms the whole scene, not just the touched subject: no darts for 4 s after the response.
    for (const other of actors) other.calmUntilMs = Math.max(other.calmUntilMs, now + RESPONSE_MS + 4_000);
    this.state.quietUntilMs = now + SOUND_QUIET_MS;
    events.push({ type: "contact-accepted", actorId: actor.id, atMs: now });
    const second = now - actor.lastPatMs <= policy.secondPatMs;
    actor.lastPatMs = now;
    let response: NonNullable<TouchResponse["response"]> = "twitch";
    // On its way out of cover it only twitches: held, it would stay half hidden.
    if (actor.leavingCover) response = "twitch";
    else if (actor.catchStage === "free" && second && now >= actor.cooldownUntilMs && this.canBeCaught(actor)) { this.pin(actor, now, point, events); response = "catch"; }
    else if (actor.catchStage === "free" && now >= actor.patQuietUntilMs) {
      let scene = contactResponseFor(score.id, actor.animationState, scenePhaseAt(score, now).phase, allowedResponses);
      if (scene === "hide" && score.id === "beetle-under-the-fern") scene = answerOfCrawling(actor, score, this.preferences, now, HOLD_MS);
      this.applyResponse(actor, scene, point, now);
      actor.patQuietUntilMs = actor.pauseUntilMs + PAT_QUIET_MS;
      response = scene;
    }
    events.push({ type: "contact-response", actorId: actor.id, response, atMs: now });
    return response;
  }

  private pin(actor: MutableActor, now: number, paw: Point, events: SceneEvent[]): void {
    actor.catchStage = "pinned"; actor.catchSinceMs = now; actor.catchEndsMs = now + HOLD_MS; actor.paw = { x: paw.x, y: paw.y };
    if (actor.trail) holdString(actor, paw, this.score);
    actor.pauseUntilMs = 0; actor.turnTarget = undefined; actor.turnStartMs = 0; actor.landsFirst = false;
    events.push({ type: "catch-started", actorId: actor.id, atMs: now });
  }
  private unpin(actor: MutableActor, now: number, events: SceneEvent[]): void {
    actor.catchStage = "limp";
    actor.catchEndsMs = now + this.between(this.score.interactionPolicy.catch.limpMs);
    this.letGo(actor, now, events);
  }
  private letGo(actor: MutableActor, now: number, events: SceneEvent[]): void {
    actor.cooldownUntilMs = now + this.score.interactionPolicy.catch.cooldownMs;
    this.state.quietUntilMs = now + SOUND_QUIET_MS;
    for (const [pointerId, press] of this.presses) if (press.actorId === actor.id) this.presses.delete(pointerId);
    events.push({ type: "catch-ended", actorId: actor.id, atMs: now });
  }
  /** It turns away from the paw and leaves, without hurry. */
  private slipAway(actor: MutableActor, now: number): void {
    actor.catchStage = "free"; actor.slipUntilMs = now + SLIP_MS; actor.patQuietUntilMs = now + PAT_QUIET_MS; actor.lastPatMs = -Infinity;
    actor.calmUntilMs = Math.max(actor.calmUntilMs, actor.slipUntilMs);
    actor.turnTarget = normalize(actor.x - actor.paw.x, actor.y - actor.paw.y); actor.turnUntilMs = now + 1_600;
    actor.toCover = this.score.id === "mouse-hole" && this.nextRandom() < .65;
  }
  /** A calm period or the finale takes a caught animal straight into rest. */
  private endCatches(actors: MutableActor[], now: number, events: SceneEvent[]): void {
    for (const actor of actors) {
      if (actor.catchStage === "pinned") this.letGo(actor, now, events);
      actor.catchStage = "free";
    }
    this.presses.clear();
  }

  private between([minimum, maximum]: readonly [number, number]): number { return minimum + Math.floor(this.nextRandom() * (maximum - minimum + 1)); }

  private applyResponse(actor: MutableActor, response: TouchResponse["response"], point: Point, timestampMs: number): void {
    if (response === "reroute" || response === "redirect") {
      this.turnActor(actor, normalize(actor.x - point.x, actor.y - point.y), timestampMs);
      return;
    }
    if (response === "head-turn") { actor.turnStartMs = timestampMs + HOLD_MS / 2; actor.pauseUntilMs = timestampMs + HOLD_MS; }
    else if (response === "hop") { actor.landsFirst = true; actor.pauseUntilMs = timestampMs + HOLD_MS; }
    else if (response === "reverse") this.turnActor(actor, { x: -actor.vx, y: -actor.vy }, timestampMs);
    else if (response === "pause" || response === "land") actor.pauseUntilMs = timestampMs + 1_050;
    // The mouse has one shelter, the hole, and the beetle one, the right fern; either sets off after the hold.
    else if (response === "hide") {
      actor.pauseUntilMs = timestampMs + HOLD_MS; actor.toCover = true;
      // The walk starts only after the hold, so the calm lasts that much longer.
      actor.calmUntilMs = Math.max(actor.calmUntilMs, actor.pauseUntilMs + 4_000);
    }
  }
  /** Holds an actor still first, then lets it turn to a heading over the next steps at its ordinary speed. */
  private turnActor(actor: MutableActor, heading: Point, timestampMs: number): void { actor.pauseUntilMs = timestampMs + HOLD_MS; actor.turnTarget = heading; actor.turnUntilMs = timestampMs + HOLD_MS + 1_600; }
  private countTouch(actors: MutableActor[], now: number, events: SceneEvent[]): void {
    const { brake } = this.score.interactionPolicy;
    this.touchTimes = [...this.touchTimes, now].filter((time) => now - time <= brake.windowMs);
    if (this.touchTimes.length < brake.touches) return;
    this.touchTimes = [];
    const durationMs = this.between(brake.calmMs);
    this.state.forcedRestUntilMs = now + durationMs;
    this.endCatches(actors, now, events);
    for (const actor of actors) actor.pauseUntilMs = Math.max(actor.pauseUntilMs, this.state.forcedRestUntilMs);
    events.push({ type: "rest-window", reason: "contact-brake", durationMs, atMs: now });
    // The rest always applies; an undismissed reminder only suppresses a duplicate reminder.
    if (this.state.reminder) return;
    this.state.reminder = { type: "contact-reminder", id: "contact-brake", touches: brake.touches, windowMs: brake.windowMs, dismissible: true, editorialSafetyCap: true, atMs: now };
    events.push(this.state.reminder);
  }
}
