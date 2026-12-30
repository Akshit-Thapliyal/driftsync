import { useEffect, useRef, useState } from 'react';
import { ruleNames } from '../../simulator/checks';
import { nameOfPerson } from '../../simulator/sim-device';
import { describeEvent, Timeline } from '../components/timeline';
import { findStart, tellStory, whyItFails, type Replay } from './story';

type Props = { replay: Replay; onClose: () => void };

/** Walks through one failed day, moment by moment. */
export function DayReplay({ replay, onClose }: Props) {
  const { method, seed, trace, failure } = replay;
  const [showAll, setShowAll] = useState(false);
  const events = showAll ? trace : tellStory(trace, failure);
  const [step, setStep] = useState(() => findStart(events, failure));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const event = events[step];
  const deviceNumbers = trace.map(({ place }) => (place === 'server' ? 0 : place));
  const lanes = [
    { place: 'server' as const, name: 'Server' },
    ...Array.from({ length: Math.max(...deviceNumbers) + 1 }, (_, place) => ({
      place,
      name: nameOfPerson(place),
    })),
  ];

  function switchView(all: boolean) {
    setShowAll(all);
    setStep(findStart(all ? trace : tellStory(trace, failure), failure));
  }

  return (
    <section className="replay" aria-labelledby="replay-title">
      <div className="replay-head">
        <h2 id="replay-title" ref={heading} tabIndex={-1}>
          What happened on day {seed}
        </h2>
        <button className="link-button" type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="replay-verdict">
        <b>{failure.detail}.</b> {whyItFails[method]}
      </p>
      <p className="soft">Broken rule: {ruleNames[failure.rule]}.</p>

      <Timeline
        label={`Timeline of day ${seed}`}
        lanes={lanes}
        events={events}
        selected={step}
        spacing={52}
      />

      <div className="replay-steps">
        <button
          className="button quiet"
          type="button"
          disabled={step === 0}
          onClick={() => setStep(step - 1)}
        >
          Back
        </button>
        <button
          className="button"
          type="button"
          disabled={step >= events.length - 1}
          onClick={() => setStep(step + 1)}
        >
          Next
        </button>
        <p role="status">
          <span className="mono">
            {step + 1} of {events.length}, after {((event?.at ?? 0) / 60_000).toFixed(1)} min
          </span>
          <br />
          <b>{describeEvent(lanes, event)}</b>
        </p>
        <label className="check">
          <input
            type="checkbox"
            checked={showAll}
            onChange={(change) => switchView(change.target.checked)}
          />
          Show the whole day
        </label>
      </div>
    </section>
  );
}
