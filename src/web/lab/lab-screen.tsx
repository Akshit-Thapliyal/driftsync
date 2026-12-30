import { usePageTitle } from '../page-title';
import { useState } from 'react';
import { ruleNames } from '../../simulator/checks';
import { methods } from '../../simulator/methods';
import { runSchedule } from '../../simulator/run';
import { SiteHeader } from '../components/site-header';
import { DayReplay } from './day-replay';
import { chooseFailure, type Replay } from './story';
import { useLab, type LabRun } from './use-lab';

const daysPerRun = 500;

export default function LabScreen() {
  const { run, start, cancel } = useLab();
  usePageTitle('Failure lab');
  const [method, setMethod] = useState('driftsync');
  const [replay, setReplay] = useState<Replay | null>(null);
  const isRunning = run?.state === 'running';

  function startRun() {
    setReplay(null);
    // New days each time, unless the method changed. Then the same days make a fair comparison.
    const next = run?.method === method && run.state === 'finished' ? run.start + run.runs : 1;
    start({ method, start: next, runs: daysPerRun });
  }

  /** The same seed always plays the same day, so there is no need to keep every day in memory. */
  async function openDay(seed: number, usedMethod: string) {
    const { trace, failures } = await runSchedule(seed, methods[usedMethod]);
    const failure = chooseFailure(failures);
    if (failure) setReplay({ method: usedMethod, seed, trace, failure });
  }

  return (
    <div className="demo">
      <SiteHeader title="Failure lab" link={{ to: '/demo', label: 'Demo' }} />
      <main className="lab-page">
        <header>
          <h1>Try to lose an answer</h1>
          <p className="measure">
            Each square is one simulated day of crashes, lost messages, wrong clocks and changing
            forms. After each day, {Object.keys(ruleNames).length} rules check that no answer went
            missing. It all runs in your browser.
          </p>
        </header>

        <div className="lab">
          <div className="lab-controls">
            <fieldset disabled={isRunning}>
              <legend>Sync method</legend>
              {Object.entries(methods).map(([id, { name, explanation }]) => (
                <label className="method" key={id}>
                  <input
                    type="radio"
                    name="method"
                    checked={method === id}
                    onChange={() => setMethod(id)}
                  />
                  <span>
                    <b>{name}</b>
                    {id !== 'driftsync' && <span className="broken">Broken on purpose</span>}
                    <br />
                    {explanation}
                  </span>
                </label>
              ))}
            </fieldset>
            {isRunning ? (
              <button className="button quiet" type="button" onClick={cancel}>
                Cancel
              </button>
            ) : (
              <button className="button" type="button" onClick={startRun}>
                Run {daysPerRun} days
              </button>
            )}
          </div>

          <div className="lab-results">
            <Verdict run={run} onOpenDay={(seed) => run && void openDay(seed, run.method)} />
            <Days run={run} />
          </div>
        </div>

        {replay && (
          <DayReplay
            key={`${replay.method}-${replay.seed}`}
            replay={replay}
            onClose={() => setReplay(null)}
          />
        )}
      </main>
    </div>
  );
}

/** One square per day. The words above it say the same, so it is hidden from screen readers. */
function Days({ run }: { run: LabRun | null }) {
  return (
    <div className="days" aria-hidden="true">
      {Array.from({ length: run?.runs ?? daysPerRun }, (_, index) => {
        const result = run?.results[index];
        return <i key={index} className={result && (result.failed ? 'failed' : 'passed')} />;
      })}
    </div>
  );
}

type VerdictProps = { run: LabRun | null; onOpenDay: (seed: number) => void };

function Verdict({ run, onOpenDay }: VerdictProps) {
  if (!run) {
    return (
      <div className="verdict">
        <h2>Nothing has run yet</h2>
        <p>
          Start with the real DriftSync. Then pick a broken method and watch the same days fail.
        </p>
      </div>
    );
  }
  const { results, runs, state, method } = run;
  const failed = results.filter((result) => result.failed);
  const edits = results.reduce((sum, result) => sum + result.edits, 0);
  const troubles = results.reduce((sum, result) => sum + result.troubles, 0);
  const name = methods[method]?.name ?? method;
  const total = results.length.toLocaleString('en-GB');

  return (
    <div className="verdict">
      {/* Busy, so a screen reader hears the result and not every step towards it. */}
      <div role="status" aria-busy={state === 'running'}>
        <h2>{describeState(run, failed.length)}</h2>
        {state === 'broken' && <p>The simulator stopped. Refresh the page and try again.</p>}
        {state !== 'running' && state !== 'broken' && (
          <p>
            {name} played {total} {results.length === 1 ? 'day' : 'days'} with{' '}
            {edits.toLocaleString('en-GB')} answers and {troubles.toLocaleString('en-GB')} crashes
            and lost messages.
          </p>
        )}
      </div>
      {state === 'running' && (
        <progress max={runs} value={results.length} aria-label="Days finished" />
      )}
      {failed.length > 0 && (
        <div className="failed-days">
          <p>See where it went wrong:</p>
          {failed.slice(0, 6).map(({ seed }) => (
            <button
              className="button quiet"
              type="button"
              key={seed}
              onClick={() => onOpenDay(seed)}
            >
              Day {seed}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function describeState({ state, results, runs }: LabRun, failed: number): string {
  switch (state) {
    case 'running':
      return `${results.length} of ${runs} days, ${failed} failed`;
    case 'cancelled':
      return `Cancelled after ${results.length} days, ${failed} failed`;
    case 'broken':
      return 'The lab stopped working';
    case 'finished':
      return failed === 0 ? 'Every rule held on every day' : `${failed} of ${runs} days failed`;
  }
}
