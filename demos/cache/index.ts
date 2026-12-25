import { CacheManager } from '@vercube/cache';
import { createApp } from '@vercube/core';
import { StorageManager } from '@vercube/storage';
import { MemoryStorage } from '@vercube/storage/drivers/MemoryStorage';
import { Database } from './Database';
import { DemoController } from './DemoController';
import { UsersService } from './UsersService';

// The app behind <LiveCache>, run with node in a container in the reader's tab.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' } },
  setup: async (app) => {
    app.container.bind(StorageManager);
    app.container.bind(CacheManager);
    app.container.get(StorageManager).mount({ name: 'cache', storage: MemoryStorage });
    app.container.get(CacheManager).configure({ storage: 'cache' });
    app.container.bind(Database);
    app.container.bind(UsersService);
    app.container.bind(DemoController);
  },
});

await app.listen();
