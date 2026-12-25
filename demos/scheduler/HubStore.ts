import { SchedulerStore } from '@vercube/scheduler';
import type { SchedulerTypes } from '@vercube/scheduler';
import { tell } from './hub';

/** The store of a replica: every claim is a request to the hub, as it would be to Redis. */
export class HubStore extends SchedulerStore {
  public readonly name: string = 'hub';

  public override get capabilities(): SchedulerTypes.StoreCapabilities {
    return { distributed: true };
  }

  public initialize(): void {}

  public claim(key: string, owner: string, ttlMs: number): Promise<boolean> {
    return this.ask('claim', key, owner, ttlMs);
  }

  public extend(key: string, owner: string, ttlMs: number): Promise<boolean> {
    return this.ask('extend', key, owner, ttlMs);
  }

  public release(key: string, owner: string): Promise<boolean> {
    return this.ask('release', key, owner);
  }

  public getState(job: string): Promise<SchedulerTypes.JobState | null> {
    return this.ask('getState', job);
  }

  public async setState(job: string, state: SchedulerTypes.JobState): Promise<void> {
    await this.ask('setState', job, state);
  }

  public async close(): Promise<void> {}

  private async ask<T>(operation: string, ...args: unknown[]): Promise<T> {
    const { result } = await tell<{ result: T }>('/store', { operation, args });

    return result;
  }
}
