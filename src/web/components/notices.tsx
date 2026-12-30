import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { describeAnswer } from '../../core/answers';
import type { RefusedOperation } from '../../core/device-store';
import { explainRefusal, titleWithRefused, useProject } from '../project-data';

/** Things a person should know but does not have to act on straight away. */
export function Notices() {
  const { connection, contents } = useProject();
  const mayBeCleared = useMayBeCleared(contents.waiting.size > 0);

  return (
    <>
      {connection === 'no-access' && (
        <aside className="notice alarm" aria-label="No access">
          <p>
            <b>This project no longer opens.</b> The link may be wrong, or the project has expired.
            Everything below is still saved in this browser.
          </p>
          <DownloadButton />
        </aside>
      )}
      <RefusedAnswers />
      {mayBeCleared && (
        <aside className="notice" aria-label="Storage">
          <p>
            This browser may clear stored data if the computer runs low on space. Reconnect soon so
            your answers reach the server.
          </p>
        </aside>
      )}
      <UpdateNotice />
    </>
  );
}

/** Shown on every project screen, because a refused answer may belong to no visible inspection. */
export function RefusedAnswers() {
  const { contents } = useProject();
  const { refused } = contents;
  if (refused.length === 0) return null;

  return (
    <aside className="notice alarm" aria-label="Answers that could not sync">
      <div>
        <p>
          <b>
            {refused.length} {refused.length === 1 ? 'answer' : 'answers'} could not sync
          </b>
        </p>
        <ul className="refused">
          {refused.map((item) => (
            <RefusedAnswer key={item.operation.opId} {...item} />
          ))}
        </ul>
        <DownloadButton />
      </div>
    </aside>
  );
}

function RefusedAnswer({ operation, reason }: RefusedOperation) {
  const { contents, session } = useProject();
  const [asking, setAsking] = useState(false);
  const form = contents.forms.find(({ version }) => version === operation.formVersion);
  const field = form?.fields.find(({ id }) => id === operation.fieldId);
  const answer = field ? describeAnswer(operation.value, field) : String(operation.value);

  return (
    <li>
      <span>
        <b>
          {field?.label ?? operation.fieldId}: {answer}
        </b>{' '}
        in {titleWithRefused(operation.recordId, contents)}. {explainRefusal(reason)}
      </span>
      {asking ? (
        <div className="confirm" role="group" aria-label="Delete this answer?">
          <p>This is the only copy. Delete it?</p>
          <button
            className="link-button"
            type="button"
            onClick={() => void session.dismissRefused(operation.opId)}
          >
            Delete
          </button>
          <button className="link-button" type="button" autoFocus onClick={() => setAsking(false)}>
            Keep
          </button>
        </div>
      ) : (
        <button className="link-button" type="button" onClick={() => setAsking(true)}>
          Remove from this list
        </button>
      )}
    </li>
  );
}

function DownloadButton() {
  const { contents, membership } = useProject();
  return (
    <button
      className="button quiet"
      type="button"
      onClick={() => download(membership.name, contents)}
    >
      Download a copy
    </button>
  );
}

/** Asks before reloading, so a half-written answer is never thrown away. */
export function UpdateNotice() {
  const askedHere = useRef(false);
  const [updatedElsewhere, setUpdatedElsewhere] = useState(false);
  const {
    needRefresh: [updateReady],
    updateServiceWorker,
  } = useRegisterSW({
    // An update reaches every open tab at once. Only the tab where it was asked for may reload.
    onNeedReload() {
      if (askedHere.current) location.reload();
      else setUpdatedElsewhere(true);
    },
  });
  if (!updateReady) return null;

  function reload() {
    if (updatedElsewhere) return location.reload();
    askedHere.current = true;
    void updateServiceWorker();
  }

  return (
    <aside className="notice" aria-label="Update">
      <p>
        {updatedElsewhere
          ? 'DriftSync was updated in another tab. Save your work, then reload this one too.'
          : 'A new version of DriftSync is ready. Save your work before reloading.'}
      </p>
      <button className="button quiet" type="button" onClick={reload}>
        Reload
      </button>
    </aside>
  );
}

/** Asks the browser to protect our storage once there is unsent work in it. */
function useMayBeCleared(hasWaitingWork: boolean): boolean {
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (!hasWaitingWork) return;
    navigator.storage
      ?.persist()
      .then((granted) => setRefused(!granted))
      .catch(() => setRefused(true));
  }, [hasWaitingWork]);
  return refused && hasWaitingWork;
}

function download(
  name: string,
  contents: { operations: unknown; refused: unknown; forms: unknown },
) {
  const { operations, refused, forms } = contents;
  const file = new Blob([JSON.stringify({ name, forms, operations, refused }, null, 2)], {
    type: 'application/json',
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'driftsync-copy.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
