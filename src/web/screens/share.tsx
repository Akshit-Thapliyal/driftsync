import { usePageTitle } from '../page-title';
import { useRef, useState } from 'react';
import { unusedDays } from '../../core/expiry';
import { Message } from '../components/message';
import { projectLink } from '../memberships';
import { useProject } from '../project-data';

export function ShareScreen() {
  const { membership } = useProject();
  const { links, projectId } = membership;
  usePageTitle('Project links');
  if (!links) {
    return (
      <Message title="Links are not stored here">
        Only the browser that created this project can show its links.
      </Message>
    );
  }

  return (
    <>
      <header className="detail-head">
        <h1>Project links</h1>
      </header>
      <p className="measure">
        Anyone with a link can use it, like a key. Save both now: they cannot be recovered if this
        browser’s data is cleared. The project is deleted after {unusedDays} days without use.
      </p>
      <LinkCard
        title="For inspectors"
        hint="Can add and edit inspections."
        link={projectLink(projectId, links.field)}
      />
      <LinkCard
        title="For head office"
        hint="Can also change the form. Keep this one private."
        link={projectLink(projectId, links.headOffice)}
      />
    </>
  );
}

function LinkCard({ title, hint, link }: { title: string; hint: string; link: string }) {
  const [result, setResult] = useState<'copied' | 'refused'>();
  const input = useRef<HTMLInputElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setResult('copied');
    } catch {
      // Some browsers refuse the line above but still allow the older copy command.
      input.current?.select();
      setResult(document.execCommand('copy') ? 'copied' : 'refused');
    }
  }

  return (
    <section className="link-card">
      <h2>{title}</h2>
      <p className="soft">{hint}</p>
      <div className="link-row">
        <input
          ref={input}
          className="input mono"
          readOnly
          value={link}
          aria-label={`Link ${title.toLowerCase()}`}
          onFocus={(event) => event.target.select()}
        />
        <button className="button" type="button" onClick={() => void copy()}>
          Copy link
        </button>
      </div>
      <div role="status">
        {result === 'copied' && <p>Copied</p>}
        {result === 'refused' && (
          <p className="problem">
            <strong>Not copied. Your browser blocked it.</strong> The link is selected, so press
            Ctrl+C (⌘C on a Mac).
          </p>
        )}
      </div>
    </section>
  );
}
