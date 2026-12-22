import type { AssetProvenance } from "../catalogue/model/contentManifest";
import type { SceneId } from "../domain";
import { createLocalDataBackend, openLocalDatabase, storeNames } from "./indexedDb";
import type { LocalDataAdmission, LocalDataBackend, LocalDataState, StoreName } from "./indexedDb";
import {
  decodeExport,
  exportLocalData,
  exportRecoveryLocalData,
  saveProvenance,
  sourceSchemaVersionFor,
  toStoreReplacements,
} from "./localExportCodec";
import { assertImportCapacity, assertMutationCapacity, localDataCounts } from "./localDataCapacity";
import {
  asRecord,
  cloneValue,
  isDeviceSettings,
  isProgressRecord,
  isQueueItem,
  normalizeSettings,
} from "./records";
import { deleteDamagedRecords, deleteRecord, listRecordHistory, saveObservationWithComparison } from "./recordHistory";
import type {
  CatflixDataExport,
  DeviceSettings,
  ImportPreview,
  LocalRecordHistory,
  ProgressRecord,
  QueueItem,
  RecordDeletionTarget,
  SessionObservation,
  StorageStatus,
} from "./types";

export interface LocalRepository {
  getSettings(): Promise<DeviceSettings>;
  setSettings(settings: DeviceSettings): Promise<void>;
  getQueue(): Promise<QueueItem[]>;
  changeQueue(added: readonly QueueItem[], removed: readonly SceneId[]): Promise<void>;
  getProgress(sceneId: SceneId): Promise<ProgressRecord | undefined>;
  saveProgress(progress: ProgressRecord): Promise<void>;
  listRecordHistory(): Promise<LocalRecordHistory>;
  saveObservationWithComparison(observation: SessionObservation): Promise<LocalRecordHistory>;
  deleteRecord(target: RecordDeletionTarget): Promise<LocalRecordHistory>;
  deleteDamagedRecords(): Promise<LocalRecordHistory>;
  saveProvenance(assets: readonly AssetProvenance[]): Promise<void>;
  exportData(): Promise<CatflixDataExport>;
  exportRecoveryData(): Promise<CatflixDataExport>;
  prepareImport(data: unknown): ImportPreview;
  commitImport(preview: ImportPreview): Promise<void>;
  getStorageStatus(): StorageStatus;
  subscribeStorageStatus(listener: (status: StorageStatus) => void): () => void;
}

/** `motionWithoutChoice` is the scene motion that applies, and is exported, as long as the owner has not chosen one. */
export function createLocalRepository(motionWithoutChoice: () => DeviceSettings["sceneMotionMode"] = () => "standard"): LocalRepository {
  const backend = createLocalDataBackend(keyFor, openLocalDatabase, admitLocalData);
  const preparedImports = new WeakMap<ImportPreview, CatflixDataExport>();
  return {
    async getSettings() { return normalizeSettings(await backend.get<unknown>("settings", "device"), motionWithoutChoice()); },
    setSettings: (settings) => isDeviceSettings(settings) ? backend.put("settings", cloneValue(settings)) : Promise.reject(new Error("Invalid device settings.")),
    // The database returns entries by key, so the order they were added in has to be restored here.
    async getQueue() { return (await backend.values<QueueItem>("queue")).filter(isQueueItem).sort((left, right) => Date.parse(left.addedAt) - Date.parse(right.addedAt)); },
    changeQueue: (added, removed) => added.every(isQueueItem) ? changeQueue(backend, added, removed) : Promise.reject(new Error("Invalid queue item.")),
    async getProgress(sceneId) { const value = await backend.get<ProgressRecord>("progress", sceneId); return value && isProgressRecord(value) ? value : undefined; },
    saveProgress: (progress) => isProgressRecord(progress) ? backend.put("progress", progress) : Promise.reject(new Error("Invalid progress record.")),
    async listRecordHistory() { return listRecordHistory(backend); },
    async saveObservationWithComparison(observation) { return saveObservationWithComparison(backend, observation); },
    async deleteRecord(target) { return deleteRecord(backend, target); },
    async deleteDamagedRecords() { return deleteDamagedRecords(backend); },
    saveProvenance: (assets) => saveProvenance(backend, assets),
    async exportData() { return exportLocalData(backend, motionWithoutChoice()); },
    async exportRecoveryData() { return exportRecoveryLocalData(backend, motionWithoutChoice()); },
    prepareImport(data) {
      const sourceSchemaVersion = sourceSchemaVersionFor(data);
      const decoded = decodeExport(data, motionWithoutChoice());
      const preview: ImportPreview = { sourceSchemaVersion, targetSchemaVersion: 2, exportedAt: decoded.exportedAt, counts: localDataCounts(decoded) };
      preparedImports.set(preview, decoded);
      return preview;
    },
    async commitImport(preview) {
      const decoded = preparedImports.get(preview);
      if (!decoded) throw new Error("This import preview was not prepared by this local repository.");
      await backend.replaceAll(toStoreReplacements(decoded));
      preparedImports.delete(preview);
    },
    getStorageStatus: () => backend.getStatus(),
    subscribeStorageStatus: (listener) => backend.subscribeStatus(listener),
  };
}

// Writes only what this tab changed, so entries stored by another tab or an import stay.
function changeQueue(backend: LocalDataBackend, added: readonly QueueItem[], removed: readonly SceneId[]): Promise<void> {
  return backend.transact(["queue"], (transaction) => {
    const stored = transaction.values<QueueItem>("queue");
    stored.filter((item) => removed.includes(item.sceneId)).forEach((item) => { transaction.delete("queue", item.id); });
    const queued = new Set(stored.filter(isQueueItem).map((item) => item.sceneId));
    added.filter((item) => !queued.has(item.sceneId)).forEach((item) => { transaction.put("queue", item); });
  });
}

const capacityTimestamp = "2000-01-01T00:00:00.000Z";

const admitLocalData: LocalDataAdmission = (current, next, operation) => {
  const nextData = capacityData(next);
  if (operation === "replacement") { assertImportCapacity(nextData); return; }
  assertMutationCapacity(capacityData(current), nextData, addsRecord(current, next));
};

function capacityData(state: LocalDataState): CatflixDataExport {
  const values = <T>(store: StoreName): T[] => [...(state.get(store)?.values() ?? [])] as T[];
  return {
    schemaVersion: 2,
    exportedAt: capacityTimestamp,
    settings: normalizeSettings(state.get("settings")?.get("device")),
    queue: values("queue"),
    progress: values("progress"),
    notes: values("notes"),
    observations: values("observations"),
    comparisons: values("comparisons"),
    provenance: values("provenance"),
  };
}

function addsRecord(current: LocalDataState, next: LocalDataState): boolean {
  return storeNames.some((store) => [...(next.get(store)?.keys() ?? [])].some((key) => !current.get(store)?.has(key)));
}

function keyFor(store: StoreName, value: unknown): string {
  const record = asRecord(value) ?? {};
  if (store === "settings") return "device";
  if (store === "progress") return typeof record.sceneId === "string" ? record.sceneId : "unknown";
  if (typeof record.id === "string") return record.id;
  return typeof record.assetId === "string" ? record.assetId : crypto.randomUUID();
}
