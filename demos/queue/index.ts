import { createApp } from '@vercube/core';
import { defineQueueStrategy, QueuePlugin } from '@vercube/queue';
import { DemoController } from './DemoController';
import { EmailConsumer } from './EmailConsumer';
import { Mailer } from './Mailer';
import { MailServer } from './MailServer';
import { TracedMemoryStrategy } from './TracedMemoryStrategy';

// The app behind <LiveQueue>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' } },
  setup: async (app) => {
    app.addPlugin(QueuePlugin, { strategies: [defineQueueStrategy({ strategy: TracedMemoryStrategy })] });
    app.container.bind(Mailer);
    app.container.bind(MailServer);
    app.container.bind(EmailConsumer);
    app.container.bind(DemoController);
  },
});

await app.container.get(MailServer).toggle(true);
await app.listen();
