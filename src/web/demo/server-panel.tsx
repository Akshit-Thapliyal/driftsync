import { describeAnswer } from '../../core/answers';
import type { FormVersion } from '../../core/form';
import type { LogEntry } from './open-demo';

const shown = 9;

/** The server's real log. Entries are only ever added, never changed. */
export function ServerPanel({ log, forms }: { log: LogEntry[]; forms: FormVersion[] }) {
  const newest = forms.at(-1)?.version ?? 1;
  return (
    <section className="unit ledger" aria-label="Server log">
      <header className="unit-head">
        <h2>Server log</h2>
        <span className="mono">Form v{newest}</span>
        <p>{log.length} answers saved. None is ever changed.</p>
      </header>
      <ol>
        {log.slice(-shown).map(({ position, operation }) => {
          const form = forms.find(({ version }) => version === operation.formVersion);
          const field = form?.fields.find(({ id }) => id === operation.fieldId);
          return (
            <li key={position}>
              <span className="position">{position}</span>
              <span>
                <b>{field ? describeAnswer(operation.value, field) : String(operation.value)}</b>
                <br />
                {field?.label ?? operation.fieldId}, {operation.author}
              </span>
              <span>v{operation.formVersion}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
