/** What the page is told about a job, as it happens. `key` is the same for every attempt of a job. */
export type QueueEvent =
  /** The job is on the queue. `delay` is the backoff it waits for before it can run. */
  | { type: 'published'; key: string; attempt: number; delay: number }
  /** A worker took the job. */
  | { type: 'started'; key: string; attempt: number }
  /** The attempt is over. `invalid` when the payload did not pass the schema, so the handler never ran. */
  | {
      type: 'settled';
      key: string;
      attempt: number;
      status: 'completed' | 'retried' | 'failed' | 'unhandled';
      error?: string;
      invalid?: boolean;
    }
  | { type: 'server'; up: boolean };
