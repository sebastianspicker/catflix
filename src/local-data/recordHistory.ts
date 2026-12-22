import { comparisonVariant } from "../domain";
import type { LocalDataBackend, LocalDataTransaction } from "./indexedDb";
import { asRecord, cloneValue, hasOnlyKeys, isComparisonRecord, isProgressRecord, isQueueItem, isRecordIdentifier, isRefereeNote, isSessionObservation, isStoredProvenance } from "./records";
import type { ComparisonRecord, LocalRecordHistory, RecordDeletionTarget, SessionObservation } from "./types";

type CuratedObservation = SessionObservation & {
  seed: number;
  encounterScore: string;
  comparisonDimension: "figureGround" | "motion";
};

const recordValidators = {
  queue: isQueueItem,
  progress: isProgressRecord,
  notes: isRefereeNote,
  observations: isSessionObservation,
  comparisons: isComparisonRecord,
  provenance: isStoredProvenance,
} as const;
const recordStores = Object.keys(recordValidators) as (keyof typeof recordValidators)[];

export async function listRecordHistory(backend: LocalDataBackend): Promise<LocalRecordHistory> {
  const snapshot = await backend.snapshot(recordStores);
  return validHistory((store) => snapshot.get(store) ?? []);
}

export async function deleteDamagedRecords(backend: LocalDataBackend): Promise<LocalRecordHistory> {
  return backend.transact(recordStores, (transaction) => {
    const removed: string[] = [];
    recordStores.forEach((store) => {
      const values = transaction.values<unknown>(store);
      transaction.keys(store).forEach((key, index) => {
        if (recordValidators[store](values[index])) return;
        transaction.delete(store, key);
        if (store === "notes" || store === "observations") removed.push(key);
      });
    });
    // A comparison that still pointed at a removed record would make the normal export unimportable.
    removed.forEach((id) => { unlinkFromComparisons(transaction, id); });
    return currentRecordValues(transaction);
  });
}

export async function saveObservationWithComparison(backend: LocalDataBackend, observation: SessionObservation): Promise<LocalRecordHistory> {
  if (!isSessionObservation(observation)) throw new Error("Invalid session observation.");
  return backend.transact(recordStores, (transaction) => {
    const records = currentRecordValues(transaction);
    if (records.observations.some((stored) => stored.id === observation.id)) throw new Error("A session observation cannot overwrite an existing record.");
    const current = cloneValue(observation);
    const compatible = findOldestCompatibleIncompleteComparison(current, records.observations, records.comparisons);
    transaction.put("observations", current);
    const comparison = compatible ? attachObservation(compatible, current) : incompleteComparisonFor(current);
    if (comparison) transaction.put("comparisons", comparison);
    return currentRecordValues(transaction);
  });
}

export async function deleteRecord(backend: LocalDataBackend, target: RecordDeletionTarget): Promise<LocalRecordHistory> {
  if (!isRecordDeletionTarget(target)) throw new Error("Invalid local record deletion target.");
  return backend.transact(recordStores, (transaction) => {
    deleteStoredRecord(transaction, target);
    return currentRecordValues(transaction);
  });
}

export function sameVariant(left: SessionObservation["variant"], right: SessionObservation["variant"]): boolean {
  return left.figureGround === right.figureGround
    && left.motion === right.motion
    && left.sound === right.sound
    && left.novelty === right.novelty;
}

function currentRecordValues(transaction: LocalDataTransaction): LocalRecordHistory {
  return validHistory((store) => transaction.values<unknown>(store));
}

// Only notes, observations and comparisons are listed; the damaged count covers every record store.
function validHistory(stored: (store: keyof typeof recordValidators) => readonly unknown[]): LocalRecordHistory {
  const damaged = recordStores.reduce((count, store) => count + stored(store).filter((record) => !recordValidators[store](record)).length, 0);
  return { notes: stored("notes").filter(isRefereeNote), observations: stored("observations").filter(isSessionObservation), comparisons: stored("comparisons").filter(isComparisonRecord), damaged };
}

// Looks up the stored record, not the validated list, so a damaged record can still be deleted by its id.
function deleteStoredRecord(transaction: LocalDataTransaction, target: RecordDeletionTarget): void {
  const store = target.kind === "note" ? "notes" : target.kind === "observation" ? "observations" : "comparisons";
  if (!transaction.values(store).some((record) => asRecord(record)?.id === target.id)) throw new Error(`The local ${target.kind} to delete does not exist.`);
  transaction.delete(store, target.id);
  if (target.kind !== "comparison") unlinkFromComparisons(transaction, target.id);
}

function unlinkFromComparisons(transaction: LocalDataTransaction, recordId: string): void {
  currentRecordValues(transaction).comparisons.forEach((comparison) => {
    const unlinked = unlinkRecord(comparison, recordId);
    if (unlinked !== comparison) transaction.put("comparisons", unlinked);
  });
}

function findOldestCompatibleIncompleteComparison(current: SessionObservation, observations: readonly SessionObservation[], comparisons: readonly ComparisonRecord[]): ComparisonRecord | undefined {
  if (!isPairableObservation(current)) return undefined;
  const observationsById = new Map(observations.map((observation) => [observation.id, observation]));
  return comparisons
    .filter((comparison) => isCompatibleIncompleteComparison(comparison, current, observationsById))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id))[0];
}

function isCompatibleIncompleteComparison(comparison: ComparisonRecord, current: CuratedObservation, observations: ReadonlyMap<string, SessionObservation>): boolean {
  if (!isCurrentComparison(comparison)) return false;
  const sides = compatibleComparisonSides(comparison, current);
  const linked = sides?.linked.observationId === undefined ? undefined : observations.get(sides.linked.observationId);
  return sides !== undefined
    && sides.target.observationId === undefined
    && linked !== undefined
    && hasCurrentCuratedObservation(linked, comparison.changedDimension, sides.linked)
    && sameRunConditions(linked, current);
}

// Both sides must watch the same cat under the same playback and scene-motion settings.
function sameRunConditions(left: SessionObservation, right: SessionObservation): boolean {
  return left.observedCat === right.observedCat
    && left.playbackMode === right.playbackMode
    && left.sceneMotionMode === right.sceneMotionMode;
}

function compatibleComparisonSides(comparison: ComparisonRecord & { changedDimension: "figureGround" | "motion" }, current: CuratedObservation): { target: ComparisonRecord["first"]; linked: ComparisonRecord["first"] } | undefined {
  if (comparison.changedDimension !== current.comparisonDimension) return undefined;
  const expected = canonicalVariants(current.comparisonDimension);
  if (!expected || !sameComparisonContext(comparison, current)) return undefined;
  return [
    { variant: expected.first, target: comparison.first, linked: comparison.second },
    { variant: expected.second, target: comparison.second, linked: comparison.first },
  ].find(({ variant }) => sameVariant(current.variant, variant));
}

function incompleteComparisonFor(observation: SessionObservation): ComparisonRecord | undefined {
  if (!isPairableObservation(observation)) return undefined;
  const variants = canonicalVariants(observation.comparisonDimension);
  if (!variants) return undefined;
  const first = comparisonRunFor(observation, variants.first);
  const second = comparisonRunFor(observation, variants.second);
  if (sameVariant(observation.variant, variants.first)) first.observationId = observation.id;
  else if (sameVariant(observation.variant, variants.second)) second.observationId = observation.id;
  else return undefined;
  return { id: crypto.randomUUID(), createdAt: observation.confirmedAt, first, second, changedDimension: observation.comparisonDimension, observation: "Two separate manual runs share one scene, content revision, seed, and encounter score. No result is inferred." };
}

function attachObservation(comparison: ComparisonRecord, observation: SessionObservation): ComparisonRecord {
  const updated = cloneValue(comparison);
  if (sameVariant(observation.variant, updated.first.variant) && updated.first.observationId === undefined) updated.first.observationId = observation.id;
  else if (sameVariant(observation.variant, updated.second.variant) && updated.second.observationId === undefined) updated.second.observationId = observation.id;
  else throw new Error("A comparison side cannot be overwritten.");
  return updated;
}

function isEligibleCuratedObservation(observation: SessionObservation): observation is CuratedObservation {
  return observation.seed !== undefined && observation.encounterScore !== undefined && observation.comparisonDimension !== undefined;
}

// Without a recorded cat nothing shows that both runs were watched by the same one.
function isPairableObservation(observation: SessionObservation): observation is CuratedObservation {
  return observation.observedCat !== undefined && isEligibleCuratedObservation(observation);
}

function hasCurrentCuratedObservation(observation: SessionObservation | undefined, dimension: "figureGround" | "motion", run: ComparisonRecord["first"]): boolean {
  return observation !== undefined
    && isEligibleCuratedObservation(observation)
    && observation.comparisonDimension === dimension
    && observation.sceneId === run.sceneId
    && observation.contentRevision === run.contentRevision
    && observation.seed === run.seed
    && observation.encounterScore === run.encounterScore
    && sameVariant(observation.variant, run.variant);
}

function isCurrentComparison(comparison: ComparisonRecord): comparison is ComparisonRecord & { changedDimension: "figureGround" | "motion" } {
  return comparison.changedDimension === "figureGround" || comparison.changedDimension === "motion";
}

function sameComparisonContext(comparison: ComparisonRecord, observation: CuratedObservation): boolean {
  return comparison.first.sceneId === observation.sceneId
    && comparison.second.sceneId === observation.sceneId
    && comparison.first.contentRevision === observation.contentRevision
    && comparison.second.contentRevision === observation.contentRevision
    && comparison.first.seed === observation.seed
    && comparison.second.seed === observation.seed
    && comparison.first.encounterScore === observation.encounterScore
    && comparison.second.encounterScore === observation.encounterScore;
}

function canonicalVariants(dimension: "figureGround" | "motion" | undefined): { first: SessionObservation["variant"]; second: SessionObservation["variant"] } | undefined {
  return dimension ? { first: comparisonVariant(dimension, "a"), second: comparisonVariant(dimension, "b") } : undefined;
}

function comparisonRunFor(observation: CuratedObservation, variant: SessionObservation["variant"]): ComparisonRecord["first"] {
  return { sceneId: observation.sceneId, contentRevision: observation.contentRevision, variant: cloneValue(variant), seed: observation.seed, encounterScore: observation.encounterScore };
}

function unlinkRecord(comparison: ComparisonRecord, recordId: string): ComparisonRecord {
  const first = unlinkRun(comparison.first, recordId);
  const second = unlinkRun(comparison.second, recordId);
  return first === comparison.first && second === comparison.second ? comparison : { ...comparison, first, second };
}

function unlinkRun(run: ComparisonRecord["first"], recordId: string): ComparisonRecord["first"] {
  if (run.observationId !== recordId) return run;
  const unlinked = { ...run };
  Reflect.deleteProperty(unlinked, "observationId");
  return unlinked;
}

function isRecordDeletionTarget(value: unknown): value is RecordDeletionTarget {
  const target = asRecord(value);
  return target !== undefined
    && hasOnlyKeys(target, ["kind", "id"])
    && (target.kind === "note" || target.kind === "observation" || target.kind === "comparison")
    && isRecordIdentifier(target.id);
}
