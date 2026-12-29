import type { ReactNode } from 'react';

export type StatusTone = 'local' | 'synced' | 'alarm' | 'plain';

const icons: Record<StatusTone, ReactNode> = {
  local: <rect x="2" y="2" width="8" height="8" fill="currentColor" />,
  synced: <path d="M2 6.5 5 9.5 10.5 3" fill="none" stroke="currentColor" strokeWidth="2.2" />,
  alarm: <path d="M6 1v6M6 9v2.2" fill="none" stroke="currentColor" strokeWidth="2.4" />,
  plain: <circle cx="6" cy="6" r="3.6" fill="none" stroke="currentColor" strokeWidth="2" />,
};

/** Always an icon and a word, so nobody has to rely on the colour. */
export function Status({ tone, children }: { tone: StatusTone; children: ReactNode }) {
  return (
    <span className={`status ${tone}`}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        {icons[tone]}
      </svg>
      {children}
    </span>
  );
}
