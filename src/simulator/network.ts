import type { SyncRequest, SyncResponse } from '../core/api';
import type { Operation } from '../core/operation';
import type { Random } from './random';
import type { SimulatedServer } from './server';
import type { Timetable } from './timetable';
import type { TraceEvent } from './trace';

const timeoutMs = 15_000;

/** Carries messages between devices and the server, badly. */
export function createNetwork(tools: {
  server: SimulatedServer;
  random: Random;
  time: Timetable;
  trace: (event: Omit<TraceEvent, 'at'>) => void;
  /** Faults stop at the end of a run, so everything can settle before it is checked. */
  hasFaults: () => boolean;
}) {
  const { server, random, time, trace, hasFaults } = tools;
  const goesWrong = (probability: number) => hasFaults() && random.chance(probability);
  // A wide range on purpose: a later message often overtakes an earlier one.
  const delay = () => (hasFaults() ? random.between(5, 4000) : 5);

  return function send(from: number, request: SyncRequest): Promise<SyncResponse> {
    const opIds = (request.operations as Operation[]).map((operation) => operation.opId);

    return new Promise((resolve, reject) => {
      function arrive() {
        const reply = server.receive(structuredClone(request));
        if (!reply) return;
        if (goesWrong(0.12)) {
          trace({ place: 'server', to: from, kind: 'lost', text: 'Reply lost', opIds });
          return;
        }
        time.after(delay(), () => {
          trace({ place: 'server', to: from, kind: 'replied', text: 'Reply arrives', opIds });
          resolve(structuredClone(reply));
        });
      }

      time.after(timeoutMs, () => reject(new Error('No reply arrived in time.')));
      trace({
        place: from,
        to: 'server',
        kind: 'sent',
        text: describeMessage(opIds.length),
        opIds,
      });

      if (goesWrong(0.12)) {
        trace({ place: from, to: 'server', kind: 'lost', text: 'Request lost', opIds });
      } else {
        time.after(delay(), arrive);
      }
      // The same request can also turn up a second time, much later.
      if (goesWrong(0.08)) time.after(delay() + random.between(0, 60_000), arrive);
    });
  };
}

function describeMessage(edits: number): string {
  if (edits === 0) return 'Asks for news';
  return edits === 1 ? 'Sends 1 answer' : `Sends ${edits} answers`;
}
