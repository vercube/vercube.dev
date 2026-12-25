import type { Container, Runtime } from 'untainer';

// node:24-alpine as an untainer image, pinned by its tag. Every demo runs on it.
const IMAGE = 'gh:OskarLebuda/untainer-images/node-24-alpine#node-24-alpine-35fb96518a92';
const PORT = 3000;
const IDLE_MS = 3 * 60_000;

export type LivePhase = 'idle' | 'starting' | 'live' | 'stopped' | 'failed';

/** What a start goes through, in order. */
export const LIVE_STEPS = ['Download', 'Linux', 'Node.js', 'Vercube'] as const;

/** Whether this browser can run a container: unkernel needs WebAssembly JSPI. */
export function canRunLive(): boolean {
  return typeof WebAssembly === 'object' && 'Suspending' in WebAssembly;
}

/**
 * Runs an app of demos/ with Node in a Linux container in this tab. Nothing is loaded before `start()`,
 * and the container is gone after three minutes without a request, or with the component.
 */
export function useLiveApp(name: string) {
  const phase = ref<LivePhase>('idle');
  const step = ref(0);
  const bytes = ref(0);

  let runtime: Runtime | undefined;
  let container: Container | undefined;
  let idle: ReturnType<typeof setTimeout> | undefined;
  // Changes with every start and stop, so that a start which was given up does not finish.
  let run = 0;

  async function end(next: LivePhase) {
    run++;
    clearTimeout(idle);
    phase.value = next;
    const closing = runtime;
    runtime = undefined;
    container = undefined;
    await closing?.shutdown({ timeout: 500 }).catch(() => {});
  }

  function touch() {
    clearTimeout(idle);
    idle = setTimeout(() => void end('stopped'), IDLE_MS);
  }

  /** Resolves to true once the app answers. */
  async function start(): Promise<boolean> {
    if (phase.value === 'starting' || phase.value === 'live') return false;
    const current = ++run;
    const given = () => current !== run;
    phase.value = 'starting';
    step.value = 0;
    bytes.value = 0;

    let meter: ReturnType<typeof setInterval> | undefined;
    try {
      const [untainer, source] = await Promise.all([
        import('untainer'),
        fetch(`/demos/${name}.mjs`).then((response) => {
          if (!response.ok) throw new Error(`The demo answered ${response.status}`);
          return response.text();
        }),
      ]);
      const cache = untainer.createChunkCache();
      meter = setInterval(() => (bytes.value = cache.stats.bootBytes + cache.stats.sourceBytes), 100);
      const image = await untainer.loadImage(IMAGE, { cache });
      if (given()) return false;

      step.value = 1;
      const vm = await untainer.createRuntime({ worker: true, memoryMiB: 256 });
      if (given()) {
        void vm.shutdown({ timeout: 500 });
        return false;
      }
      runtime = vm;

      step.value = 2;
      const box = await vm.run(image, { cmd: ['sleep', 'infinity'], ports: [PORT] });
      await box.exec('sh', ['-c', 'cat > /tmp/app.mjs'], { input: source });

      const app = await box.spawn('node', ['/tmp/app.mjs']);
      // Unread pipes would block the app.
      void app.stdout.pipeTo(new WritableStream()).catch(() => {});
      void app.stderr
        .pipeTo(new WritableStream({ write: (chunk) => console.error(new TextDecoder().decode(chunk)) }))
        .catch(() => {});

      step.value = 3;
      await box.ready({ probe: `http:${PORT}/_health/live`, timeout: 120_000 });
      if (given()) return false;

      container = box;
      phase.value = 'live';
      touch();
      return true;
    } catch (error) {
      if (!given()) {
        console.error('[live demo]', error);
        await end('failed');
      }
      return false;
    } finally {
      clearInterval(meter);
    }
  }

  /** A request to the app. JSON in `body`. */
  async function request(method: string, path: string, body?: unknown): Promise<Response> {
    if (!container) throw new Error('The demo is not running');
    touch();
    return container.fetch(path, {
      port: PORT,
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    });
  }

  onScopeDispose(() => void end('idle'));

  return { phase, step, bytes, start, stop: () => end('stopped'), request };
}
