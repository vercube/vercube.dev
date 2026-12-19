export type UserName = 'Ada' | 'Linus' | 'Grace';

/** What the page is told about the calls, as they happen. */
export type CacheEvent =
  /** First line of every stream: how long an entry stays fresh and how long the database takes, in milliseconds. */
  | { type: 'hello'; maxAge: number; takes: number }
  /** `getUser()` was called this many times at once. */
  | { type: 'call'; name: UserName; count: number }
  /** The database was asked. */
  | { type: 'query'; name: UserName }
  /** The database answered, and what it said is cached from now on. */
  | { type: 'result'; name: UserName }
  /** One call returned, with what the cache had or with what the database said. */
  | { type: 'answered'; name: UserName; source: 'cache' | 'database' }
  /** The user changed, and the entry was dropped. */
  | { type: 'dropped'; name: UserName };
