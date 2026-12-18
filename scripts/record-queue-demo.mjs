// Records what demos/queue reports during a short scenario, for the docs to play back before the live run:
//   node scripts/build-demos.mjs && node scripts/record-queue-demo.mjs
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const url = 'http://localhost:3000';
const app = spawn(process.execPath, [path('public/demos/queue.mjs')], { stdio: ['ignore', 'ignore', 'inherit'] });
app.on('exit', (code) => {
  if (code) throw new Error(`The demo app ended with ${code}`);
});
const call = (method, route, data) => {
  const init = { method, headers: { 'content-type': 'application/json' } };
  init.body = JSON.stringify(data);
  return fetch(url + route, init);
};
const send = (count, to = 'ada@example.com') => call('POST', '/mails', { to, count });

while (!(await fetch(`${url}/_health/live`).catch(() => undefined))?.ok) await sleep(100);

const events = [];
const { body } = await fetch(`${url}/events`);
const started = performance.now();
void body
  .pipeThrough(new TextDecoderStream())
  .pipeTo(
    new WritableStream({
      write(text) {
        const t = Math.round(performance.now() - started);
        for (const line of text.trim().split('\n')) events.push({ t, event: JSON.parse(line) });
      },
    }),
  )
  .catch(() => {}); // ends with the app

const at = (ms) => sleep(Math.max(0, ms - (performance.now() - started)));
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

app.kill('SIGKILL');
writeFileSync(path('demos/queue/recording.json'), `[\n${events.map((event) => `  ${JSON.stringify(event)}`).join(',\n')}\n]\n`);
console.log(`${events.length} events`);
