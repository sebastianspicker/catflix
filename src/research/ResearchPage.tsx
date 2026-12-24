import { useEffect } from "react";
import researchMarkdown from "../../docs/research/feline-perception.md?raw";
import { headingSlug, ResearchMarkdown } from './ResearchMarkdown';
import { publicUrl } from "../paths";

const contents = researchMarkdown.split('\n')
  .filter((line) => line.startsWith('## '))
  .map((line) => {
    const label = line.slice(3).trim();
    return [label, headingSlug(label)] as const;
  });

const documentTitle = /^# (.+)$/m.exec(researchMarkdown)?.[1] ?? '';

export function ResearchPage() {
  // The browser looks for the link's target before this page exists, so the jump is made here.
  useEffect(() => {
    try { document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView(); }
    catch { /* A malformed fragment names no section. */ }
  }, []);
  return <main className="research-page">
    <header className="research-header">
      <a className="research-back-link" href={publicUrl('/')}>Back to catalogue</a>
      <p>Catflix research record</p>
      <strong>What we know.<br /><span className="outlined">What we don’t.</span></strong>
    </header>
    <div className="research-layout">
      <nav className="research-toc" aria-label="Research document contents">
        <p>On this page</p>
        <ol>{contents.map(([label, id]) => <li key={id}><a href={`#${id}`}>{label}</a></li>)}</ol>
      </nav>
      <article className="research-document" aria-labelledby={headingSlug(documentTitle)}>
        <ResearchMarkdown source={researchMarkdown} />
      </article>
    </div>
  </main>;
}
