/** Port of the demo's mail server, inside the container. */
export const MAIL_PORT = 2525;

/** Sends mail over HTTP to the demo's mail server. When that is down, the connection is really refused. */
export class Mailer {
  /**
   * Sends one mail.
   *
   * @param {string} to - Address of the recipient
   * @returns {Promise<void>} Resolves once the server accepted the mail
   * @throws {Error} When the server cannot be reached
   */
  public async send(to: string): Promise<void> {
    try {
      await fetch(`http://127.0.0.1:${MAIL_PORT}/`, { method: 'POST', body: to, headers: { connection: 'close' } });
    } catch (error) {
      // fetch() only says "fetch failed", the reason is in its cause
      throw (error as Error).cause ?? error;
    }
  }
}
