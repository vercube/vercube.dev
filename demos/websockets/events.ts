export type ChatMessage = 'message' | 'typing' | 'ping';

export interface Person {
  name: string;
  room: string;
}

/** What the page is told about the sockets, as it happens. */
export type SocketEvent =
  /** First line of every stream: who is connected, and where. */
  | { type: 'hello'; people: Person[] }
  /** A client sent a message to the gateway. */
  | { type: 'sent'; name: string; event: ChatMessage }
  /** A client received something. `event` is the name it came under. */
  | { type: 'received'; name: string; event: string }
  /** Somebody asked for a connection and was turned away. */
  | { type: 'refused'; name: string };
