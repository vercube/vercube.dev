import { createApp } from '@vercube/core';
import { Builder } from './Builder';
import { DemoController } from './DemoController';

// The app behind <LiveContainer>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' } },
  setup: async (app) => {
    app.container.bind(Builder);
    app.container.bind(DemoController);
  },
});

await app.listen();
