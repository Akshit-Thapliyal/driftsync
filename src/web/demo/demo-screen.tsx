import { usePageTitle } from '../page-title';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { demoHours } from '../../core/expiry';
import type { TraceEvent } from '../../simulator/trace';
import { Loading, Message, StorageBlocked } from '../components/message';
import { describeEvent, Timeline } from '../components/timeline';
import { SiteHeader } from '../components/site-header';
import type { Membership } from '../memberships';
import { useSessionView } from '../project-data';
import { DevicePanel } from './device-panel';
import { guideSteps, nextStep, splitStep, type DemoSituation } from './guide';
import { GuidePanel } from './guide-panel';
import { HeadOfficePanel } from './head-office-panel';
import { openDemo, type Demo, type DemoState } from './open-demo';
import { keepDemo, people, readDemo, type Person, type SavedDemo } from './saved-demo';
import { ServerPanel } from './server-panel';
import { StartDemoButton } from './start-demo-button';

const lanes = [
  { place: 0, name: 'Asha' },
  { place: 'server' as const, name: 'Server' },
  { place: 1, name: 'Ravi' },
  { place: 2, name: 'Head office' },
];

export default function DemoScreen() {
  const [saved, setSaved] = useState(readDemo);
  usePageTitle('Demo');
  return (
    <div className="demo">
      <SiteHeader title="Demo" link={{ to: '/lab', label: 'Failure lab' }} />
      {saved ? (
        <RunningDemo key={saved.projectId} saved={saved} onStart={setSaved} />
      ) : (
        <main className="page">
          <h1>See it happen on two devices</h1>
          <p className="measure">
            You get two inspectors, a server and a head office on one page, with invented data.
          </p>
          <StartDemoButton label="Start the demo" onStart={setSaved} />
        </main>
      )}
    </div>
  );
}

type RunningProps = { saved: SavedDemo; onStart: (demo: SavedDemo) => void };

function RunningDemo({ saved, onStart }: RunningProps) {
  const [demo, setDemo] = useState<Demo | null>(null);
  useEffect(() => {
    const opened = openDemo(saved);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opened here so it can be closed
    setDemo(opened);
    return () => opened.close();
  }, [saved]);

  const state = useSyncExternalStore(demo?.subscribe ?? never, demo?.getState ?? noState);
  const sessions = demo?.sessions;
  const asha = useSessionView(sessions?.Asha ?? null, memberOf(saved, 'field'), 'Asha');
  const ravi = useSessionView(sessions?.Ravi ?? null, memberOf(saved, 'field'), 'Ravi');
  const headOffice = useSessionView(
    sessions?.['Head office'] ?? null,
    memberOf(saved, 'head-office'),
    'Head office',
  );

  if (headOffice.connection === 'no-access') {
    return (
      <main className="page">
        <Message title="This demo has ended">
          Demos are deleted after {demoHours} hours. You can start a new one.
        </Message>
        <StartDemoButton label="Start a new demo" onStart={onStart} />
      </main>
    );
  }
  if (headOffice.connection === 'no-storage') {
    return (
      <main className="page">
        <StorageBlocked />
      </main>
    );
  }
  if (!demo || !state || !asha.data || !ravi.data || !headOffice.data) {
    const stuck = headOffice.connection === 'offline' || headOffice.connection === 'trouble';
    return (
      <main className="page">
        {stuck ? (
          <Message
            title="The server cannot be reached"
            action={{ label: 'Try again', onClick: () => location.reload() }}
          >
            The demo needs a connection to begin. Check yours, then try again.
          </Message>
        ) : (
          <Loading what="the demo" />
        )}
      </main>
    );
  }
  return (
    <Bench
      saved={saved}
      demo={demo}
      state={state}
      devices={{ Asha: asha.data, Ravi: ravi.data, 'Head office': headOffice.data }}
      onStart={onStart}
    />
  );
}

type BenchProps = RunningProps & {
  demo: Demo;
  state: DemoState;
  devices: Record<Person, NonNullable<ReturnType<typeof useSessionView>['data']>>;
};

type Panel = Person | 'Server';
const panels: Panel[] = ['Asha', 'Ravi', 'Server', 'Head office'];

function Bench({ saved, demo, state, devices, onStart }: BenchProps) {
  const { offline, events, log } = state;
  const situation: DemoSituation = {
    ashaOnline: !offline.has('Asha'),
    raviOnline: !offline.has('Ravi'),
    asha: devices.Asha.contents,
    ravi: devices.Ravi.contents,
    headOffice: devices['Head office'].contents,
  };
  const [step, setStep] = useState(saved.guideStep);
  /** Only matters on a small screen, which has room for one panel at a time. */
  const [shown, setShown] = useState<Panel>(guideSteps[step]?.look ?? 'Asha');

  const reached = nextStep(step, situation);
  if (reached !== step) {
    setStep(reached);
    setShown(guideSteps[reached]?.look ?? 'Asha');
  }
  useEffect(
    () => keepDemo({ ...saved, guideStep: step, offline: [...offline] }),
    [saved, step, offline],
  );
  const current = guideSteps[step];

  function showWhere() {
    setShown(current?.look ?? 'Asha');
    // After the update, because a small screen hides the panel until it is chosen.
    requestAnimationFrame(() => {
      document.querySelector('.unit.look')?.scrollIntoView({ block: 'start' });
    });
  }

  return (
    <main className="demo-page">
      <h1 className="visually-hidden">Two-device demo</h1>
      <GuidePanel
        step={step}
        missing={current?.missing?.(situation) ?? null}
        onDoStep={() => doStep(demo, step)}
        onShow={showWhere}
      />

      <div className="panel-tabs" role="group" aria-label="Choose what to look at">
        {panels.map((panel) => (
          <button
            key={panel}
            type="button"
            aria-pressed={shown === panel}
            onClick={() => setShown(panel)}
          >
            {panel}
          </button>
        ))}
      </div>

      <div className="bench" data-shown={shown}>
        <DevicePanel
          data={devices.Asha}
          online={situation.ashaOnline}
          look={current?.look === 'Asha'}
          onSwitch={(online) => demo.setOnline('Asha', online)}
        />
        <Cable person="Asha" online={situation.ashaOnline} events={events} />
        <ServerPanel log={log} forms={situation.headOffice.forms} />
        <Cable person="Ravi" online={situation.raviOnline} events={events} />
        <DevicePanel
          data={devices.Ravi}
          online={situation.raviOnline}
          look={current?.look === 'Ravi'}
          onSwitch={(online) => demo.setOnline('Ravi', online)}
        />
        <HeadOfficePanel
          data={devices['Head office']}
          look={current?.look === 'Head office'}
          canSplit={step >= splitStep}
          onSplit={demo.splitContact}
        />
      </div>

      <section className="demo-timeline">
        <h2>What has happened so far</h2>
        {events.length === 0 ? (
          <p className="soft">Nothing yet. Every save and every message will appear here.</p>
        ) : (
          <>
            <Timeline label="Timeline of the demo" lanes={lanes} events={events} spacing={64} />
            <p>Newest: {describeEvent(lanes, events[events.length - 1])}</p>
          </>
        )}
      </section>

      <footer className="demo-notes">
        <p className="measure">
          <b>What is real here?</b> Both devices run the app’s own sync code, keep their own storage
          in this browser and talk to a real server. Only the signal switch is pretended. The names
          and buildings are invented, and this demo is deleted after {demoHours} hours.
        </p>
        <StartDemoButton label="Start again" className="button quiet" onStart={onStart} />
      </footer>
    </main>
  );
}

/** The ribbon between a device and the server. It flows when something travels along it. */
function Cable(props: { person: 'Asha' | 'Ravi'; online: boolean; events: TraceEvent[] }) {
  const { person, online, events } = props;
  const place = people.indexOf(person);
  const last = events.findLastIndex(
    (event) => event.to !== undefined && (event.place === place || event.to === place),
  );
  const outgoing = events[last]?.place === place;
  const side = person === 'Asha' ? 'side-1' : 'side-2';
  const path = person === 'Asha' ? 'M0 20C60 20 40 50 100 50' : 'M100 20C40 20 60 50 0 50';
  return (
    <svg className="cable" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path
        // A new key starts the movement again.
        key={last}
        className={online ? `ribbon ${side} ${outgoing ? '' : 'incoming'}` : 'ribbon cut'}
        d={path}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** Does what the guide asks, through the same actions a visitor has. */
async function doStep(demo: Demo, step: number): Promise<void> {
  switch (step) {
    case 0:
      demo.setOnline('Asha', false);
      return demo.setOnline('Ravi', false);
    case 1:
      demo.setOnline('Asha', false);
      demo.setOnline('Ravi', false);
      await demo.answer('Asha', 'fire-exit', 'clear');
      return demo.answer('Ravi', 'fire-exit', 'blocked');
    case 2:
      demo.setOnline('Asha', true);
      return demo.setOnline('Ravi', true);
    case 3:
      return demo.answer('Head office', 'fire-exit', 'blocked');
    case 4:
      demo.setOnline('Asha', false);
      return demo.answer('Asha', 'contact', 'Meera Shah');
    case 5:
      return demo.splitContact();
    default:
      return demo.setOnline('Asha', true);
  }
}

function memberOf(saved: SavedDemo, role: Membership['role']): Membership {
  const token = role === 'field' ? saved.fieldToken : saved.headOfficeToken;
  return { projectId: saved.projectId, name: 'Demo', role, token };
}

const never = () => () => undefined;
const noState = () => null;
