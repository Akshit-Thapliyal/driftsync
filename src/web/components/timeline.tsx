import { useEffect, useRef } from 'react';
import type { Place, TraceEvent } from '../../simulator/trace';

type Lane = { place: Place; name: string };

type Props = {
  label: string;
  lanes: Lane[];
  events: TraceEvent[];
  /** Index of the event to point at. Without it, the newest one is kept in view. */
  selected?: number;
  spacing?: number;
};

const laneHeight = 58;
const start = 24;

/** Draws what each device and the server did, in order. The demo and the failure lab share it. */
export function Timeline({ label, lanes, events, selected, spacing = 44 }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const width = start * 2 + Math.max(events.length, 1) * spacing;
  const height = lanes.length * laneHeight;
  const xOf = (index: number) => start + index * spacing;
  const yOf = (place: Place) =>
    lanes.findIndex((lane) => lane.place === place) * laneHeight + laneHeight / 2;
  const inView = selected ?? events.length - 1;

  useEffect(() => {
    const { current } = box;
    current?.scrollTo({ left: start + inView * spacing - current.clientWidth / 2 });
  }, [inView, spacing]);

  return (
    <figure className="timeline">
      <ul className="lanes" aria-hidden="true">
        {lanes.map(({ place, name }) => (
          <li key={place}>{name}</li>
        ))}
      </ul>
      <div className="timeline-scroll" ref={box} role="region" aria-label={label} tabIndex={0}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          {selected !== undefined && (
            <rect className="pointed" x={xOf(selected) - 14} width="28" height={height} rx="8" />
          )}
          {lanes.map(({ place }) => (
            <path key={place} className="lane" d={`M0 ${yOf(place)}H${width}`} />
          ))}
          {findOfflineTimes(events).map(({ place, from, to }) => (
            <path
              key={`${place}-${from}`}
              className="no-signal"
              d={`M${xOf(from)} ${yOf(place)}H${to === null ? width : xOf(to)}`}
            />
          ))}
          {events.map((event, index) => (
            <Mark
              key={index}
              event={event}
              x={xOf(index)}
              y={yOf(event.place)}
              toY={event.to === undefined ? undefined : yOf(event.to)}
              length={spacing * 0.7}
            />
          ))}
        </svg>
        <ol className="visually-hidden">
          {events.map((event, index) => (
            <li key={index}>{describeEvent(lanes, event)}</li>
          ))}
        </ol>
      </div>
    </figure>
  );
}

/** Every kind has its own shape, so colour is never the only difference. */
function Mark(props: { event: TraceEvent; x: number; y: number; toY?: number; length: number }) {
  const { event, x, y, toY, length } = props;
  if (toY !== undefined) {
    const lost = event.kind === 'lost';
    const end = lost ? 0.5 : 1;
    const [endX, endY] = [x + length * end, y + (toY - y) * end];
    return (
      <g className={lost ? 'message lost' : 'message'}>
        <path d={`M${x} ${y}L${endX} ${endY}`} />
        {lost ? <Cross x={endX} y={endY} /> : <circle cx={endX} cy={endY} r="4" />}
      </g>
    );
  }
  switch (event.kind) {
    case 'saved':
      return <circle className="saved" cx={x} cy={y} r="8" />;
    case 'form-published':
      return <rect className="published" x={x - 8} y={y - 8} width="16" height="16" rx="3" />;
    case 'crashed':
      return (
        <g className="crashed">
          <Cross x={x} y={y} />
        </g>
      );
    default:
      return <circle className="other" cx={x} cy={y} r="5" />;
  }
}

function Cross({ x, y }: { x: number; y: number }) {
  return <path className="cross" d={`M${x - 6} ${y - 6}l12 12M${x + 6} ${y - 6}l-12 12`} />;
}

type OfflineTime = { place: Place; from: number; to: number | null };

export function findOfflineTimes(events: TraceEvent[]): OfflineTime[] {
  const times: OfflineTime[] = [];
  events.forEach(({ place, kind }, index) => {
    if (kind === 'went-offline') times.push({ place, from: index, to: null });
    if (kind !== 'came-online') return;
    const open = times.find((time) => time.place === place && time.to === null);
    if (open) open.to = index;
  });
  return times;
}

/** A reply is told from the side of whoever receives it. */
export function describeEvent(lanes: Lane[], event: TraceEvent | undefined): string {
  if (!event) return '';
  const place = event.kind === 'replied' && event.to !== undefined ? event.to : event.place;
  return `${nameOf(lanes, place)}: ${event.text}`;
}

function nameOf(lanes: Lane[], place: Place): string {
  return lanes.find((lane) => lane.place === place)?.name ?? '';
}
