import type { ReactNode } from 'react';

interface RingsProps {
  className?: string;
  /** Something is there to watch. Without it the rings mean "empty". */
  dot?: boolean;
  /** Share of a scene already seen, 0 to 1; the dot then stands at the end of the arc. */
  progress?: number;
  children?: ReactNode;
}

/** Catflix's one decorative figure: a watcher in the middle, and a red dot being watched. */
export function Rings({ className, dot = false, progress, children }: RingsProps) {
  const angle = progress === undefined ? 196 : progress * 360 - 90;
  return <span className={className ? `rings ${className}` : 'rings'} aria-hidden="true">
    <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" focusable="false">
      {progress === undefined
        ? <><circle cx="100" cy="100" r="90" /><circle cx="100" cy="100" r="64" /><circle cx="100" cy="100" r="38" /></>
        : <><circle cx="100" cy="100" r="86" opacity=".35" /><circle className="rings-progress" cx="100" cy="100" r="86" pathLength="1" strokeDasharray={`${progress} 1`} transform="rotate(-90 100 100)" /></>}
      {dot || progress !== undefined ? <g className="rings-dot"><circle cx={progress === undefined ? 190 : 186} cy="100" r={progress === undefined ? 7 : 13} transform={`rotate(${angle} 100 100)`} /></g> : null}
    </svg>
    {children}
  </span>;
}
