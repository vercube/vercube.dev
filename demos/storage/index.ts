import { createApp } from '@vercube/core';
import { StorageManager } from '@vercube/storage';
import { DemoController } from './DemoController';
import { APP_ENV, APP_PORT, FOLDER, Hub, HUB_PORT } from './Hub';
import { mountStorages, Notes } from './Notes';
import { NotesController } from './NotesController';

// The apps behind <LiveStorage>, run with node in a container in the reader's tab: one that keeps notes, and one
// that starts it, ends it, and talks to the page.
const notes = !!process.env[APP_ENV];

const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: notes ? APP_PORT : HUB_PORT, host: '0.0.0.0' } },
  setup: async (app) => {
    if (notes) {
      app.container.bind(StorageManager);
      app.container.bind(Notes);
      app.container.bind(NotesController);
      mountStorages(app.container.get(StorageManager), FOLDER);
    } else {
      app.container.bind(Hub);
      app.container.bind(DemoController);
    }
  },
});

await app.listen();

if (!notes) {
  const hub = app.container.get(Hub);
  hub.clean();
  await hub.start();
}
