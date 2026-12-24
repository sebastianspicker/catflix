import { useState } from 'react';
import { evidenceMethodNote, evidenceThemes, type EvidenceThemeId } from './evidence';
import { useModalDialog } from '../ui/useModalDialog';
import { publicUrl } from '../paths';

interface EvidencePanelProps {
  initialTheme: EvidenceThemeId;
  onClose: () => void;
}

export function EvidencePanel({ initialTheme, onClose }: EvidencePanelProps) {
  const dialogRef = useModalDialog<HTMLElement>(onClose);
  const [expanded, setExpanded] = useState<Set<EvidenceThemeId>>(() => new Set([initialTheme]));

  const setThemeOpen = (themeId: EvidenceThemeId, isOpen: boolean) => {
    setExpanded((current) => {
      if (current.has(themeId) === isOpen) return current;
      const next = new Set(current);
      if (isOpen) next.add(themeId);
      else next.delete(themeId);
      return next;
    });
  };

  return (
    <div className="modal-backdrop">
      <section ref={dialogRef} className="dialog evidence-dialog" role="dialog" aria-modal="true" aria-labelledby="evidence-dialog-title" tabIndex={-1}>
        <header className="dialog-head">
          <button className="dialog-close" type="button" aria-label="Close scientific evidence" onClick={onClose}>×</button>
          <h2 id="evidence-dialog-title">What the evidence supports</h2>
          <p>Literature search closed on 29 July 2026</p>
        </header>
        <p className="evidence-method">{evidenceMethodNote}</p>

        <div className="evidence-topics">
          {evidenceThemes.map((theme) => (
            <details key={theme.id} open={expanded.has(theme.id)} onToggle={(event) => { setThemeOpen(theme.id, event.currentTarget.open); }}>
              <summary>
                <span>{theme.title}</span>
                <strong>{theme.tldr}</strong>
                <i aria-hidden="true">+</i>
              </summary>
              <div className="evidence-topic-body">
                <p className="evidence-confidence"><span>Confidence</span>{theme.confidence}</p>
                <div className="evidence-boundaries">
                  <div><span>What this supports</span><p>{theme.supports}</p></div>
                  <div><span>What this does not show</span><p>{theme.doesNotShow}</p></div>
                </div>
                <p>{theme.longSummary}</p>
                <div className="evidence-sources">
                  <span>Selected studies</span>
                  <ul>{theme.sources.map((source) => <li key={source.id}><a href={source.url} target="_blank" rel="noreferrer"><b>{source.id}</b> {source.title} ({source.year})<span className="visually-hidden">, opens in a new tab</span></a></li>)}</ul>
                </div>
              </div>
            </details>
          ))}
        </div>

        <footer className="evidence-dialog-footer">
          <p>The full record includes the review method, decision table, metadata contract, limitations, and all 60 references.</p>
          <a className="secondary-button" href={publicUrl('/research')}>Read the complete research record</a>
        </footer>
      </section>
    </div>
  );
}
