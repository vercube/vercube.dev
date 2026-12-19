import { spawn } from 'node:child_process';
import { MemoryStore } from '@vercube/scheduler/stores/MemoryStore';
import type { ClusterEvent } from './events';
import type { ChildProcess } from 'node:child_process';
import { REPLICA_ENV } from './hub';

export const REPLICAS = 3;
/** As in ReportJobs.ts. */
const EVERY_MS = 4000;
const REPORT_MS = 1800;
/** Longer than two intervals, so that the occurrences in between find the job still running. */
const SLOW_REPORT_MS = 9500;

/** The replicas, each a process of its own, and the store they share. */
export class Cluster {
  public emit: (event: ClusterEvent) => void = () => {};

  private readonly fStore: MemoryStore = new MemoryStore();
  private readonly fProcesses: Map<number, ChildProcess> = new Map();
  private readonly fReady: Set<number> = new Set();
  private fExpiry: ReturnType<typeof setTimeout> | undefined;
  private fSlow: boolean = false;

  /** @returns {ClusterEvent} What a page that starts watching has to know */
  public hello(): ClusterEvent {
    return {
      type: 'hello',
      every: EVERY_MS,
      due: EVERY_MS - (Date.now() % EVERY_MS),
      up: [...this.fReady],
      starting: [...this.fProcesses.keys()].filter((replica) => !this.fReady.has(replica)),
    };
  }

  /**
   * Starts the process of a replica.
   *
   * @param {number} replica - Its number
   * @returns {void}
   */
  public start(replica: number): void {
    if (this.fProcesses.has(replica)) {
      return;
    }

    const child = spawn(process.execPath, [process.argv[1]!], {
      env: { ...process.env, [REPLICA_ENV]: String(replica) },
      stdio: ['ignore', 'ignore', 'inherit'],
    });

    this.fProcesses.set(replica, child);
    this.emit({ type: 'replica', replica, state: 'starting' });
    child.on('exit', () => {
      this.fProcesses.delete(replica);
      this.fReady.delete(replica);
      this.emit({ type: 'replica', replica, state: 'off' });
    });
  }

  /**
   * Kills a replica the hard way: it gets no chance to give its lock back.
   *
   * @param {number} replica - Its number
   * @returns {void}
   */
  public kill(replica: number): void {
    this.fProcesses.get(replica)?.kill('SIGKILL');
  }

  /**
   * @param {number} replica - The replica whose timers are armed now
   * @returns {void}
   */
  public ready(replica: number): void {
    this.fReady.add(replica);
    this.emit({ type: 'replica', replica, state: 'on' });
  }

  /** Makes the next report a slow one. */
  public slow(): void {
    this.fSlow = true;
  }

  /**
   * Makes a report.
   *
   * @param {number} replica - The replica that asked for it
   * @returns {Promise<void>} Resolves once it is made
   */
  public async report(replica: number): Promise<void> {
    const takes = this.fSlow ? SLOW_REPORT_MS : REPORT_MS;

    this.fSlow = false;
    this.emit({ type: 'run', replica, takes });
    await new Promise((resolve) => setTimeout(resolve, takes));
  }

  /**
   * Runs an operation of the store for a replica, and tells the page what came of it.
   *
   * @param {number} replica - The replica that asked
   * @param {string} operation - Method of the store
   * @param {unknown[]} args - Its arguments
   * @returns {Promise<unknown>} Its result
   */
  public async ask(replica: number, operation: string, args: unknown[]): Promise<unknown> {
    const result = await (this.fStore as unknown as Record<string, (...args: unknown[]) => Promise<unknown>>)[operation]!(
      ...args,
    );
    const key = String(args[0]);

    if (operation === 'claim' && key.startsWith('occ:')) {
      this.emit({ type: 'claim', replica, won: !!result });
    } else if (key.startsWith('active:') && result) {
      clearTimeout(this.fExpiry);

      if (operation === 'release') {
        this.emit({ type: 'unlock', expired: false });
      } else {
        const ttl = args[2] as number;

        this.emit({ type: 'lock', replica, ttl, beat: operation === 'extend' });
        this.fExpiry = setTimeout(() => this.emit({ type: 'unlock', expired: true }), ttl);
      }
    }

    return result;
  }
}
