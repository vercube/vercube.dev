import { Body, Controller, Get, Post } from '@vercube/core';
import type { Draft, Field } from './events';
import { PORT, trace } from './Trace';

/** What the page asks of the demo: requests to the route of the listing, and to follow what comes of them. */
@Controller('/')
export class DemoController {
  private fSent = 0;

  /** @returns {Promise<{ status: number }>} What the route answered */
  @Post('/send')
  public async send(@Body() body: Draft): Promise<{ status: number }> {
    const id = ++this.fSent;
    trace.current = id;
    trace.emit({ type: 'sent', id, body });

    const response = await fetch(`http://127.0.0.1:${PORT}/users`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = (await response.json()) as { errors?: { message: string; path?: (string | { key: string })[] }[] };
    const issues = (answer.errors ?? []).map(({ message, path = [] }) => {
      const [first] = path;

      return { field: (typeof first === 'object' ? first.key : first) as Field, message };
    });
    trace.emit({ type: 'answered', id, status: response.status, issues });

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
