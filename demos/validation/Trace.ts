import type { ValidationEvent } from './events';

export const PORT = Number(process.env.PORT ?? 3000);

/** Where the events go, and the request that was sent last: the handler that runs next is its handler. */
export const trace = { emit: (_event: ValidationEvent): void => {}, current: 0 };

/**
 * Lets the page know when the handler of the listing runs, and with what.
 *
 * @param {object} prototype - The prototype of the controller
 * @returns {void}
 */
export function followHandler(prototype: object): void {
  const target = prototype as { create: (user: { role: string }) => unknown };
  const { create } = target;
  target.create = function (this: unknown, user) {
    trace.emit({ type: 'handled', id: trace.current, role: user.role });
    return create.call(this, user);
  };
}
