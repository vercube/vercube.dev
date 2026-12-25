import type { ChatMessage, Person, SocketEvent } from '~~/demos/websockets/events';

export interface Flight {
  id: number;
  /** Who sent it, or who gets it. */
  name: string;
  kind: 'sent' | 'received' | 'refused';
  event: string;
}

export interface SocketState {
  people: Person[];
  /** The last things that went over the wire, oldest first. Each has an id of its own. */
  flights: Flight[];
  /** Who is in focus: the sender. */
  sender: string;
  received: number;
}

export type SocketHot = ChatMessage | 'connect' | undefined;

const KEPT = 40;

const fresh = (): SocketState => ({ people: [], flights: [], sender: 'Ada', received: 0 });

/** Turns what happens on the sockets into the state of the stage. */
export function useSocketScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<SocketHot>();
  let id = 0;
  let cooling: ReturnType<typeof setTimeout> | undefined;

  function light(part: SocketHot) {
    hot.value = part;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1600);
  }

  function fly(flight: Omit<Flight, 'id'>) {
    state.value.flights = [...state.value.flights.slice(-KEPT), { ...flight, id: ++id }];
  }

  function dispatch(event: SocketEvent) {
    switch (event.type) {
      case 'hello': {
        state.value.people = event.people;
        break;
      }
      case 'sent': {
        const room = state.value.people.find((person) => person.name === event.name)?.room;
        state.value.sender = event.name;
        fly({ name: event.name, kind: 'sent', event: event.event });
        light(event.event);
        if (event.event === 'message')
          caption.value = `${event.name} wrote. Everyone in /rooms/${room} gets it, ${event.name} too.`;
        else if (event.event === 'typing') caption.value = `${event.name} is typing. The others in /rooms/${room} see it.`;
        else caption.value = `${event.name} pinged. Only ${event.name} gets the answer.`;
        break;
      }
      case 'received': {
        state.value.received++;
        fly({ name: event.name, kind: 'received', event: event.event });
        break;
      }
      case 'refused': {
        fly({ name: event.name, kind: 'refused', event: '403' });
        light('connect');
        caption.value = 'Wrong token. The handshake ends with 403, and no socket opens.';
      }
    }
  }

  function reset() {
    state.value = fresh();
    caption.value = '';
    clearTimeout(cooling);
    hot.value = undefined;
  }
  onScopeDispose(() => clearTimeout(cooling));

  return { state, caption, hot, dispatch, reset };
}
