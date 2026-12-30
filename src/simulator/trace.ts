/** Where something happened: a device by its number, or the server. */
export type Place = number | 'server';

export type TraceEvent = {
  /** Simulated milliseconds since the start. */
  at: number;
  place: Place;
  /** Set when a message travelled from `place` to somewhere else. */
  to?: Place;
  kind:
    | 'saved'
    | 'sent'
    | 'replied'
    | 'lost'
    | 'crashed'
    | 'restarted'
    | 'copied'
    | 'went-offline'
    | 'came-online'
    | 'clock-changed'
    | 'form-published';
  text: string;
  opIds?: string[];
  /** For a saved answer: which questions it answered, as "record/question". */
  questions?: string[];
};
