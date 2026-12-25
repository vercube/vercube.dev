/** What the page is told about the cluster, as it happens. Replicas are numbered from 1. */
export type ClusterEvent =
  /** First line of every stream: when the next occurrence is due, and who is up. */
  | { type: 'hello'; every: number; due: number; up: number[]; starting: number[] }
  | { type: 'replica'; replica: number; state: 'off' | 'starting' | 'on' }
  /** A replica asked for an occurrence. One of them gets it. */
  | { type: 'claim'; replica: number; won: boolean }
  /** The overlap lock was taken or extended by a heartbeat, for `ttl` milliseconds from now. */
  | { type: 'lock'; replica: number; ttl: number; beat: boolean }
  /** The lock is free again: given back, or expired because its owner is gone. */
  | { type: 'unlock'; expired: boolean }
  /** The handler began. `takes` is how long the report will need. */
  | { type: 'run'; replica: number; takes: number }
  /** How an occurrence ended on a replica. */
  | { type: 'outcome'; replica: number; outcome: string };
