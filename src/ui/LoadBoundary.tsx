import { Component, type ReactNode } from 'react';

interface LoadBoundaryProps { children: ReactNode; fallback: ReactNode }

/** Shows the fallback when a part of the app cannot be downloaded or drawn, instead of an empty page. */
export class LoadBoundary extends Component<LoadBoundaryProps, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function LoadFailure({ title, onBack }: { title: string; onBack?: () => void }) {
  return <main className="load-failure" role="alert">
    <h1>{title}</h1>
    <p>Check the connection, then reload the page.</p>
    <button className="primary-button" type="button" onClick={() => { window.location.reload(); }}>Reload page</button>
    {onBack ? <button className="secondary-button" type="button" onClick={onBack}>Back to scenes</button> : null}
  </main>;
}
