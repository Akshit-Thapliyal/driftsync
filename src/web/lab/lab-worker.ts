import '../strict-zod';
import { methods } from '../../simulator/methods';
import { runSchedule } from '../../simulator/run';

export type LabRequest = { method: string; start: number; runs: number };

export type DayResult = { seed: number; failed: boolean; edits: number; troubles: number };

const reportEveryMs = 80;

// Runs beside the page, so the page stays smooth. The page cancels by ending this worker.
addEventListener('message', (event: MessageEvent<LabRequest>) => {
  void runDays(event.data);
});

async function runDays({ method, start, runs }: LabRequest): Promise<void> {
  let results: DayResult[] = [];
  let reportedAt = performance.now();

  for (let seed = start; seed < start + runs; seed++) {
    const { failures, counts } = await runSchedule(seed, methods[method]);
    results.push({
      seed,
      failed: failures.length > 0,
      edits: counts.edits,
      troubles: counts.crashes + counts.lostMessages,
    });
    const isLast = seed === start + runs - 1;
    if (isLast || performance.now() - reportedAt > reportEveryMs) {
      postMessage(results);
      results = [];
      reportedAt = performance.now();
    }
  }
}
