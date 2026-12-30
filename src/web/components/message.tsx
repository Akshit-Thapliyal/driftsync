import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BuildingIcon } from '../drawings/building-icon';

type Props = {
  title: string;
  /** Use h2 where the page already has a main heading. */
  heading?: 'h1' | 'h2';
  children?: ReactNode;
  link?: { to: string; label: string };
  action?: { label: string; onClick: () => void };
};

/** One shape for every empty, error and "nothing here" moment. */
export function Message({ title, heading: Heading = 'h1', children, link, action }: Props) {
  return (
    <div className="message">
      <BuildingIcon />
      <Heading>{title}</Heading>
      {children && <p>{children}</p>}
      {action && (
        <button className="button" type="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
      {link && (
        <Link className="button" to={link.to}>
          {link.label}
        </Link>
      )}
    </div>
  );
}

export function StorageBlocked() {
  return (
    <Message
      title="This browser is blocking storage"
      action={{ label: 'Reload', onClick: () => location.reload() }}
    >
      DriftSync keeps your answers in this browser, so it cannot work without storage. Allow this
      site to save data in the browser’s settings, or leave private browsing. Then reload.
    </Message>
  );
}

export function Loading({ what }: { what: string }) {
  return (
    <div className="message" role="status">
      <p className="soft">Loading {what}…</p>
    </div>
  );
}
