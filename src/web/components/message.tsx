import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BuildingIcon } from '../drawings/building-icon';

type Props = {
  title: string;
  children?: ReactNode;
  link?: { to: string; label: string };
  action?: { label: string; onClick: () => void };
};

/** One shape for every empty, error and "nothing here" moment. */
export function Message({ title, children, link, action }: Props) {
  return (
    <div className="message">
      <BuildingIcon />
      <h1>{title}</h1>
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

export function Loading({ what }: { what: string }) {
  return (
    <div className="message" role="status">
      <p className="soft">Loading {what}…</p>
    </div>
  );
}
