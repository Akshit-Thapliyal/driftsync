import { checkRules, type Failure } from './checks';
import { driftSync, type SyncMethod } from './methods';
import { createNetwork } from './network';
import { createRandom } from './random';
import { createServer } from './server';
import { createSimulatedDevice } from './sim-device';
import { createTimetable } from './timetable';
import type { TraceEvent } from './trace';
import { createWitness } from './witness';

export type RunResult = {
  seed: number;
  failures: Failure[];
  trace: TraceEvent[];
  counts: { edits: number; synced: number; crashes: number; lostMessages: number };
};

const minute = 60_000;

/**
 * Plays out one working day: people edit, signal drops, messages vanish, apps crash.
 * Then everything reconnects, and the six rules are checked.
 * The seed decides every choice, so the same seed always plays out the same day.
 */
export async function runSchedule(
  seed: number,
  method: SyncMethod = driftSync,
): Promise<RunResult> {
  const random = createRandom(seed);
  const time = createTimetable();
  const witness = createWitness();
  const events: TraceEvent[] = [];
  let faults = true;

  const trace = (event: Omit<TraceEvent, 'at'>) => void events.push({ at: time.now(), ...event });
  const hasFaults = () => faults;
  const server = createServer({ method, random, time, trace, hasFaults });
  const send = createNetwork({ server, random, time, trace, hasFaults });
  const devices = Array.from({ length: random.between(2, 4) }, (_, number) =>
    createSimulatedDevice({ number, method, random, time, witness, send, trace, hasFaults }),
  );
  const recordIds = ['record-one', 'record-two'].slice(0, random.between(1, 2));

  for (const device of devices) time.after(0, () => void device.sync());

  const steps = random.between(20, 60);
  const dayMs = steps * minute;
  for (let step = 0; step < steps; step++) {
    time.after(random.between(0, dayMs), chooseAction());
  }

  time.after(dayMs + minute, () => {
    faults = false;
    for (const device of devices) device.reconnect();
  });
  // Everyone needs one sync to send their own edits and another to receive the rest.
  for (let round = 1; round <= 3; round++) {
    time.after(dayMs + (1 + round * 2) * minute, () => {
      for (const device of devices) void device.sync();
    });
  }
  await time.runAll();

  const failures = checkRules({
    method,
    random,
    witness,
    log: server.log,
    devices: await Promise.all(devices.map((device) => device.disk.readAll())),
  });
  return {
    seed,
    failures,
    trace: events,
    counts: {
      edits: witness.written.size,
      synced: witness.shownAsSynced.size,
      crashes: events.filter((event) => event.kind === 'crashed').length,
      lostMessages: events.filter((event) => event.kind === 'lost').length,
    },
  };

  function chooseAction(): () => void {
    const device = random.pick(devices);
    const roll = random.next();
    if (roll < 0.45) return () => void device.edit(recordIds);
    if (roll < 0.8) return () => void device.sync();
    if (roll < 0.92) return () => device.toggleConnection();
    if (roll < 0.95) return () => device.changeClock();
    if (roll < 0.98) return () => server.publish();
    return () => server.restart();
  }
}
