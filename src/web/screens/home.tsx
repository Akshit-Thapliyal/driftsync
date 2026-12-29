import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { UpdateNotice } from '../components/notices';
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
    <main className="page home">
      <UpdateNotice />
      <header className="home-lead">
        <h1>Change the form. Lose the signal. Keep every answer.</h1>
        <p>
          DriftSync is an inspection app for buildings with no reception. People keep working on
          whichever version of the form they have, and nothing is silently lost when they return.
        </p>
      </header>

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
        <p className="soft">No account needed. Please don’t enter real personal details.</p>
      </section>

      {projects.length > 0 && (
        <section aria-labelledby="recent-title">
          <h2 id="recent-title">Opened in this browser</h2>
          <ul className="sheet rows">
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
    </main>
  );
}
