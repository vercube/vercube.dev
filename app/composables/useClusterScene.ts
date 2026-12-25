import type { ClusterEvent } from '~~/demos/scheduler/events';

export interface Replica {
  id: number;
  state: 'off' | 'starting' | 'on';
  /** Grows with every occurrence it asks for. */
  asked: number;
  won: boolean;
  /** Milliseconds the run it is at will take, 0 when it runs nothing. */
  takes: number;
  /** Runs it has finished. */
  done: number;
}

export interface ClusterState {
  replicas: Replica[];
  /** Who holds the overlap lock, 0 when it is free. `beat` grows whenever its `ttl` starts over. */
  lock: { holder: number; ttl: number; beat: number };
  /** The grid of occurrences: `at` is one of them on the page's clock, in milliseconds. */
  grid: { every: number; at: number };
  made: number;
}

/** Part of the job that is at work, lit in the code. */
export type ClusterHot = 'every' | 'overlap' | 'lock' | 'work' | undefined;

const fresh = (): ClusterState => ({
  replicas: [1, 2, 3].map((id) => ({ id, state: 'starting', asked: 0, won: false, takes: 0, done: 0 })),
  lock: { holder: 0, ttl: 1, beat: 0 },
  grid: { every: 0, at: 0 },
  made: 0,
});

/** Turns what the cluster reports into the state of the stage. */
export function useClusterScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<ClusterHot>();

  function dispatch(event: ClusterEvent) {
    const { replicas, lock } = state.value;
    const replica = 'replica' in event ? replicas[event.replica - 1]! : undefined;

    switch (event.type) {
      case 'hello': {
        state.value.grid = { every: event.every, at: performance.now() + event.due };
        for (const one of replicas) {
          if (event.up.includes(one.id)) one.state = 'on';
          else one.state = event.starting.includes(one.id) ? 'starting' : 'off';
        }
        break;
      }
      case 'replica': {
        replica!.state = event.state;
        replica!.takes = 0;
        const held = lock.holder === event.replica;
        if (event.state === 'on') caption.value = `Replica ${event.replica} is up, on the same schedule as the others.`;
        if (event.state !== 'off') break;
        if (held) {
          hot.value = 'lock';
          caption.value = `Replica ${event.replica} was killed mid-run. Its lock stays until it expires.`;
        } else if (replicas.some((one) => one.state === 'on')) {
          caption.value = `Replica ${event.replica} was killed. The others carry on.`;
        } else caption.value = 'No replica is up, so nothing runs.';
        break;
      }
      case 'claim': {
        replica!.asked++;
        replica!.won = event.won;
        if (event.won) hot.value = 'every';
        break;
      }
      case 'lock': {
        lock.holder = event.replica;
        lock.ttl = event.ttl;
        lock.beat++;
        if (event.beat) {
          hot.value = 'lock';
          caption.value = `Replica ${event.replica} is still at it, so it extends its lock.`;
        }
        break;
      }
      case 'unlock': {
        lock.holder = 0;
        if (event.expired) caption.value = 'The lock expired. The next occurrence can run again.';
        if (hot.value === 'lock') hot.value = undefined;
        break;
      }
      case 'run': {
        replica!.takes = event.takes;
        hot.value = 'work';
        caption.value = `Replica ${event.replica} got this one. The others stand down.`;
        break;
      }
      case 'outcome': {
        if (event.outcome === 'completed') {
          replica!.takes = 0;
          replica!.done++;
          state.value.made++;
          hot.value = undefined;
        } else if (event.outcome === 'skipped-overlap') {
          replica!.won = false;
          hot.value = 'overlap';
          caption.value = `Skipped: replica ${lock.holder || event.replica} still holds the lock.`;
        }
      }
    }
  }

  function reset() {
    state.value = fresh();
    caption.value = '';
    hot.value = undefined;
  }

  return { state, caption, hot, dispatch, reset };
}
