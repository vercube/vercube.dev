import type { CacheEvent, UserName } from '~~/demos/cache/events';

export type CacheFlight = Exclude<CacheEvent, { type: 'hello' }> & { id: number };

export interface CacheState {
  /** The last things that happened, oldest first. Each has an id of its own. */
  flights: CacheFlight[];
  /** Who is in focus: whose user the next call gets. */
  sender: UserName;
  /** How long an entry stays fresh, in milliseconds. */
  maxAge: number;
  answers: number;
  queries: number;
}

export type CacheHot = 'cache' | 'query' | 'invalidate' | undefined;

const KEPT = 40;

const fresh = (): CacheState => ({ flights: [], sender: 'Ada', maxAge: 6000, answers: 0, queries: 0 });

/** Turns the calls of the cached method into the state of the stage. */
export function useCacheScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<CacheHot>();
  let id = 0;
  /** How many calls of the last press were for one user at once. */
  let together = 1;
  let cooling: ReturnType<typeof setTimeout> | undefined;
  const aging = new Map<UserName, ReturnType<typeof setTimeout>>();

  function tell(text: string, part: CacheHot) {
    caption.value = text;
    hot.value = part;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1800);
  }

  function forget(name: UserName) {
    clearTimeout(aging.get(name));
    aging.delete(name);
  }

  function dispatch(event: CacheEvent) {
    if (event.type === 'hello') {
      state.value.maxAge = event.maxAge;
      return;
    }
    const { name } = event;
    state.value.flights = [...state.value.flights.slice(-KEPT), { ...event, id: ++id }];
    switch (event.type) {
      case 'call': {
        state.value.sender = name;
        together = event.count;
        break;
      }
      case 'query': {
        state.value.queries++;
        if (together > 1) tell(`${together} calls for ${name} at once. They share one query.`, 'query');
        else tell(`Nothing fresh for ${name} in the cache, so the database is asked.`, 'query');
        break;
      }
      case 'result': {
        forget(name);
        aging.set(
          name,
          setTimeout(() => {
            aging.delete(name);
            tell(`${name}'s entry is older than maxAge. The next call asks the database again.`, 'cache');
          }, state.value.maxAge),
        );
        break;
      }
      case 'answered': {
        state.value.answers++;
        if (event.source === 'cache') tell(`${name} again, straight from the cache. The database is not asked.`, 'cache');
        else if (together === 1)
          caption.value = `The database answered. ${name} is cached for ${state.value.maxAge / 1000} seconds.`;
        break;
      }
      case 'dropped': {
        forget(name);
        tell(`${name} was updated, so the entry is dropped.`, 'invalidate');
      }
    }
  }

  function quiet() {
    clearTimeout(cooling);
    for (const timer of aging.values()) clearTimeout(timer);
    aging.clear();
  }

  function reset() {
    quiet();
    state.value = fresh();
    caption.value = '';
    hot.value = undefined;
  }
  onScopeDispose(quiet);

  return { state, caption, hot, dispatch, reset };
}
