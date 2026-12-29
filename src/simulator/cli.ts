import { parseArgs } from 'node:util';
import { ruleNames } from './checks';
import { methods } from './methods';
import { runSchedule, type RunResult } from './run';

const { values } = parseArgs({
  options: {
    runs: { type: 'string', default: '1000' },
    start: { type: 'string', default: '1' },
    seed: { type: 'string' },
    method: { type: 'string', default: 'driftsync' },
  },
});

const method = methods[values.method];
if (!method)
  stop(`Unknown method "${values.method}". Choose from: ${Object.keys(methods).join(', ')}.`);

if (values.seed !== undefined) await replay(readNumber('seed', values.seed));
else await runMany(readNumber('start', values.start), readNumber('runs', values.runs));

async function runMany(start: number, runs: number): Promise<void> {
  const startedAt = performance.now();
  const totals = { edits: 0, synced: 0, crashes: 0, lostMessages: 0 };
  const failed: RunResult[] = [];

  for (let seed = start; seed < start + runs; seed++) {
    const result = await runSchedule(seed, method);
    if (result.failures.length > 0) failed.push(result);
    totals.edits += result.counts.edits;
    totals.synced += result.counts.synced;
    totals.crashes += result.counts.crashes;
    totals.lostMessages += result.counts.lostMessages;
  }

  const seconds = ((performance.now() - startedAt) / 1000).toFixed(1);
  console.log(`${method?.name}: seeds ${start} to ${start + runs - 1} in ${seconds} s`);
  console.log(
    `${totals.edits} edits, ${totals.synced} shown as synced, ` +
      `${totals.crashes} crashes and restarts, ${totals.lostMessages} lost messages`,
  );
  if (failed.length === 0) return console.log(`All ${runs} schedules passed.`);

  console.log(`${failed.length} of ${runs} schedules failed.`);
  for (const { seed, failures } of failed.slice(0, 5)) {
    const rules = [...new Set(failures.map(({ rule }) => ruleNames[rule]))];
    console.log(`  seed ${seed}: ${rules.join('; ')}`);
  }
  console.log(
    `Replay one with: npm run simulate -- --method ${values.method} --seed ${failed[0]?.seed}`,
  );
  process.exitCode = 1;
}

async function replay(seed: number): Promise<void> {
  const { trace, failures } = await runSchedule(seed, method);
  for (const { at, place, to, text } of trace) {
    const clock = `${(at / 60_000).toFixed(2)} min`.padStart(11);
    const where = to === undefined ? nameOf(place) : `${nameOf(place)} → ${nameOf(to)}`;
    console.log(`${clock}  ${where.padEnd(20)} ${text}`);
  }
  if (failures.length === 0) return console.log(`\nSeed ${seed} passed.`);
  console.log(`\nSeed ${seed} failed:`);
  for (const { rule, detail } of failures) console.log(`  ${ruleNames[rule]}: ${detail}`);
  process.exitCode = 1;
}

function nameOf(place: number | 'server'): string {
  return place === 'server' ? 'Server' : `Device ${place + 1}`;
}

function readNumber(name: string, text: string): number {
  const number = Number(text);
  if (!Number.isInteger(number) || number < 0) stop(`--${name} must be a whole number.`);
  return number;
}

function stop(message: string): never {
  console.error(message);
  process.exit(2);
}
