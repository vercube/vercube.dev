import { Body, Controller, Get, Post } from '@vercube/core';
import { Inject } from '@vercube/di';
import type { ChatMessage } from './events';
import { People } from './People';

/** What the page asks of the demo: send something as somebody, and follow what happens. */
@Controller('/')
export class DemoController {
  @Inject(People)
  private gPeople!: People;

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/send')
  public send(@Body() body: { name: string; event: ChatMessage }): { ok: boolean } {
    this.gPeople.send(body.name, body.event);

    return { ok: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/knock')
  public knock(): { ok: boolean } {
    this.gPeople.knock();

    return { ok: true };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.gPeople.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        this.gPeople.emit(this.gPeople.hello());
      },
      cancel: () => {
        this.gPeople.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
