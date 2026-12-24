import { lazy, Suspense } from 'react';
import { Catalogue } from './catalogue/ui/Catalogue';
import { CatalogueOverlays } from './app/CatalogueOverlays';
import { useCatalogueApp } from './app/useCatalogueApp';
import { LoadBoundary, LoadFailure } from './ui/LoadBoundary';
import { Rings } from './ui/Rings';
import { returnFocus } from './ui/useModalDialog';

const Player = lazy(() => import('./encounter/ui/Player').then((module) => ({ default: module.Player })));

export function App() {
  const app = useCatalogueApp();
  const content = app.active ? <LoadBoundary fallback={<LoadFailure title="The scene could not load" onBack={() => { app.abandonSession(); returnFocus(null); }} />}><Suspense fallback={<div className="player-loading" role="status"><Rings dot />Preparing the scene…</div>}><Player plan={app.active} onSceneMotionModeChange={app.changeSceneMotionMode} onExit={app.endSession} /></Suspense></LoadBoundary> : <Catalogue app={app}><CatalogueOverlays app={app} /></Catalogue>;
  return <>{app.persistenceError ? <div className="storage-warning persistence-alert" role="alert"><span>{app.persistenceError}</span><button className="secondary-button" type="button" onClick={app.dismissPersistenceError} aria-label="Dismiss local data alert">Dismiss</button></div> : null}{content}</>;
}
