import { type ChildProcess, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { MountName, StorageEvent } from './events';

export const HUB_PORT = Number(process.env.PORT ?? 3000);
export const APP_PORT = HUB_PORT + 1;
export const FOLDER = join(tmpdir(), 'vercube-notes');
/** Environment variable that makes a process the app. Without it, it is the hub. */
export const APP_ENV = 'NOTES_APP';

/** Places in a storage on the stage. */
const PLACES = 8;

/** Starts the app as a process of its own, so that it can be ended and started again, and passes on what the page asks. */
export class Hub {
  public emit: (event: StorageEvent) => void = () => {};

  private fApp: ChildProcess | undefined;
  private fState: StorageEvent = { type: 'app', state: 'off' };
  private fKeys: Record<MountName, string[]> = { cache: [], files: [] };
  private fLast: Record<MountName, string> = { cache: 'note:1', files: 'note:1' };
  private fCount: number = 0;
  /** One thing at a time, in the order it was asked for. */
  private fQueue: Promise<unknown> = Promise.resolve();

  /** @returns {StorageEvent} What a page that starts watching has to know */
  public hello(): StorageEvent {
    return this.fState.state === 'on' ? { type: 'app', state: 'on', keys: this.fKeys } : this.fState;
  }

  /** @returns {void} */
  public clean(): void {
    rmSync(FOLDER, { recursive: true, force: true });
  }

  /** @returns {Promise<void>} Once the app answers */
  public start(): Promise<void> {
    return this.enqueue(() => this.boot());
  }

  /** @returns {Promise<void>} Once the app has been ended and answers again */
  public restart(): Promise<void> {
    return this.enqueue(async () => {
      const ended = new Promise((resolve) => this.fApp?.once('exit', resolve));

      this.fApp?.kill('SIGKILL');
      await ended;
      this.change({ type: 'app', state: 'off' });
      await new Promise((resolve) => setTimeout(resolve, 1300));
      await this.boot();
    });
  }

  /**
   * @param {MountName} mount - The storage to save to
   * @returns {Promise<void>} Once it is saved
   */
  public save(mount: MountName): Promise<void> {
    return this.enqueue(async () => {
      const keys = this.fKeys[mount];

      if (keys.length >= PLACES) {
        const key = keys.shift()!;
        await this.call('/notes/remove', { mount, key });
        this.emit({ type: 'removed', mount, key });
      }

      const key = `note:${++this.fCount}`;
      await this.call('/notes/save', { mount, key });
      keys.push(key);
      this.fLast[mount] = key;
      this.emit({ type: 'saved', mount, key });
    });
  }

  /**
   * @param {MountName} mount - The storage to read the last note from
   * @returns {Promise<void>} Once it is read
   */
  public read(mount: MountName): Promise<void> {
    return this.enqueue(async () => {
      const key = this.fLast[mount];
      const { found } = await this.call<{ found: boolean }>('/notes/read', { mount, key });

      this.emit({ type: 'read', mount, key, found });
    });
  }

  private async boot(): Promise<void> {
    this.change({ type: 'app', state: 'starting' });
    this.fApp = spawn(process.execPath, [process.argv[1]!], {
      env: { ...process.env, [APP_ENV]: '1' },
      stdio: ['ignore', 'ignore', 'inherit'],
    });

    while (!(await fetch(`http://127.0.0.1:${APP_PORT}/_health/live`).catch(() => undefined))?.ok) {
      await new Promise((resolve) => setTimeout(resolve, 80));
    }

    this.fKeys = await this.call('/notes/keys');
    for (const keys of Object.values(this.fKeys)) keys.sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)));
    this.change({ type: 'app', state: 'on', keys: this.fKeys });
  }

  private change(state: StorageEvent): void {
    this.fState = state;
    this.emit(state);
  }

  private enqueue(work: () => Promise<void>): Promise<void> {
    const done = this.fQueue.then(work);
    this.fQueue = done.catch((error) => console.error(error));
    return done;
  }

  private async call<T>(path: string, data?: object): Promise<T> {
    const response = await fetch(
      `http://127.0.0.1:${APP_PORT}${path}`,
      data ? { method: 'POST', body: JSON.stringify(data), headers: { 'content-type': 'application/json' } } : {},
    );
    if (!response.ok) throw new Error(`The app answered ${response.status} to ${path}`);

    return (await response.json()) as T;
  }
}
