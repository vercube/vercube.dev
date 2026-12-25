import type { ChatMessage, Person, SocketEvent } from './events';

export const PORT = Number(process.env.PORT ?? 3000);

const PEOPLE: Person[] = [
  { name: 'Ada', room: 'design' },
  { name: 'Linus', room: 'design' },
  { name: 'Grace', room: 'design' },
  { name: 'Alan', room: 'support' },
  { name: 'Radia', room: 'support' },
  { name: 'Edsger', room: 'support' },
];

/** The clients of the demo. Each holds a socket of its own to the gateway, as a browser would. */
export class People {
  public emit: (event: SocketEvent) => void = () => {};

  private readonly fSockets: Map<string, WebSocket> = new Map();

  /** @returns {SocketEvent} What a page that starts watching has to know */
  public hello(): SocketEvent {
    return { type: 'hello', people: PEOPLE };
  }

  /** @returns {Promise<void>} Resolves once everyone is connected */
  public async connect(): Promise<void> {
    await Promise.all(
      PEOPLE.map(async ({ name, room }) => {
        const socket = this.open(name, room, 'let-me-in');

        this.fSockets.set(name, socket);
        socket.addEventListener('message', ({ data }) => {
          this.emit({ type: 'received', name, event: (JSON.parse(String(data)) as { event: string }).event });
        });
        await new Promise((resolve, reject) => {
          socket.addEventListener('open', resolve);
          socket.addEventListener('error', () => reject(new Error(`${name} could not connect`)));
        });
      }),
    );
  }

  /**
   * Sends a message as one of them.
   *
   * @param {string} name - Who sends it
   * @param {ChatMessage} event - What is sent
   * @returns {void}
   */
  public send(name: string, event: ChatMessage): void {
    this.emit({ type: 'sent', name, event });
    this.fSockets.get(name)?.send(JSON.stringify({ event, data: {} }));
  }

  /** Asks for a connection with a token the gateway does not know. */
  public knock(): void {
    const name = 'Guest';

    this.open(name, 'design', 'guess').addEventListener('error', () => this.emit({ type: 'refused', name }));
  }

  private open(name: string, room: string, token: string): WebSocket {
    return new WebSocket(`ws://127.0.0.1:${PORT}/rooms/${room}?${new URLSearchParams({ name, token })}`);
  }
}
