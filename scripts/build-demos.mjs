// Bundles each app in demos/ into one file the docs start in a container: public/demos/<name>.mjs.
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'rolldown';

const root = fileURLToPath(new URL('../demos/', import.meta.url));

for (const name of readdirSync(root)) {
  // some are only a recording
  if (!existsSync(`${root}${name}/index.ts`)) continue;
  await build({
    input: `${root}${name}/index.ts`,
    platform: 'node',
    // optional transports and tooling the demos never load
    external: ['bullmq', 'ioredis', 'amqplib', 'kafkajs', 'pg'],
    // the scheduler's commands need the whole Vercube CLI, and a demo has no command line
    plugins: [
      {
        name: 'no-cli',
        load: (id) => (id.includes('/@vercube/scheduler/dist/Cli.') ? 'export const SchedulerCommand = undefined;' : undefined),
      },
    ],
    transform: { decorator: { legacy: true } },
    output: {
      file: fileURLToPath(new URL(`../public/demos/${name}.mjs`, import.meta.url)),
      codeSplitting: false,
      minify: true,
      // the DI container names services by their class
      keepNames: true,
    },
  });
}
