import type { ContainerEvent, Lifetime, Step } from '~~/demos/di/events';

export type Driver = 'PostgresDatabase' | 'MemoryDatabase';

export interface ContainerState {
  /** Grows with every container that is built, and with every reset. */
  id: number;
  lifetime: Lifetime;
  driver: Driver;
  steps: Step[];
}

export type ContainerHot = Lifetime | 'inject' | 'driver' | undefined;

/** How long the stage takes for one step, and to clear away the container before. */
export const STEP_MS = 230;
export const CLEAR_MS = 450;

const fresh = (id = 0): ContainerState => ({ id, lifetime: 'singleton', driver: 'PostgresDatabase', steps: [] });

/** Turns the containers that are built into the state of the stage. */
export function useContainerScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<ContainerHot>();
  let timers: ReturnType<typeof setTimeout>[] = [];

  function quiet() {
    for (const timer of timers) clearTimeout(timer);
    timers = [];
  }

  function dispatch(event: ContainerEvent) {
    if (event.type !== 'built') return;
    const { lifetime, steps } = event;
    const driver = event.driver as Driver;
    const swapped = state.value.steps.length > 0 && driver !== state.value.driver;
    state.value = { id: state.value.id + 1, lifetime, driver, steps };
    quiet();
    caption.value = 'A new container resolves Users, Orders and Reports.';
    hot.value = 'inject';
    timers.push(
      setTimeout(
        () => {
          hot.value = swapped ? 'driver' : lifetime;
          if (swapped) caption.value = `${driver} now answers for Database. The services did not change.`;
          else if (lifetime === 'singleton') caption.value = 'Bound as a singleton: all three share one database.';
          else caption.value = 'Bound as transient: each service has a database of its own.';
        },
        CLEAR_MS + steps.length * STEP_MS,
      ),
      setTimeout(() => (hot.value = undefined), CLEAR_MS + steps.length * STEP_MS + 2200),
    );
  }

  function reset() {
    quiet();
    state.value = fresh(state.value.id + 1);
    caption.value = '';
    hot.value = undefined;
  }
  onScopeDispose(quiet);

  return { state, caption, hot, dispatch, reset };
}
