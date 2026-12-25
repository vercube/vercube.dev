import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { MAIL_PORT } from './Mailer';

/** How long the server takes to accept a mail, so that a worker can be seen working. */
const ACCEPT_MS = 900;

/** The mail server of the demo. Switching it off closes its port, nothing is simulated in the consumer. */
export class MailServer {
  private fServer: Server | undefined;

  /**
   * Opens or closes the port.
   *
   * @param {boolean} up - Whether mail is accepted
   * @returns {Promise<void>} Resolves once the port is open, or no longer accepts connections
   */
  public async toggle(up: boolean): Promise<void> {
    if (up === !!this.fServer) {
      return;
    }

    if (!up) {
      // mails being accepted are cut off too, as they would be by a crash
      this.fServer!.closeAllConnections();
      this.fServer!.close();
      this.fServer = undefined;
      return;
    }

    const server = createServer((request, response) => {
      request.resume();
      setTimeout(() => response.end(), ACCEPT_MS);
    });

    this.fServer = server;
    await new Promise<void>((resolve) => server.listen(MAIL_PORT, '127.0.0.1', resolve));
  }
}
