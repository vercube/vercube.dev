import type { MiddlewareEvent, MiddlewareName } from './events';

export const PORT = Number(process.env.PORT ?? 3000);
/** The header that tells the requests of the demo apart. */
export const ID = 'x-demo-id';

/** Where the events go. The stream of the page takes its place while somebody listens. */
export const trace = { emit: (_event: MiddlewareEvent): void => {} };

/** The request whose middlewares ran last: the handler that runs next is its handler. */
let current = 0;

type Hook = (request: Request, ...rest: unknown[]) => unknown;

/**
 * Lets the page know when a middleware of the listing runs, and whether it let the request on.
 *
 * @param {object} prototype - The prototype of the middleware
 * @param {MiddlewareName} name - What the page calls it
 * @returns {void}
 */
export function follow(prototype: object, name: MiddlewareName): void {
  for (const [method, on] of [
    ['onRequest', 'request'],
    ['onResponse', 'response'],
  ] as const) {
    const hook = (prototype as Record<string, Hook | undefined>)[method];
    if (!Object.hasOwn(prototype, method) || !hook) continue;

    (prototype as Record<string, Hook>)[method] = async function (this: unknown, request, ...rest) {
      const id = Number(request.headers.get(ID));
      current = id;
      try {
        const result = await hook.call(this, request, ...rest);
        trace.emit({ type: 'hook', id, name, on, stopped: result instanceof Response });
        return result;
      } catch (error) {
        trace.emit({ type: 'hook', id, name, on, stopped: true });
        throw error;
      }
    };
  }
}

/**
 * Lets the page know when a handler of the listing runs.
 *
 * @param {object} prototype - The prototype of the controller
 * @param {string[]} methods - Its handlers
 * @returns {void}
 */
export function followHandlers(prototype: object, methods: string[]): void {
  const target = prototype as Record<string, (...args: unknown[]) => unknown>;
  for (const method of methods) {
    const handler = target[method]!;
    target[method] = function (this: unknown, ...args) {
      trace.emit({ type: 'handled', id: current });
      return handler.apply(this, args);
    };
  }
}
