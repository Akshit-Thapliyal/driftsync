import { Link } from 'react-router';

type Props = { title: string; link: { to: string; label: string } };

/** The bar on pages that belong to the site rather than to one project. */
export function SiteHeader({ title, link }: Props) {
  return (
    <header className="bar">
      <Link className="brand" to="/">
        DriftSync
      </Link>
      <p className="bar-project">{title}</p>
      <nav aria-label="Site">
        <Link to={link.to}>{link.label}</Link>
      </nav>
    </header>
  );
}
