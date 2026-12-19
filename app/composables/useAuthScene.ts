import type { AuthEvent, DoorPath, VisitorName } from '~~/demos/auth/events';

export interface Visit {
  id: number;
  name: VisitorName;
  path: DoorPath;
  status: number;
}

export interface AuthState {
  /** The last requests, oldest first. Each has an id of its own. */
  visits: Visit[];
  /** Who is in focus: who sends the next request. */
  sender: VisitorName;
}

export type AuthHot = 'token' | 'role' | 'user' | undefined;

const KEPT = 12;
/** When a card has been read on the stage, and what came of it can be told. */
const READ: Record<DoorPath, number> = { '/news': 500, '/profile': 1250, '/admin': 1250 };

const fresh = (): AuthState => ({ visits: [], sender: 'Guest' });

/** Turns what the provider and the routes answer into the state of the stage. */
export function useAuthScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<AuthHot>();
  let id = 0;
  let error: string | undefined;
  let telling: ReturnType<typeof setTimeout> | undefined;
  let cooling: ReturnType<typeof setTimeout> | undefined;

  function tell(text: string, part: AuthHot) {
    caption.value = text;
    hot.value = part;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1800);
  }

  function dispatch(event: AuthEvent) {
    if (event.type === 'checked') error = event.error;
    if (event.type !== 'answered') return;
    const { name, path, status } = event;
    state.value.sender = name;
    state.value.visits = [...state.value.visits.slice(-KEPT), { id: ++id, name, path, status }];
    clearTimeout(telling);
    caption.value = `${name} asks for ${path}.`;

    let text = `The provider knows the token. The route gets ${name} as its user.`;
    let part: AuthHot = 'user';
    if (path === '/news') {
      text = 'No @Auth() on this route, so nobody is asked.';
      part = undefined;
    } else if (status !== 200) {
      text = `${error}. The request ends with ${status}, and the route never runs.`;
      part = error === 'Role missing' ? 'role' : 'token';
    }
    telling = setTimeout(() => tell(text, part), READ[path]);
  }

  function reset() {
    state.value = fresh();
    caption.value = '';
    clearTimeout(telling);
    clearTimeout(cooling);
    hot.value = undefined;
  }
  onScopeDispose(() => {
    clearTimeout(telling);
    clearTimeout(cooling);
  });

  return { state, caption, hot, dispatch, reset };
}
