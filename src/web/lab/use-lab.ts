import { useEffect, useRef, useState } from 'react';
import type { DayResult, LabRequest } from './lab-worker';

export type LabRun = LabRequest & {
  state: 'running' | 'finished' | 'cancelled' | 'broken';
  results: DayResult[];
};

/** Runs simulated days in a Web Worker and collects the results as they arrive. */
export function useLab() {
  const [run, setRun] = useState<LabRun | null>(null);
  const worker = useRef<Worker | null>(null);

  function stopWorker() {
    worker.current?.terminate();
    worker.current = null;
  }
  useEffect(() => stopWorker, []);

  function start(request: LabRequest) {
    stopWorker();
    setRun({ ...request, state: 'running', results: [] });

    const current = new Worker(new URL('./lab-worker.ts', import.meta.url), { type: 'module' });
    worker.current = current;
    current.onmessage = ({ data }: MessageEvent<DayResult[]>) => {
      // A message can still be on its way after cancelling.
      if (worker.current !== current) return;
      setRun((before) => {
        if (!before) return before;
        const results = [...before.results, ...data];
        const state = results.length === before.runs ? 'finished' : before.state;
        return { ...before, results, state };
      });
    };
    current.onerror = () => {
      stopWorker();
      setRun((before) => before && { ...before, state: 'broken' });
    };
    current.postMessage(request);
  }

  function cancel() {
    stopWorker();
    setRun((before) => before && { ...before, state: 'cancelled' });
  }

  return { run, start, cancel };
}
