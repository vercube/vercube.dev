import { createApp } from '@vercube/core';
import { SchedulerManager, SchedulerPlugin } from '@vercube/scheduler';
import { Cluster, REPLICAS } from './Cluster';
import { HUB_PORT, replica, tell } from './hub';
import { HubController } from './HubController';
import { HubStore } from './HubStore';
import { ReportJobs } from './ReportJobs';
import { Reports } from './Reports';

// The apps behind <LiveScheduler>, run with node in a container in the reader's tab. One process is the hub:
// it holds the store and starts the others, which are the replicas. Each of those is a whole Vercube app.
const app = await createApp({
  cfg: { logLevel: 'error', health: true, server: { port: HUB_PORT + replica, host: '0.0.0.0' } },
  setup: async (app) => {
    if (replica === 0) {
      app.container.bind(Cluster);
      app.container.bind(HubController);
      return;
    }

    app.addPlugin(SchedulerPlugin, { store: { store: HubStore } });
    app.container.bind(Reports);
    app.container.bind(ReportJobs);
  },
});

await app.listen();

if (replica === 0) {
  for (let i = 1; i <= REPLICAS; i++) {
    app.container.get(Cluster).start(i);
  }
} else {
  app.container.get(SchedulerManager).subscribe(({ outcome }) => void tell('/outcomes', { outcome }).catch(() => {}));
  await tell('/ready', {});
}
