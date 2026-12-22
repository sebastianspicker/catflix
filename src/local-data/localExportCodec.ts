import type { AssetProvenance } from "../catalogue/model/contentManifest";
import type { SceneMotionMode } from "../domain";
import type { LocalDataBackend, LocalDataSnapshot, StoreReplacement } from "./indexedDb";
import { assertExportCapacity, assertImportCapacity } from "./localDataCapacity";
import {
  asRecord,
  cloneValue,
  hasOnlyKeys,
  isComparisonRecord,
  isDeviceSettings,
  isLegacyDeviceSettings,
  isProgressRecord,
  isQueueItem,
  isRefereeNote,
  isSessionObservation,
  isStoredProvenance,
  isTimestamp,
  normalizeSettings,
} from "./records";
import { sameVariant } from "./recordHistory";
import type {
  CatflixDataExport,
  ComparisonRecord,
  ProgressRecord,
  QueueItem,
  RefereeNote,
  SessionObservation,
  StoredProvenance,
} from "./types";

type ImportedRecords = Pick<CatflixDataExport, "queue" | "progress" | "notes" | "observations" | "comparisons" | "provenance">;

export function decodeExport(value: unknown, motionWithoutChoice?: SceneMotionMode): CatflixDataExport {
  const fields = asRecord(value);
  if (!fields) throw new Error("Import must be an object.");
  const schemaVersion = exportSchemaVersion(fields);
  if (!schemaVersion || !hasValidExportFields(fields, schemaVersion)) throw unsupportedExport();
  const records = importedRecords(fields, schemaVersion);
  assertConsistentComparisonReferences(records);
  const decoded = cloneValue<CatflixDataExport>({ schemaVersion: 2, exportedAt: fields.exportedAt, settings: normalizeSettings(fields.settings, motionWithoutChoice), ...records });
  assertImportCapacity(decoded);
  return decoded;
}

export function sourceSchemaVersionFor(value: unknown): 1 | 2 {
  const fields = asRecord(value);
  const schemaVersion = fields ? exportSchemaVersion(fields) : undefined;
  if (!schemaVersion) throw unsupportedExport();
  return schemaVersion;
}

export function toStoreReplacements(data: CatflixDataExport): readonly StoreReplacement[] {
  return [
    { store: "settings", values: [data.settings] },
    { store: "queue", values: data.queue },
    { store: "progress", values: data.progress },
    { store: "notes", values: data.notes },
    { store: "observations", values: data.observations },
    { store: "comparisons", values: data.comparisons },
    { store: "provenance", values: data.provenance },
  ];
}

export async function saveProvenance(backend: LocalDataBackend, assets: readonly AssetProvenance[]): Promise<void> {
  const savedAt = new Date().toISOString();
  const records = assets.map((asset) => ({ ...asset, savedAt }));
  if (!records.every(isStoredProvenance)) throw new Error("Provenance requires a local source, SHA-256 checksum, and complete editorial record.");
  if (records.length === 0) return;
  // Runs on every page load: keep the first savedAt and skip the write when nothing else changed.
  const stored = new Map((await backend.values<StoredProvenance>("provenance")).map((record) => [record.assetId, provenanceWithoutSavedAt(record)]));
  const changed = records.filter((record) => stored.get(record.assetId) !== provenanceWithoutSavedAt(record));
  // Assets that left the catalogue would otherwise fill the record limit for good.
  const current = new Set(records.map((record) => record.assetId));
  const dropped = [...stored.keys()].filter((assetId) => !current.has(assetId));
  if (changed.length === 0 && dropped.length === 0) return;
  await backend.transact(["provenance"], (transaction) => {
    dropped.forEach((assetId) => { transaction.delete("provenance", assetId); });
    changed.forEach((record) => { transaction.put("provenance", record); });
  });
}

function provenanceWithoutSavedAt(record: StoredProvenance): string {
  const { savedAt: _savedAt, ...asset } = record;
  return JSON.stringify(asset);
}

export async function exportLocalData(backend: LocalDataBackend, motionWithoutChoice?: SceneMotionMode): Promise<CatflixDataExport> {
  const snapshot = await backend.snapshot();
  const data = exportedData(snapshot, motionWithoutChoice);
  if (leavesRecordsOut(snapshot, data)) throw damagedRecords();
  if (sharesRecordId(data)) throw new Error("A note and an observation share an id, so a normal export could not be imported; download the recovery export instead.");
  assertExportCapacity(data);
  try { return decodeExport(data); }
  catch (cause) { throw new Error("The normal export is not importable. Export a recovery copy before deleting or repairing local records.", { cause }); }
}

export async function exportRecoveryLocalData(backend: LocalDataBackend, motionWithoutChoice?: SceneMotionMode): Promise<CatflixDataExport> {
  // Recovery keeps every stored record, even one today's validators reject, so an import cannot lose it.
  return exportedData(await backend.snapshot(), motionWithoutChoice, false);
}

function exportedData(snapshot: LocalDataSnapshot, motionWithoutChoice?: SceneMotionMode, validated = true): CatflixDataExport {
  const records = <T>(store: Parameters<LocalDataSnapshot["get"]>[0], isValid: (value: unknown) => value is T): T[] => validated ? valuesFrom<T>(snapshot, store).filter(isValid) : valuesFrom<T>(snapshot, store);
  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    settings: normalizeSettings(snapshot.get("settings")?.[0], motionWithoutChoice),
    queue: records("queue", isQueueItem),
    progress: records("progress", isProgressRecord),
    notes: records("notes", isRefereeNote),
    observations: records("observations", isSessionObservation),
    comparisons: records("comparisons", isComparisonRecord),
    provenance: records("provenance", isStoredProvenance),
  };
}

// The name lets the records panel offer to delete what stopped the export.
function damagedRecords(): Error {
  const error = new Error("Some records are damaged, and a normal export would leave them out. Download the recovery export instead.");
  error.name = "DamagedRecordsError";
  return error;
}

function sharesRecordId({ notes, observations }: CatflixDataExport): boolean {
  const noteIds = new Set(notes.map((note) => note.id));
  return observations.some((observation) => noteIds.has(observation.id));
}

function leavesRecordsOut(snapshot: LocalDataSnapshot, data: CatflixDataExport): boolean {
  const stores = ["queue", "progress", "notes", "observations", "comparisons", "provenance"] as const;
  return stores.some((store) => valuesFrom(snapshot, store).length !== data[store].length);
}

function valuesFrom<T>(snapshot: LocalDataSnapshot, store: Parameters<LocalDataSnapshot["get"]>[0]): T[] {
  return [...(snapshot.get(store) ?? [])] as T[];
}

function importedRecords(fields: Record<string, unknown>, schemaVersion: 1 | 2): ImportedRecords {
  // Notes and observations share one id space: comparisons refer to either by id alone.
  const recordIds = new Set<string>();
  return {
    queue: checkedRecords(fields.queue, "Watchlist entry", isQueueItem, (record) => record.id),
    progress: checkedRecords(fields.progress, "Progress record", isProgressRecord, (record) => record.sceneId),
    notes: checkedRecords(fields.notes, "Note", isRefereeNote, (record) => record.id, recordIds),
    observations: checkedRecords(schemaVersion === 2 ? fields.observations : [], "Observation", isSessionObservation, (record) => record.id, recordIds),
    comparisons: checkedRecords(fields.comparisons, "Comparison", isComparisonRecord, (record) => record.id),
    provenance: checkedRecords(fields.provenance, "Provenance record", isStoredProvenance, (record) => record.assetId),
  };
}

// Errors name the record by kind and position only, never by its content.
function checkedRecords<T>(value: unknown, kind: string, isValid: (item: unknown) => item is T, keyForRecord: (record: T) => string, keys = new Set<string>()): T[] {
  if (!Array.isArray(value)) throw unsupportedExport();
  return value.map((item: unknown, index) => {
    if (!isValid(item)) throw unsupportedExport(`${kind} ${index + 1} is not valid.`);
    const key = keyForRecord(item);
    if (keys.has(key)) throw unsupportedExport(`${kind} ${index + 1} repeats an earlier id.`);
    keys.add(key);
    return item;
  });
}

function assertConsistentComparisonReferences({ notes, observations, comparisons }: ImportedRecords): void {
  const observationsById = new Map(observations.map((observation) => [observation.id, observation]));
  const notesById = new Map(notes.map((note) => [note.id, note]));
  const usedObservationIds = new Set<string>();
  const broken = comparisons.findIndex((comparison) => !comparisonRunsAreConsistent(comparison, observationsById, notesById, usedObservationIds));
  if (broken >= 0) throw unsupportedExport(`Comparison ${broken + 1} does not match its linked records.`);
}

function comparisonRunsAreConsistent(comparison: ComparisonRecord, observations: ReadonlyMap<string, SessionObservation>, notes: ReadonlyMap<string, RefereeNote>, usedObservationIds: Set<string>): boolean {
  return [comparison.first, comparison.second].every((run) => hasConsistentComparisonRun(run, comparison.changedDimension, observations, notes, usedObservationIds));
}

function hasConsistentComparisonRun(run: ComparisonRecord["first"], changedDimension: ComparisonRecord["changedDimension"], observations: ReadonlyMap<string, SessionObservation>, notes: ReadonlyMap<string, RefereeNote>, usedObservationIds: Set<string>): boolean {
  if (!run.observationId) return true;
  const observation = observations.get(run.observationId);
  if (observation) return hasConsistentObservationReference(observation, run, changedDimension, usedObservationIds);
  const note = notes.get(run.observationId);
  return note !== undefined && note.sceneId === run.sceneId && (run.contentRevision === undefined || note.contentRevision === run.contentRevision);
}

function hasConsistentObservationReference(observation: SessionObservation, run: ComparisonRecord["first"], changedDimension: ComparisonRecord["changedDimension"], usedObservationIds: Set<string>): boolean {
  if (usedObservationIds.has(observation.id)) return false;
  if (!sameVariant(observation.variant, run.variant)) return false;
  if (!hasCompatibleRunDetails(observation, run)) return false;
  if (observation.comparisonDimension !== undefined && observation.comparisonDimension !== changedDimension) return false;
  usedObservationIds.add(observation.id);
  return observation.sceneId === run.sceneId;
}

function hasCompatibleRunDetails(observation: SessionObservation, run: ComparisonRecord["first"]): boolean {
  return [
    run.contentRevision === undefined || observation.contentRevision === run.contentRevision,
    optionalRunValueMatches(run.seed, observation.seed),
    optionalRunValueMatches(run.encounterScore, observation.encounterScore),
  ].every(Boolean);
}

function optionalRunValueMatches<T>(runValue: T | undefined, observationValue: T | undefined): boolean {
  return runValue === undefined || observationValue === undefined || runValue === observationValue;
}

function exportSchemaVersion(fields: Record<string, unknown>): 1 | 2 | undefined {
  return fields.schemaVersion === 1 || fields.schemaVersion === 2 ? fields.schemaVersion : undefined;
}

function hasValidExportFields(fields: Record<string, unknown>, schemaVersion: 1 | 2): fields is Record<string, unknown> & { exportedAt: string } {
  return hasOnlyKeys(fields, exportKeys(schemaVersion))
    && isTimestamp(fields.exportedAt)
    && hasValidExportSettings(fields.settings, schemaVersion);
}

function exportKeys(schemaVersion: 1 | 2): readonly string[] {
  return schemaVersion === 1
    ? ["schemaVersion", "exportedAt", "settings", "queue", "progress", "notes", "comparisons", "provenance"]
    : ["schemaVersion", "exportedAt", "settings", "queue", "progress", "notes", "observations", "comparisons", "provenance"];
}

function hasValidExportSettings(value: unknown, schemaVersion: 1 | 2): boolean {
  return schemaVersion === 1 ? isLegacyDeviceSettings(value) : isDeviceSettings(value);
}

function unsupportedExport(detail?: string): Error {
  return new Error(["Unsupported or corrupt Catflix export.", detail].filter(Boolean).join(" "));
}
