import { createApp } from '@vercube/core';
import { DemoController } from './DemoController';
import { followHandler, PORT } from './Trace';
import { UsersController } from './UsersController';

followHandler(UsersController.prototype);

// The app behind <LiveValidation>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: PORT, host: '0.0.0.0' } },
  setup: async (app) => {
    app.container.bind(UsersController);
    app.container.bind(DemoController);
  },
});

await app.listen();
