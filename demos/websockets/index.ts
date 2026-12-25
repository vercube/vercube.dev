import { createApp } from '@vercube/core';
import { WebsocketPlugin } from '@vercube/ws';
import { ChatGateway } from './ChatGateway';
import { DemoController } from './DemoController';
import { People, PORT } from './People';

// The app behind <LiveWebsockets>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: PORT, host: '0.0.0.0' } },
  setup: async (app) => {
    app.addPlugin(WebsocketPlugin);
    app.container.bind(ChatGateway);
    app.container.bind(People);
    app.container.bind(DemoController);
  },
});

await app.listen();
await app.container.get(People).connect();
