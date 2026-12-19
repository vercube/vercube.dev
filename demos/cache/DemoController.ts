import { Body, Controller, Get, Post } from '@vercube/core';
import { Inject } from '@vercube/di';
import type { UserName } from './events';
import { Database, QUERY_MS } from './Database';
import { UsersService } from './UsersService';

/** As in UsersService.ts, in milliseconds. */
const MAX_AGE_MS = 6000;

/** What the page asks of the demo: calls of the cached method, and to follow what comes of them. */
@Controller('/')
export class DemoController {
  @Inject(UsersService)
  private gUsers!: UsersService;

  @Inject(Database)
  private gDatabase!: Database;

  /** @returns {{ ok: boolean }} Nothing of interest */
  @Post('/get')
  public get(@Body() body: { name: UserName; count: number }): { ok: boolean } {
    this.gDatabase.emit({ type: 'call', name: body.name, count: body.count });
    for (let i = 0; i < body.count; i++) void this.one(body.name);

    return { ok: true };
  }

  /** @returns {Promise<{ ok: boolean }>} Once the entry is dropped */
  @Post('/update')
  public async update(@Body() body: { name: UserName }): Promise<{ ok: boolean }> {
    await this.gUsers.updateUser(body.name);
    this.gDatabase.emit({ type: 'dropped', name: body.name });

    return { ok: true };
  }

  /** @returns {Response} Every event from now on, one JSON object per line */
  @Get('/events')
  public events(): Response {
    const encoder = new TextEncoder();

    const body = new ReadableStream<Uint8Array>({
      start: (controller) => {
        this.gDatabase.emit = (event) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        this.gDatabase.emit({ type: 'hello', maxAge: MAX_AGE_MS, takes: QUERY_MS });
      },
      cancel: () => {
        this.gDatabase.emit = () => {};
      },
    });

    return new Response(body, { headers: { 'content-type': 'application/x-ndjson' } });
  }

  /**
   * One call of the cached method. Whether the database was asked on its behalf tells where its answer came from.
   *
   * @param {UserName} name - The user to get
   * @returns {Promise<void>} Once the call returned
   */
  private async one(name: UserName): Promise<void> {
    const before = this.gDatabase.queries(name);

    await this.gUsers.getUser(name);
    this.gDatabase.emit({
      type: 'answered',
      name,
      source: this.gDatabase.queries(name) === before ? 'cache' : 'database',
    });
  }
}
