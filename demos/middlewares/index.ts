import { createApp } from '@vercube/core';
import { DemoController } from './DemoController';
import { ApiKey, Audit, OrdersController, Timer } from './OrdersController';
import { follow, followHandlers, PORT } from './Trace';

follow(Timer.prototype, 'Timer');
follow(ApiKey.prototype, 'ApiKey');
follow(Audit.prototype, 'Audit');
followHandlers(OrdersController.prototype, ['list', 'create']);

// The app behind <LiveMiddlewares>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: PORT, host: '0.0.0.0' } },
  setup: async (app) => {
    app.container.bind(OrdersController);
    app.container.bind(DemoController);
  },
});

await app.listen();
