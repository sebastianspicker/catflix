import { lazy, Suspense, useState } from 'react';
import { CuratorPanel } from '../encounter/ui/CuratorPanel';
import { RefereeNotes } from '../encounter/ui/RefereeNotes';
import { SafetyGate } from '../encounter/ui/SafetyGate';
import { ObservationReceipt } from '../encounter/ui/ObservationReceipt';
import { CatDoodle } from '../ui/CatDoodle';
import { Rings } from '../ui/Rings';
import { LoadBoundary } from '../ui/LoadBoundary';
import { useModalDialog } from '../ui/useModalDialog';
import { ScenePoster } from '../catalogue/ui/ScenePoster';
import type { SceneId, VariantSelection } from '../domain';
import { type PendingSession } from './catalogueModel';
import { manifests, type CatalogueApp } from './useCatalogueApp';

const EvidencePanel = lazy(() => import('../research/EvidencePanel').then((module) => ({ default: module.EvidencePanel })));
const DataPanel = lazy(() => import('../catalogue/ui/DataPanel').then((module) => ({ default: module.DataPanel })));

/** A dialog that is still loading, or could not load; the owner can always close it. */
function PanelLoadState({ title, loading, failure, onClose, onRecoveryExport }: { title: string; loading: string; failure?: string; onClose: () => void; onRecoveryExport?: () => Promise<void> }) {
  const dialogRef = useModalDialog<HTMLElement>(onClose);
  const [exportFailed, setExportFailed] = useState(false);
  return <div className="modal-backdrop"><section ref={dialogRef} className="dialog data-dialog" role="dialog" aria-modal="true" aria-labelledby="panel-load-title" tabIndex={-1}>
    <header className="dialog-head"><button className="dialog-close" type="button" aria-label={`Close: ${title}`} onClick={onClose}>×</button><h2 id="panel-load-title">{title}</h2></header>
    {failure ? <>
      <p role="alert">{failure} Reload the page to try again.</p>
      <button className="primary-button" type="button" onClick={() => { window.location.reload(); }}>Reload page</button>
      {onRecoveryExport ? <button className="text-button" type="button" onClick={() => { setExportFailed(false); onRecoveryExport().catch(() => { setExportFailed(true); }); }}>Download recovery JSON</button> : null}
      {exportFailed ? <p role="alert">The recovery export failed. Local storage could not be read.</p> : null}
    </> : <p role="status">{loading}</p>}
  </section></div>;
}

function SessionOverlays({ app }: { app: CatalogueApp }) {
  const pending = app.pending;
  return <>
    {pending ? <SafetyGate sceneTitle={pending.manifest.catalogue.displayTitle} sceneDescription={pending.manifest.catalogue.note} preview={<ScenePoster posterUrl={pending.manifest.posterUrl} loading="eager" />} durationMs={pending.manifest.finiteDurationMs} sceneMotionMode={app.sceneMotionMode} onSceneMotionModeChange={app.changeSceneMotionMode} onCancel={app.cancelPreparing} onContinue={app.startSession} /> : null}
    {app.completed ? <RefereeNotes sceneTitle={app.completed.plan.manifest.catalogue.displayTitle} observedCat={app.completed.plan.setup.observedCat} physicalPlaySuggested={app.completed.physicalPlaySuggested ?? false} touchTimestamps={app.completed.touches} completed={app.completed.complete} offerRealToy={app.completed.complete || app.completed.plan.playbackMode === 'tablet-touch'} onClose={app.clearCompleted} onSave={app.saveNotes} /> : null}
    {app.savedObservation ? <ObservationReceipt observation={app.savedObservation} sceneTitle={manifests.find((item) => item.id === app.savedObservation?.sceneId)?.catalogue.displayTitle ?? app.savedObservation.sceneId} storageStatus={app.storageStatus} onClose={() => { app.closeReceipt(); }} onViewHistory={() => { app.closeReceipt(true); }} /> : null}
  </>;
}

function PanelOverlays({ app }: { app: CatalogueApp }) {
  const startCuratedScene = (id: SceneId, variant: VariantSelection, comparison?: PendingSession['comparison']) => { app.setCuratorOpen(false); const manifest = manifests.find((item) => item.id === id); if (manifest) app.prepare(manifest, variant, comparison); };
  const closeData = () => { app.setDataOpen(false); };
  const closeEvidence = () => { app.setEvidenceOpen(null); };
  return <>
    {app.curatorOpen ? <CuratorPanel manifests={manifests} onClose={() => { app.setCuratorOpen(false); }} onStart={startCuratedScene} /> : null}
    {app.dataOpen ? <LoadBoundary fallback={<PanelLoadState title="Your local record" loading="" failure="The local record panel could not open." onClose={closeData} onRecoveryExport={app.exportRecoveryData} />}><Suspense fallback={<PanelLoadState title="Your local record" loading="Opening your local record…" onClose={closeData} />}><DataPanel onClose={closeData} onExport={app.exportData} onRecoveryExport={app.exportRecoveryData} onPrepareImport={app.prepareImport} onDelete={({ store, key }) => app.deleteRecord({ kind: store === 'notes' ? 'note' : store === 'observations' ? 'observation' : 'comparison', id: key })} onDeleteDamaged={app.deleteDamagedRecords} history={app.recordHistory} loadState={app.recordHistoryLoaded ? 'complete' : app.hydration} storageStatus={app.storageStatus} /></Suspense></LoadBoundary> : null}
    {app.evidenceOpen ? <LoadBoundary fallback={<PanelLoadState title="The evidence" loading="" failure="The evidence could not open." onClose={closeEvidence} />}><Suspense fallback={<PanelLoadState title="The evidence" loading="Opening the evidence…" onClose={closeEvidence} />}><EvidencePanel key={app.evidenceOpen} initialTheme={app.evidenceOpen} onClose={closeEvidence} /></Suspense></LoadBoundary> : null}
    {app.refereesOpen ? <div className="modal-backdrop"><section ref={app.refereeDialogRef} className="dialog dialog-narrow referee-intro" role="dialog" aria-modal="true" aria-labelledby="referee-title" tabIndex={-1}><header className="dialog-head"><button className="dialog-close" type="button" aria-label="Close referees" onClick={() => { app.setRefereesOpen(false); }}>×</button><h2 id="referee-title">The referees</h2><p>Curated for three very serious viewers</p></header><div><strong>ARRI</strong><strong>OZZY</strong><strong>MIKA</strong></div><p>Separate raw observations. No profiles, rankings, or automatic preference scores.</p></section></div> : null}
  </>;
}

function QueueDrawer({ app }: { app: CatalogueApp }) {
  if (!app.queueOpen) return null;
  return <div className="queue-backdrop"><aside ref={app.queueDialogRef} className="queue-drawer" role="dialog" aria-modal="true" aria-label="Watchlist" tabIndex={-1}><header className="dialog-head"><button className="dialog-close" type="button" aria-label="Close watchlist" onClick={() => { app.setQueueOpen(false); }}>×</button><h2>Your watchlist</h2><p>Saved encounters</p></header>{app.queue.length ? <ol>{app.queue.map((id) => { const item = manifests.find((manifest) => manifest.id === id); if (!item) return null; return <li key={id}><button type="button" onClick={() => { app.setQueueOpen(false); app.prepare(item); }}><ScenePoster posterUrl={item.posterUrl} />{item.catalogue.displayTitle}</button><button type="button" aria-label={`Remove ${item.catalogue.displayTitle}`} onClick={() => { app.removeFromQueue(id); app.queueDialogRef.current?.focus({ preventScroll: true }); }}>Remove</button></li>; })}</ol> : <div className="empty-watchlist"><Rings><CatDoodle pose="curl" /></Rings><h3>Nothing lined up.</h3><p>Save a scene from the catalogue to find it here later.</p><button className="primary-button" type="button" onClick={() => { app.setQueueOpen(false); }}>Browse scenes</button><p>Adding a scene never starts playback.</p></div>}</aside></div>;
}

export function CatalogueOverlays({ app }: { app: CatalogueApp }) {
  return <><SessionOverlays app={app} /><PanelOverlays app={app} /><QueueDrawer app={app} /></>;
}
