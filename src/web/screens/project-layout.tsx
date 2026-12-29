import { useEffect, useState, type FormEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { Loading, Message } from '../components/message';
import { RecordList } from '../components/record-list';
import {
  findMembership,
  readPerson,
  saveMembership,
  savePerson,
  type Membership,
} from '../memberships';
import { ProjectContext, useServerProject } from '../project-data';
import { explain, readProject } from '../server-connection';

/** Gets a visitor into a project: check the link, ask their name, then load the data. */
export function ProjectLayout() {
  const { projectId = '' } = useParams();
  const { hash, pathname } = useLocation();
  const navigate = useNavigate();
  const token = hash.slice(1);
  const [membership, setMembership] = useState(() =>
    token ? undefined : findMembership(projectId),
  );
  const [person, setPerson] = useState(readPerson);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (!token) return;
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
        // Take the token out of the address bar so it is not shared by accident.
        void navigate(pathname, { replace: true });
      })
      .catch((error: unknown) => !cancelled && setProblem(explain(error)));
    return () => {
      cancelled = true;
    };
  }, [projectId, token, pathname, navigate]);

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
  return <OpenProject key={membership.projectId} membership={membership} />;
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
    <main className="page narrow">
      <form className="sheet padded" onSubmit={save}>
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

function OpenProject({ membership }: { membership: Membership }) {
  const state = useServerProject(membership);
  const base = `/p/${membership.projectId}`;
  const atList = useLocation().pathname.replace(/\/$/, '') === base;

  return (
    <div className="project">
      <header className="bar">
        <Link className="brand" to="/">
          DriftSync
        </Link>
        <p className="bar-project">{membership.name}</p>
        <nav aria-label="Project">
          <NavLink to={base} end>
            Inspections
          </NavLink>
          {membership.links && <NavLink to={`${base}/share`}>Links</NavLink>}
        </nav>
      </header>
      {state.status === 'loading' && <Loading what="inspections" />}
      {state.status === 'failed' && (
        <Message
          title="Could not load this project"
          action={{ label: 'Try again', onClick: state.retry }}
        >
          {explain(state.error)}
        </Message>
      )}
      {state.status === 'ready' && (
        <ProjectContext value={state.data}>
          <div className={atList ? 'workspace at-list' : 'workspace'}>
            <RecordList />
            <main className="detail">
              <Outlet />
            </main>
          </div>
        </ProjectContext>
      )}
    </div>
  );
}
