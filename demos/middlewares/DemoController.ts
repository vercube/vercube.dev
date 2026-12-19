import { Body, Controller, Get, Post } from '@vercube/core';
import type { OrderMethod } from './events';
import { ID, PORT, trace } from './Trace';

/** What the page asks of the demo: requests to the routes of the listing, and to follow what comes of them. */
@Controller('/')
export class DemoController {
  private fSent = 0;

  /** @returns {Promise<{ status: number }>} What the route answered */
  @Post('/send')
  public async send(@Body() body: { method: OrderMethod; key: boolean }): Promise<{ status: number }> {
    const id = ++this.fSent;
    trace.emit({ type: 'sent', id, method: body.method, key: body.key });

    const response = await fetch(`http://127.0.0.1:${PORT}/orders`, {
      method: body.method,
      headers: { [ID]: String(id), ...(body.key ? { 'x-api-key': 'demo' } : {}) },
    });
    await response.arrayBuffer();
    const took = response.headers.get('x-took');
    trace.emit({ type: 'answered', id, status: response.status, ...(took ? { took } : {}) });

    return { status: response.status };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        trace.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        trace.emit({ type: 'hello' });
      },
      cancel: () => {
        trace.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
