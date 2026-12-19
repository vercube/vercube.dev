// Records what each demo reports during a short scenario, for the docs to play back before the live run:
//   node scripts/build-demos.mjs && node scripts/record-demos.mjs [name]
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const PORT = 3900;
const url = `http://localhost:${PORT}`;

const call = (method, route, data = {}) => {
  const init = { method, headers: { 'content-type': 'application/json' } };
  init.body = JSON.stringify(data);
  return fetch(url + route, init);
};

/** What happens in each recording. `at` waits until that many milliseconds in, `seen` for an event. */
const scenarios = {
  async queue({ at }) {
    const send = (count, to = 'ada@example.com') => call('POST', '/mails', { to, count });
    await at(500);
    await send(1);
    await at(2400);
    await send(7);
    await at(7200);
    await call('PUT', '/server', { up: false });
    await at(8000);
    await send(2);
    await at(11_000);
    await call('PUT', '/server', { up: true });
    await at(14_600);
    await send(1, 'nobody');
    await at(15_600);
  },
  async scheduler({ seen }) {
    const run = () => seen((event) => event.type === 'run');
    await run();
    await run();
    // killed while it works: its lock outlives it, and the next occurrence is skipped
    const { replica } = await run();
    await sleep(900);
    await call('PUT', '/replicas', { replica, up: false });
    await seen((event) => event.type === 'unlock');
    await run();
    await sleep(600);
    await call('PUT', '/replicas', { replica, up: true });
    await seen((event) => event.type === 'replica' && event.state === 'on');
    await call('POST', '/slow');
    await run();
    await seen((event) => event.outcome === 'completed');
    await sleep(600);
  },
  async websockets({ at }) {
    const send = (name, event) => call('POST', '/send', { name, event });
    await at(700);
    await send('Ada', 'message');
    await at(3400);
    await send('Radia', 'typing');
    await at(5200);
    await send('Radia', 'message');
    await at(8000);
    await send('Grace', 'ping');
    await at(10_400);
    await call('POST', '/knock');
    await at(13_000);
    await send('Edsger', 'message');
    await at(13_300);
    await send('Linus', 'message');
    await at(15_200);
  },
  async auth({ at }) {
    const visit = (name, path) => call('POST', '/visit', { name, path });
    await at(600);
    await visit('Guest', '/news');
    await at(3200);
    await visit('Guest', '/profile');
    await at(6000);
    await visit('Ada', '/profile');
    await at(8800);
    await visit('Ada', '/admin');
    await at(11_600);
    await visit('Grace', '/admin');
    await at(12_400);
  },
  async storage({ at, seen }) {
    const save = (mount) => call('POST', '/save', { mount });
    const read = (mount) => call('POST', '/read', { mount });
    for (let i = 0; i < 3; i++) {
      await at(600 + i * 1100);
      await save('cache');
      await at(1150 + i * 1100);
      await save('files');
    }
    await at(4700);
    await read('cache');
    await at(7200);
    const up = seen((event) => event.state === 'on');
    await call('POST', '/restart');
    await up;
    await sleep(2600);
    await read('cache');
    await sleep(2800);
    await read('files');
    await sleep(600);
  },
  async di({ at }) {
    const build = (lifetime, driver) => call('POST', '/build', { lifetime, driver });
    await at(600);
    await build('singleton', 'PostgresDatabase');
    await at(5600);
    await build('transient', 'PostgresDatabase');
    await at(10_600);
    await build('singleton', 'MemoryDatabase');
    await at(11_200);
  },
  async cache({ at }) {
    const get = (name, count = 1) => call('POST', '/get', { name, count });
    await at(600);
    await get('Ada');
    await at(3200);
    await get('Ada');
    await at(4000);
    await get('Ada');
    await at(5000);
    await get('Linus', 5);
    await at(7600);
    await get('Linus');
    // Ada's entry is too old by now
    await at(9200);
    await get('Ada');
    await at(11_800);
    await call('POST', '/update', { name: 'Linus' });
    await at(13_200);
  },
  async middlewares({ at }) {
    const send = (method, key) => call('POST', '/send', { method, key });
    await at(600);
    await send('GET', true);
    await at(4600);
    await send('GET', false);
    await at(8000);
    await send('POST', true);
    await at(12_400);
    await send('POST', false);
    await at(15_800);
  },
  async validation({ at }) {
    const good = { name: 'Ada', email: 'ada@example.com', age: 36 };
    const send = (body) => call('POST', '/send', { ...good, ...body });
    await at(600);
    await send({});
    await at(4400);
    await send({ email: 'ada' });
    await at(8600);
    await send({ name: 'A', age: 12 });
    await at(12_800);
    await send({});
    await at(16_200);
  },
};

async function record(name) {
  // a group of its own, so that the processes it starts end with it
  const app = spawn(process.execPath, [path(`public/demos/${name}.mjs`)], {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, PORT: String(PORT) },
    detached: true,
  });
  app.on('exit', (code) => {
    if (code) throw new Error(`The demo app ended with ${code}`);
  });

  while (!(await fetch(`${url}/_health/live`).catch(() => undefined))?.ok) await sleep(100);
  // replicas come up after the app does
  await sleep(1500);

  const events = [];
  const waiting = new Set();
  const { body } = await fetch(`${url}/events`);
  const started = performance.now();
  const take = (event) => {
    events.push({ t: Math.round(performance.now() - started), event });
    for (const one of waiting) {
      if (!one.wanted(event)) continue;
      waiting.delete(one);
      one.resolve(event);
    }
  };
  void body
    .pipeThrough(new TextDecoderStream())
    .pipeTo(
      new WritableStream({
        write(text) {
          for (const line of text.trim().split('\n')) take(JSON.parse(line));
        },
      }),
    )
    .catch(() => {}); // ends with the app

  await scenarios[name]({
    at: (ms) => sleep(Math.max(0, ms - (performance.now() - started))),
    seen: (wanted) => new Promise((resolve) => waiting.add({ wanted, resolve })),
  });

  process.kill(-app.pid, 'SIGKILL');
  const lines = events.map((event) => `  ${JSON.stringify(event)}`).join(',\n');
  writeFileSync(path(`demos/${name}/recording.json`), `[\n${lines}\n]\n`);
  console.log(`${name}: ${events.length} events, ${(events.at(-1).t / 1000).toFixed(1)} s`);
}

for (const name of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenarios)) await record(name);
