import { Body, Controller, Get, Post } from '@vercube/core';
import { Inject } from '@vercube/di';
import type { DoorPath, VisitorName } from './events';
import { Visitors } from './Visitors';

/** What the page asks of the demo: a request as somebody, and to follow what happens. */
@Controller('/')
export class DemoController {
  @Inject(Visitors)
  private gVisitors!: Visitors;

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/visit')
  public visit(@Body() body: { name: VisitorName; path: DoorPath }): { ok: boolean } {
    void this.gVisitors.visit(body.name, body.path);

    return { ok: true };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.gVisitors.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        this.gVisitors.emit({ type: 'hello' });
      },
      cancel: () => {
        this.gVisitors.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
