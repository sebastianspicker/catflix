import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/tokens.css';
import './styles/base.css';
import './styles/catalogue.css';
import './styles/encounter.css';
import './styles/records.css';
import './styles/reading.css';
import { routePathname } from './paths';
import { LoadBoundary, LoadFailure } from './ui/LoadBoundary';
import { Rings } from './ui/Rings';

const ResearchPage = lazy(() => import('./research/ResearchPage').then((module) => ({ default: module.ResearchPage })));
const DemoPage = lazy(() => import('./demo/DemoPage').then((module) => ({ default: module.DemoPage })));
const pathname = routePathname(window.location.pathname);
const isResearchRoute = pathname === '/research';
const isDemoRoute = pathname === '/demo';

if (isResearchRoute) document.title = 'Scientific foundation — Catflix';
if (isDemoRoute) document.title = 'Screenshot tour — Catflix';

const rootElement = document.getElementById('root');

if (!rootElement) throw new Error('Catflix requires a root element.');

createRoot(rootElement).render(
  <StrictMode>
    {isResearchRoute
      ? <LoadBoundary fallback={<LoadFailure title="The research page could not load" />}><Suspense fallback={<main className="research-loading" role="status"><Rings dot />Opening the research record…</main>}><ResearchPage /></Suspense></LoadBoundary>
      : isDemoRoute
        ? <LoadBoundary fallback={<LoadFailure title="The screenshot tour could not load" />}><Suspense fallback={<main className="research-loading" role="status"><Rings dot />Opening the screenshot tour…</main>}><DemoPage /></Suspense></LoadBoundary>
        : <App />}
  </StrictMode>,
);
