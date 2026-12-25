import { Body, Controller, Get, Post } from '@vercube/core';
import { Inject } from '@vercube/di';
import type { MountName } from './events';
import { Hub } from './Hub';

/** What the page asks of the demo. */
@Controller('/')
export class DemoController {
  @Inject(Hub)
  private gHub!: Hub;

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/save')
  public save(@Body() body: { mount: MountName }): { ok: boolean } {
    void this.gHub.save(body.mount).catch(() => {});

    return { ok: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/read')
  public read(@Body() body: { mount: MountName }): { ok: boolean } {
    void this.gHub.read(body.mount).catch(() => {});

    return { ok: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/restart')
  public restart(): { ok: boolean } {
    void this.gHub.restart().catch(() => {});

    return { ok: true };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.gHub.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        this.gHub.emit(this.gHub.hello());
      },
      cancel: () => {
        this.gHub.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
