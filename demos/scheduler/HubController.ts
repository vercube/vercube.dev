import { Body, Controller, Get, Post, Put } from '@vercube/core';
import { Inject } from '@vercube/di';
import { Cluster } from './Cluster';

/** What the replicas and the page ask of the hub. */
@Controller('/')
export class HubController {
  @Inject(Cluster)
  private gCluster!: Cluster;

  /** @returns {Promise<{ result: unknown }>} What the store answered */
  @Post('/store')
  public async store(@Body() body: { replica: number; operation: string; args: unknown[] }): Promise<{ result: unknown }> {
    return { result: await this.gCluster.ask(body.replica, body.operation, body.args) };
  }

  /** @returns {Promise<{ done: boolean }>} Answers once the report is made */
  @Post('/reports')
  public async reports(@Body() body: { replica: number }): Promise<{ done: boolean }> {
    await this.gCluster.report(body.replica);

    return { done: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/ready')
  public ready(@Body() body: { replica: number }): { ok: boolean } {
    this.gCluster.ready(body.replica);

    return { ok: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/outcomes')
  public outcomes(@Body() body: { replica: number; outcome: string }): { ok: boolean } {
    this.gCluster.emit({ type: 'outcome', replica: body.replica, outcome: body.outcome });

    return { ok: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Put('/replicas')
  public replicas(@Body() body: { replica: number; up: boolean }): { ok: boolean } {
    if (body.up) {
      this.gCluster.start(body.replica);
    } else {
      this.gCluster.kill(body.replica);
    }

    return { ok: true };
  }

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/slow')
  public slow(): { ok: boolean } {
    this.gCluster.slow();

    return { ok: true };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.gCluster.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        this.gCluster.emit(this.gCluster.hello());
      },
      cancel: () => {
        this.gCluster.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }
}
