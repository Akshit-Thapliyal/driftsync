import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { useFocusOnNewScreen } from '../focus-heading';
import { Loading, Message, StorageBlocked } from '../components/message';
import { Notices } from '../components/notices';
import { RecordList } from '../components/record-list';
import { ConnectionNote } from '../components/save-status';
import { BuildingIcon } from '../drawings/building-icon';
import {
  findMembership,
  readPerson,
  saveMembership,
  savePerson,
  type Membership,
} from '../memberships';
import { ProjectContext, useProjectSession } from '../project-data';
import { explain, readProject } from '../server-connection';
import type { Connection } from '../session';

/** Gets a visitor into a project: check the link, ask their name, then load the data. */
export function ProjectLayout() {
  const { projectId = '' } = useParams();
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const token = hash.slice(1);
  const [membership, setMembership] = useState(() => {
    const known = findMembership(projectId);
    // A link used before opens straight away, because there may be no signal to check it again.
    return !token || known?.token === token ? known : undefined;
  });
  const alreadyKnown = membership?.token === token;
  const [person, setPerson] = useState(readPerson);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!token) return;
    // Take the token out of the address bar so it is not shared by accident.
    if (alreadyKnown) return void navigate(pathname, { replace: true });
    let cancelled = false;
    readProject(projectId, token)
      .then((summary) => {
        if (cancelled) return;
        const known = findMembership(projectId);
        const joined = {
          projectId,
          token,
          name: summary.name,
          role: summary.role,
          links: known?.links,
        };
        saveMembership(joined);
        setMembership(joined);
      })
      .catch((error: unknown) => !cancelled && setProblem(explain(error)));
    return () => {
      cancelled = true;
    };
  }, [projectId, token, alreadyKnown, pathname, navigate]);

  if (problem) {
    return (
      <main className="page">
        <Message title="Could not open this project" link={{ to: '/', label: 'Go to the start' }}>
          {problem}
        </Message>
      </main>
    );
  }
  if (!membership) {
    return (
      <main className="page">
        {token ? (
          <Loading what="project" />
        ) : (
          <Message title="You need a project link" link={{ to: '/', label: 'Go to the start' }}>
            Ask head office for the link, then open it in this browser.
          </Message>
        )}
      </main>
    );
  }
  if (!person) return <AskName project={membership.name} onDone={setPerson} />;
  return <OpenProject key={membership.projectId} membership={membership} person={person} />;
}

function AskName({ project, onDone }: { project: string; onDone: (name: string) => void }) {
  const [name, setName] = useState('');

  function save(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    savePerson(trimmed);
    onDone(trimmed);
  }

  return (
    <main className="page narrow ask-name">
      <form className="sheet padded" onSubmit={save}>
        <BuildingIcon />
        <h1>{project}</h1>
        <div className="field">
          <label htmlFor="person">Your name</label>
          <input
            id="person"
            className="input"
            value={name}
            maxLength={60}
            required
            autoComplete="given-name"
            aria-describedby="person-hint"
            onChange={(event) => setName(event.target.value)}
          />
          <p className="soft" id="person-hint">
            Shown next to your answers so others know who to ask. A first name is enough.
          </p>
        </div>
        <button className="button" type="submit">
          Open project
        </button>
      </form>
    </main>
  );
}

function OpenProject({ membership, person }: { membership: Membership; person: string }) {
  const { session, data, connection } = useProjectSession(membership, person);
  const base = `/p/${membership.projectId}`;
  const toReview = data?.records.reduce((sum, record) => sum + record.needsPerson.length, 0) ?? 0;
  useFocusOnNewScreen();
  const atList = useLocation().pathname.replace(/\/$/, '') === base;

  return (
    <div className="project">
      <header className="bar">
        <Link className="brand" to="/">
          DriftSync
        </Link>
        <p className="bar-project">{membership.name}</p>
        {data && (
          <ConnectionNote
            connection={connection}
            waiting={data.contents.waiting.size}
            refused={data.contents.refused.length}
          />
        )}
        <nav aria-label="Project">
          <NavLink to={base} end>
            Inspections
          </NavLink>
          {membership.role === 'head-office' && (
            <>
              <NavLink to={`${base}/form`}>Form</NavLink>
              <NavLink to={`${base}/review`}>
                Review{toReview > 0 && <span className="count">{toReview}</span>}
              </NavLink>
            </>
          )}
          {membership.links && <NavLink to={`${base}/share`}>Links</NavLink>}
        </nav>
      </header>
      {data ? (
        <ProjectContext value={data}>
          <Notices />
          <main className={atList ? 'workspace at-list' : 'workspace'}>
            <RecordList isMainHeading={atList} />
            <div className="detail">
              <Outlet />
            </div>
          </main>
        </ProjectContext>
      ) : (
        <main>
          <FirstLoad connection={connection} onRetry={() => void session?.syncNow()} />
        </main>
      )}
    </div>
  );
}

/** Shown until the form has reached this device once. After that the app works offline. */
function FirstLoad({ connection, onRetry }: { connection: Connection; onRetry: () => void }) {
  if (connection === 'checking' || connection === 'up-to-date')
    return <Loading what="inspections" />;
  if (connection === 'no-access') {
    return (
      <Message title="Could not open this project" link={{ to: '/', label: 'Go to the start' }}>
        The link is wrong, or the project has expired.
      </Message>
    );
  }
  if (connection === 'no-storage') return <StorageBlocked />;
  return (
    <Message title="Connect once to begin" action={{ label: 'Try again', onClick: onRetry }}>
      This browser does not have the form yet. After the first visit it works without a connection.
    </Message>
  );
}
