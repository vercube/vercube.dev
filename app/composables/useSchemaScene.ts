import type { Draft, Field, ValidationEvent } from '~~/demos/validation/events';

export type SchemaStep = Exclude<ValidationEvent, { type: 'hello' }> & { seq: number };

export interface SchemaState {
  /** The last things that happened, oldest first. Each has a number of its own. */
  steps: SchemaStep[];
  /** The body of the next request. */
  draft: Draft;
  created: number;
  refused: number;
}

export type SchemaHot = Field | 'handler' | undefined;

/** How long the stage takes from one station to the next, and to read the fields, in milliseconds. */
export const LEG_MS = 620;
export const READ_MS = 760;

/** A body the schema lets through, and for every field a value it does not. */
export const GOOD: Draft = { name: 'Ada', email: 'ada@example.com', age: 36 };
export const BAD: Draft = { name: 'A', email: 'ada', age: 12 };

const KEPT = 30;

const fresh = (): SchemaState => ({ steps: [], draft: { ...GOOD }, created: 0, refused: 0 });

/** Turns what the route answers into the state of the stage. */
export function useSchemaScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<SchemaHot>();
  let seq = 0;
  let timers: ReturnType<typeof setTimeout>[] = [];
  let cooling: ReturnType<typeof setTimeout> | undefined;

  function tell(text: string, part: SchemaHot) {
    caption.value = text;
    hot.value = part;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1800);
  }

  /** Says it when the stage shows it. */
  const later = (ms: number, text: string, part?: SchemaHot) => timers.push(setTimeout(() => tell(text, part), ms));

  function dispatch(event: ValidationEvent) {
    if (event.type === 'hello') return;
    state.value.steps = [...state.value.steps.slice(-KEPT), { ...event, seq: ++seq }];

    switch (event.type) {
      case 'sent': {
        tell('POST /users. Before the handler, the body goes to the schema.', undefined);
        break;
      }
      case 'handled': {
        state.value.created++;
        later(LEG_MS + READ_MS, `Every field passes, and the schema fills in role: "${event.role}".`, 'role');
        later(2 * LEG_MS + READ_MS + 300, 'The handler runs, with what the schema returned.', 'handler');
        break;
      }
      case 'answered': {
        const [first, ...rest] = event.issues;
        if (!first) break;
        state.value.refused++;
        const more = rest.length > 0 ? ` ${rest.length} more in the answer.` : '';
        later(
          LEG_MS + READ_MS,
          `${event.status}, and the handler never runs. ${first.field}: ${first.message}.${more}`,
          first.field,
        );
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
    const { draft } = state.value;
    state.value = { ...fresh(), draft };
    caption.value = '';
    hot.value = undefined;
  }
  onScopeDispose(quiet);

  return { state, caption, hot, dispatch, reset };
}
