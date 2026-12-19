// Records the rate limit demo, which has no app to run yet: @vercube/ratelimit is not on npm before 1.6.
// The decisions are those of the real RateLimitManager, built in a checkout of Vercube, on a clock of its own:
//   VERCUBE_PATH=../vercube node scripts/record-ratelimit.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const from = resolve(process.env.VERCUBE_PATH ?? '../vercube', 'packages/ratelimit');
const load = (path) => import(pathToFileURL(path).href);
const { resolve: find } = createRequire(`${from}/package.json`);
const { RateLimitManager } = await load(`${from}/dist/index.mjs`);
const { Container } = await load(find('@vercube/di'));
const { StorageManager } = await load(find('@vercube/storage'));
const { MemoryStorage } = await load(find('@vercube/storage/drivers/MemoryStorage'));

const LIMIT = 5;
const WINDOW = 10_000;
/** A burst shows in a shorter stretch than the window. */
const LATELY = 5000;
const LANES = ['fixed', 'sliding'];
/** The recording starts in the middle of a window. */
const INTO = 5400;
const LENGTH = 15_200;

const container = new Container();
container.bind(StorageManager);
container.bind(RateLimitManager);
const storage = container.get(StorageManager);
await storage.mount({ name: 'default', storage: MemoryStorage });
const limits = container.get(RateLimitManager);
limits.configure({});

const burst = (start, count) => Array.from({ length: count }, (_, i) => start + i * 240);
const requests = new Set([...burst(1600, 6), ...burst(5100, 6), 7700, 9400, 11_300, 13_200]);

const epoch = Math.ceil(Date.now() / WINDOW) * WINDOW;
const clock = (t) => epoch + INTO + t;
const index = (t) => Math.floor(clock(t) / WINDOW);
const count = async (lane, window) =>
  Number((await storage.getItem({ storage: 'default', key: `ratelimit:${lane}:ada:${window}` })) ?? 0);

const events = [];
const passes = { fixed: [], sliding: [] };
const said = {};
/** Adds an event, unless it only repeats the one before. */
function say(t, event, always) {
  const text = JSON.stringify(event);
  if (!always && said[event.type] === text) return;
  said[event.type] = text;
  events.push({ t, event });
}
const both = async (value) => Object.fromEntries(await Promise.all(LANES.map(async (lane) => [lane, await value(lane)])));

say(0, { type: 'window', left: WINDOW - INTO, length: WINDOW });
for (let t = 0; t <= LENGTH; t += 20) {
  if (t > 0 && index(t) !== index(t - 20)) say(t, { type: 'window', left: WINDOW, length: WINDOW }, true);
  if (requests.has(t)) {
    const allowed = await both(async (lane) => {
      const options = { ...limits.resolve({ scope: 'method', name: lane, limit: LIMIT, windowMs: WINDOW, algorithm: lane }) };
      const result = await limits.consume(options, 'ada', clock(t));
      if (result.allowed) passes[lane].push(t);
      return result.allowed;
    });
    say(t, { type: 'request', allowed }, true);
  }
  if (t % 200 === 0 || requests.has(t)) {
    const elapsed = (clock(t) % WINDOW) / WINDOW;
    say(t, {
      type: 'used',
      used: await both(async (lane) => {
        const now = await count(lane, index(t));
        const before = lane === 'sliding' ? await count(lane, index(t) - 1) : 0;
        return Number(Math.min(LIMIT, before * (1 - elapsed) + now).toFixed(2));
      }),
    });
  }
  say(t, { type: 'passed', passed: await both((lane) => passes[lane].filter((at) => at > t - LATELY).length) });
}

const lines = events.map((event) => `  ${JSON.stringify(event)}`).join(',\n');
writeFileSync(fileURLToPath(new URL('../demos/ratelimit/recording.json', import.meta.url)), `[\n${lines}\n]\n`);
console.log(`ratelimit: ${events.length} events, ${(LENGTH / 1000).toFixed(1)} s`);
