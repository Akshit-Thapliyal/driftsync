import { describeAnswer } from '../../core/answers';
import type { FormChange } from '../../core/form';
import type { Answer, Operation } from '../../core/operation';
import type { TraceEvent } from '../../simulator/trace';
import { NoConnection, publishForm, syncWithServer } from '../server-connection';
import { openSession, type Session } from '../session';
import { answerTo } from './guide';
import { databaseName, people, sampleRecord, type Person, type SavedDemo } from './saved-demo';

export type LogEntry = { position: number; operation: Operation };

export type DemoState = {
  offline: Set<Person>;
  events: TraceEvent[];
  /** The newest entries of the server's real log. */
  log: LogEntry[];
};

export type Demo = ReturnType<typeof openDemo>;

const splitContact: FormChange = {
  kind: 'split',
  fieldId: 'contact',
  into: [
    { id: 'first-name', label: 'First name' },
    { id: 'last-name', label: 'Last name' },
  ],
};

/**
 * Three real devices on one page. Each has its own database and talks to the real server.
 * Only the signal is pretended: an "offline" device refuses to use the network.
 */
export function openDemo(saved: SavedDemo) {
  const { projectId, headOfficeToken, fieldToken } = saved;
  let state: DemoState = { offline: new Set(saved.offline), events: [], log: [] };
  let logPosition = 0;
  let readingLog = Promise.resolve();
  let closed = false;
  const listeners = new Set<() => void>();

  const sessions: Record<Person, Session> = {
    Asha: openDevice('Asha', fieldToken),
    Ravi: openDevice('Ravi', fieldToken),
    'Head office': openDevice('Head office', headOfficeToken),
  };
  readLog();

  function update(changes: Partial<DemoState>) {
    if (closed) return;
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  function trace(event: Omit<TraceEvent, 'at'>) {
    update({ events: [...state.events, { at: Date.now(), ...event }] });
  }

  function openDevice(person: Person, token: string): Session {
    const place = people.indexOf(person);
    const session = openSession({
      databaseName: databaseName(projectId, person),
      // Slow on purpose, to stay inside the free limits. `tellOthers` covers the wait.
      pollMs: 30_000,
      async send(request) {
        if (state.offline.has(person)) throw new NoConnection();
        const reply = await syncWithServer(projectId, token, request);
        // The signal went while the reply was on its way, so this device never hears it.
        if (state.offline.has(person)) throw new NoConnection();

        const sent = request.operations as Operation[];
        if (sent.length > 0) {
          const text = `Sends ${count(sent.length, 'answer')}`;
          trace({ place, to: 'server', kind: 'sent', text, opIds: sent.map(({ opId }) => opId) });
          tellOthers(person);
        }
        const ownIds = new Set(sent.map(({ opId }) => opId));
        const news = reply.operations.filter(({ opId }) => !ownIds.has(opId));
        const isFirstVisit = request.knownFormVersion === 0;
        if (!isFirstVisit && news.length + reply.forms.length > 0) {
          const form = reply.forms.at(-1);
          const text = [
            news.length > 0 && count(news.length, 'answer'),
            form && `form v${form.version}`,
          ];
          trace({
            place: 'server',
            to: place,
            kind: 'replied',
            text: `Receives ${text.filter(Boolean).join(' and ')}`,
          });
        }
        return reply;
      },
    });

    return {
      ...session,
      async save(details) {
        await session.save(details);
        const form = session
          .getState()
          .contents?.forms.find(({ version }) => version === details.formVersion);
        const texts = details.changes.map(({ fieldId, value }) => {
          const field = form?.fields.find(({ id }) => id === fieldId);
          return field ? `${field.label}: ${describeAnswer(value, field)}` : fieldId;
        });
        trace({ place, kind: 'saved', text: texts.join(', ') });
      },
    };
  }

  /** Saves the visitor from waiting for the next regular check. Offline devices still fail. */
  function tellOthers(sender?: Person) {
    readLog();
    for (const person of people) {
      if (person !== sender && !state.offline.has(person)) void sessions[person].syncNow();
    }
  }

  function readLog() {
    readingLog = readingLog.then(readNewEntries).catch(() => {
      // The devices show connection problems themselves. The next change reads the log again.
    });
  }

  async function readNewEntries() {
    let hasMore = true;
    while (hasMore && !closed) {
      const reply = await syncWithServer(projectId, headOfficeToken, {
        operations: [],
        afterPosition: logPosition,
        knownFormVersion: 0,
      });
      const start = reply.nextPosition - reply.operations.length;
      const added = reply.operations.map((operation, index) => ({
        position: start + index + 1,
        operation,
      }));
      logPosition = reply.nextPosition;
      update({ log: [...state.log, ...added] });
      hasMore = reply.hasMore;
    }
  }

  return {
    sessions,
    getState: () => state,

    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },

    setOnline(person: Person, online: boolean) {
      if (online !== state.offline.has(person)) return;
      const offline = new Set(state.offline);
      if (online) offline.delete(person);
      else offline.add(person);
      update({ offline });
      const place = people.indexOf(person);
      if (online) trace({ place, kind: 'came-online', text: 'Signal is back' });
      else trace({ place, kind: 'went-offline', text: 'Signal is lost' });
      void sessions[person].syncNow();
    },

    /** The same save a person makes in the form, for visitors who would rather watch. */
    async answer(person: Person, fieldId: string, value: Answer) {
      const { contents } = sessions[person].getState();
      const form = contents?.forms.at(-1);
      if (!contents || !form) return;
      if (!form.fields.some(({ id }) => id === fieldId)) {
        throw new Error('This question is no longer in the form. Choose “Start again” below.');
      }
      const parents = (answerTo(contents, fieldId)?.current ?? []).map(({ opId }) => opId);
      await sessions[person].save({
        recordId: sampleRecord,
        formVersion: form.version,
        author: person,
        changes: [{ fieldId, value, parents }],
      });
    },

    async splitContact() {
      const latest = sessions['Head office'].getState().contents?.forms.at(-1)?.version ?? 1;
      const { form } = await publishForm(projectId, headOfficeToken, {
        baseVersion: latest,
        changes: [splitContact],
      });
      trace({ place: 'server', kind: 'form-published', text: `Form v${form.version}` });
      tellOthers();
    },

    close() {
      closed = true;
      for (const person of people) sessions[person].close();
    },
  };
}

function count(number: number, noun: string): string {
  return `${number} ${noun}${number === 1 ? '' : 's'}`;
}
