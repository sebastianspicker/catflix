import { demoTourStops } from './demoTour';
import { DemoTourStopCard } from './DemoTourStopCard';
import { publicUrl } from '../paths';

const repositoryUrl = 'https://github.com/sebastianspicker/catflix';

export function DemoPage() {
  return (
    <main className="demo-page">
      <header className="demo-header">
        <h1>Screenshot tour</h1>
        <p className="demo-name">Catflix demo</p>
        <p className="demo-lead">
          Four screens from the running app, with made-up records. Everything stays on
          the device, and every encounter ends by itself.
        </p>
        <nav className="demo-actions" aria-label="Demo links">
          <a className="primary-button" href={publicUrl('/')}>Open the catalogue</a>
          <a className="secondary-button" href={publicUrl('/research')}>Read the research record</a>
          <a className="secondary-button" href={repositoryUrl}>View the source</a>
        </nav>
      </header>
      <ol className="demo-tour">
        {demoTourStops.map((stop) => <DemoTourStopCard key={stop.id} stop={stop} />)}
      </ol>
      <p className="demo-footnote">
        Screens were captured at desktop, tablet, and 412 × 915 viewports. See the
        checked-in <a href={`${repositoryUrl}/blob/main/docs/SCREENSHOTS.md`}>screenshot gallery</a> for the same set.
      </p>
    </main>
  );
}
