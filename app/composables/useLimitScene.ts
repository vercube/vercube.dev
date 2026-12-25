import type { LimitEvent, LimitLane } from '~~/demos/ratelimit/events';

export interface LimitState {
  /** The last requests, oldest first. Each has an id of its own. */
  requests: { id: number; allowed: Record<LimitLane, boolean> }[];
  used: Record<LimitLane, number>;
  passed: Record<LimitLane, number>;
  /** The window that is running. Its id grows with every new one. */
  window: { id: number; left: number; length: number };
}

export type LimitHot = LimitLane | undefined;

export const LIMIT = 5;
const KEPT = 20;

const fresh = (id = 0): LimitState => ({
  requests: [],
  used: { fixed: 0, sliding: 0 },
  passed: { fixed: 0, sliding: 0 },
  window: { id, left: 0, length: 1 },
});

/** Turns what both limits decide into the state of the stage. */
export function useLimitScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<LimitHot>();
  let id = 0;
  let windows = 0;
  let cooling: ReturnType<typeof setTimeout> | undefined;

  function light(lane: LimitHot) {
    hot.value = lane;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1600);
  }

  function dispatch(event: LimitEvent) {
    switch (event.type) {
      case 'window': {
        state.value.window = { id: ++windows, left: event.left, length: event.length };
        if (state.value.requests.length > 0)
          caption.value = 'The window resets. Fixed starts from zero, sliding still counts the last one.';
        break;
      }
      case 'request': {
        const { fixed, sliding } = event.allowed;
        state.value.requests = [...state.value.requests.slice(-KEPT), { id: ++id, allowed: event.allowed }];
        if (fixed && sliding) caption.value = 'Five requests in ten seconds are fine. Both limits let them through.';
        else if (fixed) caption.value = 'Fixed lets five more through, right after the last five. Sliding refuses them.';
        else if (sliding) caption.value = 'Sliding frees one place at a time. Fixed is shut until the next reset.';
        else caption.value = 'One too many. It gets a 429, with Retry-After in the headers.';
        if (fixed !== sliding) light(fixed ? 'fixed' : 'sliding');
        break;
      }
      case 'used': {
        state.value.used = event.used;
        break;
      }
      case 'passed': {
        state.value.passed = event.passed;
      }
    }
  }

  function reset() {
    state.value = fresh(windows);
    caption.value = '';
    clearTimeout(cooling);
    hot.value = undefined;
  }
  onScopeDispose(() => clearTimeout(cooling));

  return { state, caption, hot, dispatch, reset };
}
