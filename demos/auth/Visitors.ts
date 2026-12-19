import type { AuthEvent, DoorPath, VisitorName } from './events';

export const PORT = Number(process.env.PORT ?? 3000);

/** The clients: each sends real requests to this very app, with a token or without. */
export class Visitors {
  public emit: (event: AuthEvent) => void = () => {};

  /**
   * @param {VisitorName} name - Who asks
   * @param {DoorPath} path - For what
   * @returns {Promise<void>} Once it is answered
   */
  public async visit(name: VisitorName, path: DoorPath): Promise<void> {
    const headers: Record<string, string> = name === 'Guest' ? {} : { authorization: `Bearer ${name.toLowerCase()}` };
    const response = await fetch(`http://127.0.0.1:${PORT}${path}`, { headers });

    await response.text();
    this.emit({ type: 'answered', name, path, status: response.status });
  }
}
