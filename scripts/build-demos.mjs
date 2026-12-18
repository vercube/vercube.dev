// Bundles each app in demos/ into one file the docs start in a container: public/demos/<name>.mjs.
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'rolldown';

const root = fileURLToPath(new URL('../demos/', import.meta.url));

for (const name of readdirSync(root)) {
  await build({
    input: `${root}${name}/index.ts`,
    platform: 'node',
    // optional transports and tooling the demos never load
    external: ['bullmq', 'ioredis', 'amqplib', 'kafkajs'],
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
