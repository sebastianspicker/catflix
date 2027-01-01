import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { CatalogueRhythmFilter, CatalogueSubjectFilter, CatalogueThemeFilter, ContentManifest } from '../model';
import type { SceneId } from '../../domain';
import type { EvidenceThemeId } from '../../research/evidence';
import { EvidenceSection } from '../../research/EvidenceSection';
import { CatDoodle } from '../../ui/CatDoodle';
import { Wordmark } from '../../ui/Logo';
import { Rings } from '../../ui/Rings';
import { publicUrl } from '../../paths';
import { ScenePoster } from './ScenePoster';

/** State and commands the catalogue renders; application composition owns their implementation. */
interface CatalogueViewModel {
  addToQueue: (id: SceneId) => void;
  filtered: readonly ContentManifest[];
  rhythm: CatalogueRhythmFilter;
  prepare: (manifest: ContentManifest) => void;
  progress: Partial<Record<SceneId, number>>;
  queue: readonly SceneId[];
  queuedSeconds: number;
  resumable: readonly ContentManifest[];
  setCuratorOpen: (open: boolean) => void;
  setDataOpen: (open: boolean) => void;
  setEvidenceOpen: (theme: EvidenceThemeId) => void;
  setRhythm: (value: CatalogueRhythmFilter) => void;
  setQueueOpen: (open: boolean) => void;
  setRefereesOpen: (open: boolean) => void;
  setSubject: (value: CatalogueSubjectFilter) => void;
  setTheme: (value: CatalogueThemeFilter) => void;
  storageStatus: { mode: 'persistent' | 'degraded'; message?: string };
  subject: CatalogueSubjectFilter;
  theme: CatalogueThemeFilter;
}

const durationLabel = (milliseconds: number) => `${Math.floor(milliseconds / 60_000)}:${String(Math.floor(milliseconds / 1000) % 60).padStart(2, '0')}`;

const counted = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;
// A session stopped within the first percent still shows as started.
const percentElapsed = (share: number) => Math.max(1, Math.floor(share * 100));
/** Every scene leads in turn, one day each, so none is favoured. */
const localDay = (now = new Date()) => Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);

function SceneEntry({ app, manifest, lead = false }: { app: CatalogueViewModel; manifest: ContentManifest; lead?: boolean }) {
  const { addToQueue, prepare, queue } = app;
  const title = manifest.catalogue.displayTitle;
  const queued = queue.includes(manifest.id);
  const queueLabel = queued ? 'In watchlist' : '+ Watchlist';
  return <article className={lead ? 'scene scene-lead' : 'scene'}>
    <button className="scene-picture" type="button" onClick={() => { prepare(manifest); }} aria-label={`Prepare ${title}`}><ScenePoster posterUrl={manifest.posterUrl} loading={lead ? 'eager' : 'lazy'} /></button>
    <div className="scene-panel">
      {lead ? <Rings className="scene-rings" dot><CatDoodle pose="watch" /></Rings> : null}
      <div className="scene-copy"><h3>{title}</h3><p><b>{durationLabel(manifest.finiteDurationMs)}</b>{manifest.catalogue.note}</p></div>
      <div className="scene-actions"><button className="primary-button" type="button" aria-label={`Prepare ${title}`} onClick={() => { prepare(manifest); }}>Prepare</button><button className="secondary-button" type="button" aria-label={`${queueLabel}: ${title}`} aria-disabled={queued} onClick={() => { if (!queued) addToQueue(manifest.id); }}>{queueLabel}</button></div>
    </div>
  </article>;
}

function CatalogueGrid({ app }: { app: CatalogueViewModel }) {
  const { filtered, rhythm, setRhythm, setSubject, setTheme, subject, theme } = app;
  const resetFilters = () => { setTheme('all'); setSubject('all'); setRhythm('all'); };
  const [filtersOpen, setFiltersOpen] = useState(false);
  // Kept from when the page opened, so the page never rearranges itself at midnight.
  const [day] = useState(localDay);
  const lead = filtered[day % filtered.length];
  return <section id="scenes" className="catalogue-section" aria-labelledby="scenes-title">
    <h2 id="scenes-title" className="visually-hidden">Six finite, supervised encounters</h2>
    <div className="catalogue-filter-bar">
      <button className="filter-toggle secondary-button" type="button" aria-expanded={filtersOpen} aria-controls="catalogue-filters" onClick={() => { setFiltersOpen(!filtersOpen); }}>Filters <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false"><path d="m3 5 5 5 5-5" /></svg></button>
      <div id="catalogue-filters" className="filter-deck" data-open={filtersOpen} role="group" aria-label="Catalogue filters">
        <label>Theme<select value={theme} onChange={(event) => { setTheme(event.target.value as CatalogueThemeFilter); }}>{([['all', 'All'], ['nature', 'Nature'], ['inside', 'Inside']] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Subject<select value={subject} onChange={(event) => { setSubject(event.target.value as CatalogueSubjectFilter); }}>{([['all', 'All'], ['bird', 'Birds'], ['fish', 'Fish'], ['insect', 'Bugs'], ['object', 'Objects'], ['mammal', 'Mice']] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>Rhythm<select value={rhythm} onChange={(event) => { setRhythm(event.target.value as CatalogueRhythmFilter); }}>{([['all', 'All'], ['flowing', 'Flowing'], ['intermittent', 'Intermittent'], ['grounded', 'Grounded']] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      <p className="catalogue-count" aria-live="polite">{counted(filtered.length, 'scene')}</p>
    </div>
    {lead ? <div className="programme">
      <SceneEntry key={lead.id} app={app} manifest={lead} lead />
      {filtered.filter((manifest) => manifest !== lead).map((manifest) => <SceneEntry key={manifest.id} app={app} manifest={manifest} />)}
    </div> : <div className="catalogue-empty" role="status"><Rings /><div><strong>No scenes found</strong><p>These filters do not overlap. Reset them to see the full programme.</p><button className="primary-button" type="button" onClick={resetFilters}>Reset filters</button></div></div>}
    <p className="catalogue-setup-note">Every encounter starts with a setup check. Nothing plays automatically.</p>
  </section>;
}

function ResumeSection({ app }: { app: CatalogueViewModel }) {
  const { prepare, progress, queue, queuedSeconds, resumable, setQueueOpen } = app;
  return <section className="continue-section" aria-labelledby="continue-title">
    <div className="continue-heading"><h2 id="continue-title">Start again, or pick something new.</h2><p>Scenes you stopped early.<br />They restart only when you say so.</p></div>
    <div className="continue-stack">
      {resumable.length ? resumable.map((manifest) => <button type="button" key={manifest.id} onClick={() => { prepare(manifest); }}><Rings progress={(progress[manifest.id] ?? 0)} /><span className="continue-copy"><span>Earlier progress</span><strong>{manifest.catalogue.displayTitle}</strong><small>{percentElapsed(progress[manifest.id] ?? 0)}% elapsed · restarts from the beginning</small></span></button>) : <div className="nothing-progress"><Rings /><p className="continue-copy"><strong>Nothing unfinished</strong><small>A finished or stopped encounter never continues by itself.</small></p></div>}
      <button type="button" onClick={() => { setQueueOpen(true); }}><Rings dot={queue.length > 0} /><span className="continue-copy"><span>Your watchlist</span><strong>{counted(queue.length, 'encounter')} · {Math.round(queuedSeconds)} sec</strong><small>Nothing starts automatically.</small></span></button>
    </div>
  </section>;
}

function Navigation({ app, onNavigate }: { app: CatalogueViewModel; onNavigate: () => void }) {
  const { queue, setCuratorOpen, setDataOpen, setQueueOpen } = app;
  return <><a href="#scenes" aria-current="page" onClick={onNavigate}>Scenes</a><button type="button" onClick={() => { onNavigate(); setQueueOpen(true); }}>Watchlist <b>{queue.length}</b></button><button type="button" onClick={() => { onNavigate(); setDataOpen(true); }}>Your records</button><button type="button" onClick={() => { onNavigate(); setCuratorOpen(true); }}>Curator</button></>;
}

export function Catalogue({ app, children }: { app: CatalogueViewModel; children?: ReactNode }) {
  const { setEvidenceOpen, setRefereesOpen, storageStatus } = app;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenu = () => {
    const button = menuButtonRef.current;
    if (menuOpen && button && button.getClientRects().length > 0) button.focus({ preventScroll: true });
    setMenuOpen(false);
  };
  useEffect(() => {
    if (!menuOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      const button = menuButtonRef.current;
      if (event.key !== 'Escape' || !button || button.getClientRects().length === 0) return;
      event.preventDefault();
      button.focus({ preventScroll: true });
      setMenuOpen(false);
    };
    document.addEventListener('keydown', handleEscape);
    return () => { document.removeEventListener('keydown', handleEscape); };
  }, [menuOpen]);
  return <div>
    <header className="catalogue-header">
      <Wordmark />
      <button ref={menuButtonRef} className="catalogue-menu-toggle" type="button" aria-expanded={menuOpen} aria-controls="catalogue-navigation" onClick={() => { setMenuOpen(!menuOpen); }}>Menu</button>
      <nav id="catalogue-navigation" className="catalogue-primary-nav" data-open={menuOpen} aria-label="Catflix sections"><Navigation app={app} onNavigate={closeMenu} /></nav>
    </header>
    <main className="catalogue-main">
      {storageStatus.mode === 'degraded' ? <p className="storage-warning" role="alert">Local storage warning: {storageStatus.message} Changes may not persist, and import/export are unavailable.</p> : null}
      <section className="catalogue-intro" aria-labelledby="catalogue-title">
        <h1 id="catalogue-title">Pick a quiet <span>encounter.</span></h1>
        <p>Six finite scenes. Chosen by you. <b>Attention is not enjoyment.</b></p>
      </section>
      <CatalogueGrid app={app} />
      <ResumeSection app={app} />
      <EvidenceSection onOpen={setEvidenceOpen} />
    </main>
    <nav className="catalogue-secondary-nav" aria-label="More about Catflix"><button type="button" onClick={() => { setRefereesOpen(true); }}>Meet the referees</button><a href={publicUrl('/demo')}>Screenshot tour</a><a href={publicUrl('/research')}>Scientific foundation</a><small className="build-stamp">Version {__CATFLIX_VERSION__} · build {__CATFLIX_COMMIT__}</small></nav>
    {children}
  </div>;
}
