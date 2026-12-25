export type VisitorName = 'Guest' | 'Ada' | 'Grace';
export type DoorPath = '/news' | '/profile' | '/admin';

/** What the page is told about the requests, as they happen. */
export type AuthEvent =
  /** First line of every stream. */
  | { type: 'hello' }
  /** The provider was asked about a request. `error` is what it said, if it refused. */
  | { type: 'checked'; name: VisitorName; error?: string }
  /** A request was answered. */
  | { type: 'answered'; name: VisitorName; path: DoorPath; status: number };
