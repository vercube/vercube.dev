import type { MiddlewareEvent, OrderMethod } from '~~/demos/middlewares/events';

export type PipeStep = Exclude<MiddlewareEvent, { type: 'hello' }> & { seq: number };

export interface PipeState {
  /** The last things that happened, oldest first. Each has a number of its own. */
  steps: PipeStep[];
  /** Whether the next request carries an API key. */
  key: boolean;
  /** The route of the last request. */
  method: OrderMethod;
  handled: number;
  logged: number;
  /** What the `x-took` header of the last answer said. */
  took: string;
}

export type PipeHot = 'priority' | 'clock' | 'key' | 'list' | 'create' | 'took' | undefined;

/** How long the stage takes from one station to the next, in milliseconds. Slower than it is, to be seen. */
export const LEG_MS = 520;

const KEPT = 60;

const fresh = (): PipeState => ({ steps: [], key: true, method: 'GET', handled: 0, logged: 0, took: '' });

/** Turns what the middlewares and the handlers report into the state of the stage. */
export function usePipeScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<PipeHot>();
  let seq = 0;
  /** How far each request has come, and which route it took. */
  const requests = new Map<number, { step: number; method: OrderMethod; stopped: boolean }>();
  let timers: ReturnType<typeof setTimeout>[] = [];
  let cooling: ReturnType<typeof setTimeout> | undefined;

  function tell(text: string, part: PipeHot) {
    caption.value = text;
    hot.value = part;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1800);
  }

  /** Says it when the stage shows it: the request is that many stations in. */
  const later = (step: number, text: string, part?: PipeHot) => timers.push(setTimeout(() => tell(text, part), step * LEG_MS));

  function dispatch(event: MiddlewareEvent) {
    if (event.type === 'hello') return;
    state.value.steps = [...state.value.steps.slice(-KEPT), { ...event, seq: ++seq }];

    if (event.type === 'sent') {
      requests.set(event.id, { step: 0, method: event.method, stopped: false });
      state.value.method = event.method;
      tell(`${event.method} /orders, ${event.key ? 'with' : 'without'} an API key.`, undefined);
      return;
    }
    const request = requests.get(event.id);
    if (!request) return;
    const step = ++request.step;

    switch (event.type) {
      case 'hook': {
        if (event.name === 'Audit') {
          state.value.logged++;
          later(step, 'Audit has priority 1, so it runs before the others and logs the attempt.', 'priority');
        } else if (event.on === 'response') {
          later(step, 'After the handler, onResponse of Timer writes the x-took header.', 'took');
        } else if (event.name === 'Timer') {
          later(step, 'onRequest of Timer starts the clock.', 'clock');
        } else if (event.stopped) {
          request.stopped = true;
          later(step, 'No key, so ApiKey throws. The handler never runs, and neither does any onResponse.', 'key');
        } else {
          later(step, 'ApiKey finds the key and lets the request on.', 'key');
        }
        break;
      }
      case 'handled': {
        state.value.handled++;
        later(step, 'Every onRequest let it through, so the handler runs.', request.method === 'GET' ? 'list' : 'create');
        break;
      }
      case 'answered': {
        requests.delete(event.id);
        if (request.stopped) break;
        const { status, took = '' } = event;
        timers.push(setTimeout(() => (state.value.took = took), step * LEG_MS));
        later(step, `${status}. The x-took header says ${took}.`);
      }
    }
  }

  function quiet() {
    clearTimeout(cooling);
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  }

  function reset() {
    quiet();
    requests.clear();
    const { key } = state.value;
    state.value = { ...fresh(), key };
    caption.value = '';
    hot.value = undefined;
  }
  onScopeDispose(quiet);

  return { state, caption, hot, dispatch, reset };
}
