import { Inject } from '@vercube/di';
import { Every } from '@vercube/scheduler';
import type { SchedulerTypes } from '@vercube/scheduler';
import { Reports } from './Reports';

export class ReportJobs {
  @Inject(Reports)
  private gReports!: Reports;

  @Every('4s', {
    name: 'reports.refresh',
    overlap: 'skip',
    lockTtl: '6s',
    jitter: '400ms',
  })
  public async refresh(ctx: SchedulerTypes.JobContext): Promise<void> {
    await this.gReports.refresh(ctx.occurrenceId);
  }
}
