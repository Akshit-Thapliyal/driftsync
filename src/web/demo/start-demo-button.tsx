import { useState } from 'react';
import { explain } from '../server-connection';
import { startDemo, type SavedDemo } from './saved-demo';

type Props = { label: string; className?: string; onStart: (demo: SavedDemo) => void };

export function StartDemoButton({ label, className = 'button', onStart }: Props) {
  const [working, setWorking] = useState(false);
  const [problem, setProblem] = useState('');

  async function start() {
    setWorking(true);
    setProblem('');
    try {
      onStart(await startDemo());
    } catch (error) {
      setProblem(explain(error));
    }
    setWorking(false);
  }

  return (
    <>
      <button className={className} type="button" disabled={working} onClick={() => void start()}>
        {working ? 'Setting up…' : label}
      </button>
      <p className="problem" role="alert">
        {problem}
      </p>
    </>
  );
}
