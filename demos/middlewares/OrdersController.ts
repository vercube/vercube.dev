import { BaseMiddleware, Controller, Get, Middleware, Post, UnauthorizedError } from '@vercube/core';

const started = new WeakMap<Request, number>();
const orders = ['espresso'];
export const log: string[] = [];

export class Timer extends BaseMiddleware {
  public onRequest(request: Request): void {
    started.set(request, performance.now());
  }

  public onResponse(request: Request, response: Response): void {
    response.headers.set('x-took', `${(performance.now() - started.get(request)!).toFixed(2)} ms`);
  }
}

export class ApiKey extends BaseMiddleware {
  public onRequest(request: Request): void {
    if (!request.headers.has('x-api-key')) throw new UnauthorizedError('No API key');
  }
}

export class Audit extends BaseMiddleware {
  public onRequest(request: Request): void {
    log.push(`${request.method} ${new URL(request.url).pathname}`);
  }
}

@Controller('/orders')
@Middleware(Timer)
@Middleware(ApiKey)
export class OrdersController {
  @Get('/')
  public list(): string[] {
    return orders;
  }

  // Lower runs earlier: every attempt is logged, with a key or without.
  @Post('/')
  @Middleware(Audit, { priority: 1 })
  public create(): { count: number } {
    return { count: orders.push('flat white') };
  }
}
