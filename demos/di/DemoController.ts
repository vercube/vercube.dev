import { Body, Controller, Get, Post } from '@vercube/core';
import { Inject } from '@vercube/di';
import type { Lifetime } from './events';
import { Builder, type DriverName } from './Builder';

/** What the page asks of the demo. */
@Controller('/')
export class DemoController {
  @Inject(Builder)
  private gBuilder!: Builder;

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/build')
  public build(@Body() body: { lifetime: Lifetime; driver: DriverName }): { ok: boolean } {
    this.gBuilder.build(body.lifetime, body.driver);

    return { ok: true };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.gBuilder.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        this.gBuilder.emit({ type: 'hello' });
      },
      cancel: () => {
        this.gBuilder.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
