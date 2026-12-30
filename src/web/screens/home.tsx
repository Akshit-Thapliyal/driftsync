import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { unusedDays } from '../../core/expiry';
import { Explanation } from './explanation';
import { BuildingScene } from '../drawings/building-scene';
import { UpdateNotice } from '../components/notices';
import { readDemo } from '../demo/saved-demo';
import { StartDemoButton } from '../demo/start-demo-button';
import { listMemberships, saveMembership } from '../memberships';
import { createProject, explain } from '../server-connection';

export function HomeScreen() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const [working, setWorking] = useState(false);
  const projects = listMemberships();

  async function start(event: FormEvent) {
    event.preventDefault();
    if (name.trim() === '') return setProblem('Give the project a name first.');
    setWorking(true);
    setProblem('');
    try {
      const created = await createProject(name.trim());
      saveMembership({
        projectId: created.projectId,
        name: name.trim(),
        role: 'head-office',
        token: created.headOfficeToken,
        links: { headOffice: created.headOfficeToken, field: created.fieldToken },
      });
      await navigate(`/p/${created.projectId}/share`);
    } catch (error) {
      setProblem(explain(error));
      setWorking(false);
    }
  }

  return (
    <main className="home">
      <UpdateNotice />
      <div className="hero">
        <div className="hero-words">
          <p className="brand">DriftSync</p>
          <h1>The basement has no signal. The inspection still counts.</h1>
          <p>
            Fill in safety checks anywhere. When everyone reconnects, no answer is lost, even if the
            form changed.
          </p>
          <div className="actions">
            {readDemo() ? (
              <Link className="button" to="/demo">
                Go back to your demo
              </Link>
            ) : (
              <StartDemoButton label="Try the demo" onStart={() => void navigate('/demo')} />
            )}
            <Link to="/lab">Try to break it</Link>
          </div>
          <section className="sheet home-start" aria-labelledby="start-title">
            <h2 id="start-title">Start a project</h2>
            <form onSubmit={(event) => void start(event)}>
              <div className="field">
                <label htmlFor="project-name">Project name</label>
                <input
                  id="project-name"
                  className="input"
                  value={name}
                  maxLength={80}
                  autoComplete="off"
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <button className="button" type="submit" disabled={working}>
                {working ? 'Creating…' : 'Create project'}
              </button>
              <p className="problem" role="alert">
                {problem}
              </p>
            </form>
            <p className="soft">
              No account needed. Please don’t enter real personal details. Projects are deleted
              after {unusedDays} days without use.
            </p>
          </section>
        </div>
        <BuildingScene />
      </div>

      {projects.length > 0 && (
        <section className="page" aria-labelledby="recent-title">
          <h2 id="recent-title">Opened in this browser</h2>
          <ul className="rows">
            {projects.map((project) => (
              <li key={project.projectId}>
                <Link to={`/p/${project.projectId}`}>
                  <b>{project.name}</b>
                  <span>{project.role === 'head-office' ? 'Head office' : 'Field inspector'}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Explanation />
    </main>
  );
}
