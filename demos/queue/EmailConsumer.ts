import { Inject } from '@vercube/di';
import { Consumer, Job } from '@vercube/queue';
import { z } from 'zod';
import { Mailer } from './Mailer';

const Mail = z.object({ to: z.email() });

@Consumer({ queue: 'emails', concurrency: 2 })
export class EmailConsumer {
  @Inject(Mailer)
  private gMailer!: Mailer;

  @Job('welcome', {
    schema: Mail,
    attempts: 5,
    backoff: { type: 'exponential', delay: 1000 },
  })
  public async welcome(mail: z.infer<typeof Mail>): Promise<void> {
    await this.gMailer.send(mail.to);
  }
}
