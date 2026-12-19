import { AuthProvider } from '@vercube/auth';
import { createApp } from '@vercube/core';
import { AccountController } from './AccountController';
import { DemoController } from './DemoController';
import { Tokens } from './Tokens';
import { TracedProvider } from './TracedProvider';
import { PORT, Visitors } from './Visitors';

// The app behind <LiveAuth>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: PORT, host: '0.0.0.0' } },
  setup: async (app) => {
    app.container.bind(Tokens);
    app.container.bind(Visitors);
    app.container.bind(AuthProvider, TracedProvider);
    app.container.bind(AccountController);
    app.container.bind(DemoController);
  },
});

await app.listen();
