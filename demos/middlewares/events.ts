export type MiddlewareName = 'Audit' | 'Timer' | 'ApiKey';
export type OrderMethod = 'GET' | 'POST';

/** What the page is told about every request to `/orders`, as it happens. */
export type MiddlewareEvent =
  /** First line of every stream. */
  | { type: 'hello' }
  /** A request was sent, with an API key or without one. */
  | { type: 'sent'; id: number; method: OrderMethod; key: boolean }
  /** A middleware ran, before the handler or after it. A stopped request goes no further. */
  | { type: 'hook'; id: number; name: MiddlewareName; on: 'request' | 'response'; stopped: boolean }
  /** The handler of the route ran. */
  | { type: 'handled'; id: number }
  /** The answer, and what the `x-took` header says, if it is there. */
  | { type: 'answered'; id: number; status: number; took?: string };
