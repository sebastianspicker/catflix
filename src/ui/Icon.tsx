export function Icon({ name }: { name: 'play' | 'pause' }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={name === 'play' ? 'm9 6 9 6-9 6Z' : 'M9 6v12M15 6v12'} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
