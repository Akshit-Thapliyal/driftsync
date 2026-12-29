import type { SyncRequest, SyncResponse } from '../core/api';
import { createMemoryLog } from './memory-log';
import { formV1 } from './fixtures';
import type { SyncMethod } from './methods';
import type { Random } from './random';
import type { Timetable } from './timetable';
import type { TraceEvent } from './trace';

export type SimulatedServer = ReturnType<typeof createServer>;

/** The real server logic on a machine that can stop at any moment. */
export function createServer(tools: {
  method: SyncMethod;
  random: Random;
  time: Timetable;
  trace: (event: Omit<TraceEvent, 'at'>) => void;
  hasFaults: () => boolean;
}) {
  const { method, random, time, trace, hasFaults } = tools;
  const log = createMemoryLog();
  log.addForm(formV1);
  let running = true;
  /** Grows with every restart, so work from before a restart can tell it is too late. */
  let life = 1;

  function restart(): void {
    if (!running) return;
    running = false;
    life += 1;
    trace({ place: 'server', kind: 'crashed', text: 'Server stops' });
    time.after(random.between(100, 5000), () => {
      running = true;
      trace({ place: 'server', kind: 'restarted', text: 'Server is back' });
    });
  }

  return {
    log,
    restart,

    /** Returns null when the server is down. Otherwise the whole request is saved, or none of it. */
    receive(request: SyncRequest): SyncResponse | null {
      if (!running) return null;
      const startedIn = life;
      const now = new Date(time.now()).toISOString();
      // Stopping just after a request is the moment most likely to expose a false promise.
      if (hasFaults() && random.chance(0.05)) time.after(random.between(1, 3000), restart);
      return method.receive(log, request, now, (saveLater) => {
        time.after(random.between(1, 2000), () => {
          if (life === startedIn) saveLater();
        });
      });
    },
  };
}
