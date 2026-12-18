import { Body, Controller, Get, Post, Put } from '@vercube/core';
import { Inject } from '@vercube/di';
import { QueueManager } from '@vercube/queue';
import type { QueueEvent } from './events';
import type { QueueTypes } from '@vercube/queue';
import { MailServer } from './MailServer';
import { TracedMemoryStrategy } from './TracedMemoryStrategy';

/** What the page asks of the demo: queue mail, switch the mail server, follow what happens. */
@Controller('/')
export class DemoController {
  @Inject(QueueManager)
  private gQueue!: QueueManager;

  @Inject(MailServer)
  private gServer!: MailServer;

  /** @returns {Promise<QueueTypes.JobRef[]>} References to the published jobs */
  @Post('/mails')
  public mails(@Body() body: { to: string; count: number }): Promise<QueueTypes.JobRef[]> {
    return this.gQueue.addMany({
      queue: 'emails',
      job: 'welcome',
      payloads: Array.from({ length: Math.min(body.count, 20) }, () => ({ to: body.to })),
    });
  }

  /** @returns {Promise<{ up: boolean }>} The state the mail server is in now */
  @Put('/server')
  public async server(@Body() body: { up: boolean }): Promise<{ up: boolean }> {
    await this.gServer.toggle(body.up);
    TracedMemoryStrategy.emit({ type: 'server', up: body.up });

    return { up: body.up };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();
    let unsubscribe = (): void => {};

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        const emit = (event: QueueEvent): void => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));

        TracedMemoryStrategy.emit = emit;
        unsubscribe = this.gQueue.subscribe((event) =>
          emit({
            type: 'settled',
            key: TracedMemoryStrategy.keys.get(event.id)!,
            attempt: event.attempt,
            status: event.status,
            error: event.error?.message,
            invalid: event.error?.operation === 'validate',
          }),
        );
        // the first line tells the page that it is listening
        emit({ type: 'server', up: true });
      },
      cancel: () => {
        unsubscribe();
        TracedMemoryStrategy.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
