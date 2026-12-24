import { useMemo, useRef, useState, type RefObject } from 'react';
import { comparisonBaselineVariant } from '../../domain';
import { useModalDialog } from '../../ui/useModalDialog';
import { listContentManifests } from '../model';
import { playHandoffLabel } from '../../ui/playHandoff';

const pageSize = 50;
type RecordStore = 'notes' | 'observations' | 'comparisons';
type ComparisonDimension = 'figureGround' | 'motion' | 'sound' | 'novelty';

interface VariantView { figureGround: string; motion: string; sound: string; novelty: string; }
interface ObservationView {
  id: string; sceneId: string; contentRevision: string; variant: VariantView; playbackMode: string;
  viewingDistanceBand: string; roomLightBand: string; soundEnabled: boolean; observedCat?: string;
  elapsedMs: number; endReason: string; acceptedContactTimestamps: readonly number[];
  comparisonDimension?: string; vocabulary: readonly string[]; safetyEvent?: string; physicalPlayHandoff: string; rawNote: string; confirmedAt: string;
}
interface NoteView {
  id: string; cat: string; sceneId: string; contentRevision: string; createdAt: string; rawNote: string;
  vocabulary: readonly string[]; touchTimestamps?: readonly number[];
}
interface ComparisonRunView { sceneId: string; contentRevision?: string; variant: VariantView; observationId?: string; }
interface ComparisonView { id: string; createdAt: string; first: ComparisonRunView; second: ComparisonRunView; changedDimension: ComparisonDimension; observation?: string; }

interface DataPanelHistory {
  notes: readonly NoteView[];
  observations: readonly ObservationView[];
  comparisons: readonly ComparisonView[];
  damaged: number;
}

interface ImportPreviewView {
  schemaVersion: 1 | 2;
  exportedAt: string;
  counts: { settings: number; queue: number; progress: number; notes: number; observations: number; comparisons: number; provenance: number };
  commit: () => Promise<void>;
}

interface DataPanelProps {
  onClose: () => void;
  onExport: () => Promise<void>;
  onRecoveryExport: () => Promise<void>;
  onPrepareImport: (_file: File) => Promise<ImportPreviewView>;
  onDelete: (_target: { store: RecordStore; key: string }) => Promise<void>;
  onDeleteDamaged: () => Promise<void>;
  history: DataPanelHistory;
  loadState: 'pending' | 'complete' | 'failed';
  storageStatus: { mode: 'persistent' | 'degraded'; message?: string };
}

const displayDate = (value: string) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : value;
};
const duration = (milliseconds: number) => `${Math.round(milliseconds / 1000)} sec`;
const variantSummary = (variant: VariantView) => `${variant.figureGround} contrast · ${variant.motion} motion · ${variant.novelty}`;
const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const sceneTitles = new Map<string, string>(listContentManifests().map((manifest) => [manifest.id, manifest.catalogue.displayTitle]));
const sceneTitle = (id: string) => sceneTitles.get(id) ?? id;
const endReasonLabels: Record<string, string> = { completed: 'Encounter completed', 'owner-ended': 'Owner ended', 'cat-left': 'Cat left', 'safety-stop': 'Safety stop' };
const endReasonLabel = (reason: string) => endReasonLabels[reason] ?? reason;
const listSummary = (items: readonly string[]) => items.length ? items.join(', ') : 'None recorded';

function LoadMore({ visible, total, onLoad }: { visible: number; total: number; onLoad: () => void }) {
  return visible < total ? <button className="history-load secondary-button" type="button" onClick={onLoad}>Load {pageSize} more</button> : null;
}

interface DeleteActions {
  confirming: string | null; cancelled: string | null; pendingKey: string | null;
  onAskDelete: (_key: string) => void; onCancelDelete: () => void; onDelete: (_target: { store: RecordStore; key: string }) => Promise<void>;
}

// The focused button is replaced when the question opens or closes, so the focus moves to its successor.
function DeleteControl({ id, label, name, store, confirming, cancelled, pendingKey, onAskDelete, onCancelDelete, onDelete }: DeleteActions & {
  id: string; label: string; name: string; store: RecordStore;
}) {
  const key = `${store}:${id}`;
  const pending = pendingKey !== null;
  if (confirming !== key) return <button className="record-delete" type="button" autoFocus={cancelled === key} aria-label={`Delete ${label}: ${name}`} disabled={pending} onClick={() => { onAskDelete(key); }}>Delete</button>;
  return <span className="delete-confirm" role="group" aria-label={`Confirm deletion of ${label}: ${name}`}>
    <span>This removes only this record.</span>
    <button type="button" autoFocus disabled={pending} onClick={onCancelDelete}>Cancel</button>
    <button type="button" disabled={pending} onClick={() => { void onDelete({ store, key: id }); }}>{pending ? 'Deleting…' : `Delete ${label}`}</button>
  </span>;
}

function DamagedRecords({ count, confirming, cancelled, pendingKey, onAskDelete, onCancelDelete, onDelete }: Omit<DeleteActions, 'onDelete'> & {
  count: number; onDelete: () => Promise<void>;
}) {
  const pending = pendingKey !== null;
  const summary = count === 0 ? 'Some records are damaged.' : count === 1 ? '1 damaged record is hidden.' : `${count} damaged records are hidden.`;
  return <div className="plain-language">
    <p>Download the recovery export first if you want to keep them.</p>
    <span>{summary} </span>
    {confirming !== 'damaged'
      ? <button className="record-delete" type="button" autoFocus={cancelled === 'damaged'} disabled={pending} onClick={() => { onAskDelete('damaged'); }}>Delete damaged records</button>
      : <span className="delete-confirm" role="group" aria-label="Confirm deletion of damaged records">
        <span>This removes only the damaged records.</span>
        <button type="button" autoFocus disabled={pending} onClick={onCancelDelete}>Cancel</button>
        <button type="button" disabled={pending} onClick={() => { void onDelete(); }}>{pending ? 'Deleting…' : 'Delete damaged records'}</button>
      </span>}
  </div>;
}

function ObservationHistory({ records, comparisons, visible, ...actions }: DeleteActions & {
  records: readonly ObservationView[]; comparisons: readonly ComparisonView[]; visible: number;
}) {
  if (!records.length) return <p className="history-empty">No saved observations yet. Confirm a session record to place it here.</p>;
  const paired = new Set(comparisons.filter((comparison) => comparison.first.observationId && comparison.second.observationId).flatMap((comparison) => [comparison.first.observationId, comparison.second.observationId]));
  return <ol className="record-list">{records.slice(0, visible).map((record) => <li key={record.id}>
    <header><span>{displayDate(record.confirmedAt)}</span><strong>{sceneTitle(record.sceneId)}</strong><small>{record.observedCat ?? 'No cat selected'} · {endReasonLabel(record.endReason)}</small></header>
    {record.comparisonDimension && !record.observedCat && !paired.has(record.id) ? <p className="comparison-boundary">Not paired: no cat was recorded for this comparison run.</p> : null}
    <details><summary>Review observation details</summary><dl>
      <div><dt>Context</dt><dd>{record.playbackMode} · {record.viewingDistanceBand} · {record.roomLightBand} · {duration(record.elapsedMs)}</dd></div>
      <div><dt>Vocabulary</dt><dd>{listSummary(record.vocabulary)}</dd></div>
      <div><dt>Contacts</dt><dd>{record.acceptedContactTimestamps.length} accepted target contacts</dd></div>
      <div><dt>Variants</dt><dd>{variantSummary(record.variant)}</dd></div>
      <div><dt>Sound</dt><dd>{record.soundEnabled ? 'Sound: played' : 'Sound: muted'}</dd></div>
      <div><dt>Revision</dt><dd>{record.contentRevision}</dd></div>
      <div><dt>Safety event</dt><dd>{record.safetyEvent || 'None recorded'}</dd></div>
      <div><dt>Real play afterwards</dt><dd>{playHandoffLabel(record.physicalPlayHandoff)}</dd></div>
      <div><dt>Raw note</dt><dd className="literal-note">{record.rawNote || 'No raw note recorded.'}</dd></div>
    </dl></details>
    <DeleteControl id={record.id} label="observation" name={`${sceneTitle(record.sceneId)}, ${displayDate(record.confirmedAt)}`} store="observations" {...actions} />
  </li>)}</ol>;
}

function LegacyNoteHistory({ records, visible, ...actions }: DeleteActions & { records: readonly NoteView[]; visible: number }) {
  if (!records.length) return <p className="history-empty">No imported legacy notes are stored.</p>;
  return <ol className="record-list">{records.slice(0, visible).map((record) => <li key={record.id}>
    <header><span>{displayDate(record.createdAt)}</span><strong>{sceneTitle(record.sceneId)}</strong><small>{record.cat} · imported legacy note</small></header>
    <details><summary>Review legacy note details</summary><dl>
      <div><dt>Vocabulary</dt><dd>{listSummary(record.vocabulary)}</dd></div>
      <div><dt>Contacts</dt><dd>{record.touchTimestamps?.length ?? 0} recorded timestamps</dd></div>
      <div><dt>Revision</dt><dd>{record.contentRevision}</dd></div>
      <div><dt>Raw note</dt><dd className="literal-note">{record.rawNote || 'No raw note recorded.'}</dd></div>
    </dl></details>
    <DeleteControl id={record.id} label="note" name={`${sceneTitle(record.sceneId)}, ${displayDate(record.createdAt)}`} store="notes" {...actions} />
  </li>)}</ol>;
}

function ComparisonSide({ name, run, showSound, observations, notes }: { name: 'A' | 'B'; run: ComparisonRunView; showSound: boolean; observations: Map<string, ObservationView>; notes: Map<string, NoteView> }) {
  const observation = run.observationId ? observations.get(run.observationId) : undefined;
  const legacyNote = run.observationId ? notes.get(run.observationId) : undefined;
  return <div className="comparison-side"><b>{name}</b><span>{variantSummary(run.variant)}{showSound ? ` · sound ${run.variant.sound}` : ''}</span><strong>{observation ? 'Observation recorded' : legacyNote ? 'Legacy note recorded' : 'Missing'}</strong>
    {observation ? <small>{displayDate(observation.confirmedAt)} · {observation.observedCat ?? 'No cat selected'} · {endReasonLabel(observation.endReason)}</small> : null}
    {legacyNote ? <small>{displayDate(legacyNote.createdAt)} · {legacyNote.cat}</small> : null}
  </div>;
}

function comparisonSides(record: ComparisonView): readonly [ComparisonRunView, ComparisonRunView] {
  return record.first.variant[record.changedDimension] === comparisonBaselineVariant[record.changedDimension]
    ? [record.first, record.second]
    : [record.second, record.first];
}

function ComparisonHistory({ records, history, visible, ...actions }: DeleteActions & {
  records: readonly ComparisonView[]; history: DataPanelHistory; visible: number;
}) {
  const observations = useMemo(() => new Map(history.observations.map((record) => [record.id, record])), [history.observations]);
  const notes = useMemo(() => new Map(history.notes.map((record) => [record.id, record])), [history.notes]);
  if (!records.length) return <p className="history-empty">No comparison runs are stored. A and B remain separate owner-started sessions.</p>;
  return <ol className="record-list">{records.slice(0, visible).map((record) => {
    const [sideA, sideB] = comparisonSides(record);
    return <li key={record.id}>
      <header><span>{displayDate(record.createdAt)}</span><strong>{sceneTitle(record.first.sceneId)}</strong><small>{record.changedDimension} comparison</small></header>
      <div className="comparison-pair"><ComparisonSide name="A" run={sideA} showSound={record.changedDimension === 'sound'} observations={observations} notes={notes} /><ComparisonSide name="B" run={sideB} showSound={record.changedDimension === 'sound'} observations={observations} notes={notes} /></div>
      {record.observation ? <details><summary>Review comparison note</summary><p className="literal-note">{record.observation}</p></details> : null}
      <p className="comparison-boundary">Recorded links only. Catflix does not infer a winner, preference, engagement, or welfare.</p>
      <DeleteControl id={record.id} label="comparison" name={`${sceneTitle(record.first.sceneId)}, ${displayDate(record.createdAt)}`} store="comparisons" {...actions} />
    </li>;
  })}</ol>;
}

function ImportPreview({ preview, pending, onCancel, onConfirm }: { preview: ImportPreviewView; pending: boolean; onCancel: () => void; onConfirm: () => Promise<void> }) {
  return <section className="import-preview" aria-labelledby="import-preview-title">
    <h3 id="import-preview-title">Import preview</h3>
    <p>Schema v{preview.schemaVersion} · exported {displayDate(preview.exportedAt)}</p>
    <dl>{Object.entries(preview.counts).map(([store, count]) => <div key={store}><dt>{store}</dt><dd>{count}</dd></div>)}</dl>
    <p className="import-warning"><strong>Confirmation replaces all seven local stores.</strong> Export the current record first if you may need it again.</p>
    <div className="modal-actions"><button className="text-button" type="button" disabled={pending} onClick={onCancel}>Cancel</button><button className="primary-button" type="button" disabled={pending} onClick={() => { void onConfirm(); }}>{pending ? 'Replacing…' : 'Confirm replacement'}</button></div>
  </section>;
}

function useDataPanelController({ onClose, onExport, onRecoveryExport, onPrepareImport, onDelete, onDeleteDamaged, history }: DataPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLElement>(null);
  const [view, setView] = useState<RecordStore>('observations');
  const [limits, setLimits] = useState<Record<RecordStore, number>>({ observations: pageSize, notes: pageSize, comparisons: pageSize });
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState<ImportPreviewView | null>(null);
  const [importPending, setImportPending] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [cancelled, setCancelled] = useState<string | null>(null);
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [exportRefused, setExportRefused] = useState(false);
  const askDelete = (key: string) => { setCancelled(null); setConfirming(key); };
  const cancelDelete = () => { setCancelled(confirming); setConfirming(null); };
  const showView = (next: RecordStore) => { setCancelled(null); setConfirming(null); setView(next); };
  const dialogRef = useModalDialog<HTMLElement>(() => {
    if (importPending || pendingKey !== null) return;
    if (confirming !== null) cancelDelete();
    else onClose();
  });
  const observations = useMemo(() => [...history.observations].sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt) || b.id.localeCompare(a.id)), [history.observations]);
  const notes = useMemo(() => [...history.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)), [history.notes]);
  const comparisons = useMemo(() => [...history.comparisons].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)), [history.comparisons]);
  const exportFile = async () => { try { await onExport(); setStatus('Export complete. A local JSON copy was downloaded.'); } catch (error) { if (error instanceof Error && error.name === 'DamagedRecordsError') setExportRefused(true); setStatus((error instanceof Error && error.message) || 'Export failed. Local storage could not be read.'); } };
  const recoveryFile = async () => {
    try { await onRecoveryExport(); setStatus('Recovery export downloaded. This copy may exceed normal import limits; keep it before deleting records to restore capacity.'); }
    catch (error) { setStatus((error instanceof Error && error.message) || 'Recovery export failed. Local storage could not be read.'); }
  };
  const previewFile = async (file?: File) => {
    if (!file) return;
    setPreview(null);
    setImportPending(true);
    try { setPreview(await onPrepareImport(file)); setStatus('Import validated. Review the replacement summary before confirming.'); }
    catch (error) { setStatus(`Import failed. Existing local records were not changed. ${error instanceof Error ? error.message : 'The file may be corrupt or unsupported.'}`); }
    finally { setImportPending(false); if (inputRef.current) inputRef.current.value = ''; }
  };
  const confirmImport = async () => {
    if (!preview) return;
    setImportPending(true);
    try { await preview.commit(); setStatus('Import complete. Reloading the committed local record.'); }
    catch { setStatus('Import failed during replacement. Existing local records were not changed.'); setImportPending(false); }
  };
  const deleteRecord = async (target: { store: RecordStore; key: string }) => {
    const key = `${target.store}:${target.key}`;
    setPendingKey(key);
    try { await onDelete(target); setStatus('Record deleted. Linked records were retained.'); }
    catch { setStatus('Delete failed. Check the list: another tab may already have deleted this record.'); }
    finally { setPendingKey(null); setConfirming(null); historyRef.current?.focus({ preventScroll: true }); }
  };
  const deleteDamaged = async () => {
    setPendingKey('damaged');
    try { await onDeleteDamaged(); setExportRefused(false); setStatus('Damaged records deleted.'); }
    catch { setStatus('Delete failed. The damaged records were not removed.'); }
    finally { setPendingKey(null); setConfirming(null); historyRef.current?.focus({ preventScroll: true }); }
  };
  const totals = { observations: observations.length, notes: notes.length, comparisons: comparisons.length };
  return {
    askDelete, cancelDelete, cancelled, comparisons, confirming, confirmImport, deleteDamaged, deleteRecord, exportRefused, dialogRef, exportFile, historyRef, recoveryFile,
    importPending, inputRef, limits, notes, observations, pendingKey, preview, previewFile, setLimits, setPreview,
    setStatus, showView, status, totals, view,
  };
}

function DataActions({ degraded, pending, inputRef, onExport }: { degraded: boolean; pending: boolean; inputRef: RefObject<HTMLInputElement | null>; onExport: () => Promise<void> }) {
  const exportDescription = degraded ? 'Unavailable for this page. Reload to retry local storage.' : 'Download a lossless, versioned copy.';
  const importDescription = degraded ? 'Unavailable for this page. Reload to retry local storage.' : 'Validate a Catflix export before replacing anything.';
  return <>
    <div className="data-actions">
      <button type="button" disabled={degraded || pending} onClick={() => { void onExport(); }}><strong>Export JSON</strong><span>{exportDescription}</span></button>
      <button type="button" disabled={degraded || pending} onClick={() => { inputRef.current?.click(); }}><strong>Preview import</strong><span>{importDescription}</span></button>
    </div>
    <p className="plain-language">Safari deletes this data if you use it for seven days without opening Catflix. Export a copy regularly, or add Catflix to your Home Screen.</p>
  </>;
}

function HistoryPane({ controller, history }: { controller: ReturnType<typeof useDataPanelController>; history: DataPanelHistory }) {
  const common = {
    confirming: controller.confirming,
    cancelled: controller.cancelled,
    pendingKey: controller.pendingKey,
    onAskDelete: controller.askDelete,
    onCancelDelete: controller.cancelDelete,
    onDelete: controller.deleteRecord,
  };
  let content;
  if (controller.view === 'observations') content = <ObservationHistory records={controller.observations} comparisons={history.comparisons} visible={controller.limits.observations} {...common} />;
  else if (controller.view === 'notes') content = <LegacyNoteHistory records={controller.notes} visible={controller.limits.notes} {...common} />;
  else content = <ComparisonHistory records={controller.comparisons} history={history} visible={controller.limits.comparisons} {...common} />;
  const labels: Record<RecordStore, string> = { observations: 'Observations', notes: 'Legacy notes', comparisons: 'Comparisons' };
  const total = controller.totals[controller.view];
  // Only the count is announced; a live list would be read out record by record.
  return <section ref={controller.historyRef} className="history-view" tabIndex={-1} aria-label={labels[controller.view]}>
    <p className="visually-hidden" aria-live="polite">{`Showing ${Math.min(controller.limits[controller.view], total)} of ${total}`}</p>
    {content}
    <LoadMore visible={controller.limits[controller.view]} total={total} onLoad={() => { controller.setLimits((current) => ({ ...current, [controller.view]: current[controller.view] + pageSize })); }} />
  </section>;
}

export function DataPanel(props: DataPanelProps) {
  const { history, loadState, storageStatus, onClose } = props;
  const controller = useDataPanelController(props);
  const storageDegraded = storageStatus.mode === 'degraded';
  return <div className="modal-backdrop" role="presentation"><section ref={controller.dialogRef} className="dialog data-dialog" role="dialog" aria-modal="true" aria-labelledby="data-title" tabIndex={-1}>
    <header className="dialog-head"><button className="dialog-close" type="button" aria-label="Close local data" disabled={controller.importPending || controller.pendingKey !== null} onClick={onClose}>×</button><h2 id="data-title">Your local record</h2><p>On this device</p></header>
    <p className="plain-language">Catflix has no account, server, analytics, or cloud sync. {loadState === 'complete' ? `${counted(history.observations.length, 'observation')}, ${counted(history.notes.length, 'legacy note')}, and ${counted(history.comparisons.length, 'comparison')} are ${storageDegraded ? 'kept only until this page closes' : 'stored in this browser profile'}.` : null}</p>
    {loadState === 'pending' ? <p className="plain-language" role="status">Loading your records…</p> : null}
    {storageDegraded ? <p className="plain-language" role="alert">Local storage could not be opened. Records saved earlier are not shown here, and nothing was deleted. Close other Catflix tabs, then reload the page.</p> : null}
    {loadState === 'failed' ? <p className="plain-language" role="alert">Records could not be loaded. Reload the page to try again.</p> : null}
    {history.damaged > 0 || controller.exportRefused ? <DamagedRecords count={history.damaged} confirming={controller.confirming} cancelled={controller.cancelled} pendingKey={controller.pendingKey} onAskDelete={controller.askDelete} onCancelDelete={controller.cancelDelete} onDelete={controller.deleteDamaged} /> : null}
    <DataActions degraded={storageDegraded} pending={controller.importPending} inputRef={controller.inputRef} onExport={controller.exportFile} />
    <p className="import-status" role="status">{controller.status}</p>
    <details className="recovery-export"><summary>Recovery export</summary><p>A normal export holds up to 5 MiB and a limited number of records. The recovery export keeps every stored record, including damaged ones. It may not import again. Keep a copy before you delete records.</p><button className="secondary-button" type="button" disabled={storageDegraded || controller.importPending} onClick={() => { void controller.recoveryFile(); }}>Download recovery JSON</button></details>
    <input ref={controller.inputRef} className="visually-hidden" type="file" accept="application/json,.json" aria-label="Choose Catflix JSON import file" tabIndex={-1} onChange={(event) => { void controller.previewFile(event.target.files?.[0]); }} />
    {controller.preview ? <ImportPreview preview={controller.preview} pending={controller.importPending} onCancel={() => { controller.setPreview(null); controller.setStatus('Import cancelled. Existing local records were not changed.'); }} onConfirm={controller.confirmImport} /> : null}
    {loadState === 'complete' ? <>
      <div className="history-tabs" role="group" aria-label="Local record views">
        <button type="button" aria-pressed={controller.view === 'observations'} onClick={() => { controller.showView('observations'); }}>Observations <span>{controller.observations.length}</span></button>
        <button type="button" aria-pressed={controller.view === 'notes'} onClick={() => { controller.showView('notes'); }}>Legacy notes <span>{controller.notes.length}</span></button>
        <button type="button" aria-pressed={controller.view === 'comparisons'} onClick={() => { controller.showView('comparisons'); }}>Comparisons <span>{controller.comparisons.length}</span></button>
      </div>
      <HistoryPane controller={controller} history={history} />
    </> : null}
  </section></div>;
}
