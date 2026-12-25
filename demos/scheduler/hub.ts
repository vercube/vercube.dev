/** Where the replicas find what they share: the store, the reports, and the page that watches. */
export const HUB_PORT = Number(process.env.PORT ?? 3000);

/** Environment variable naming a replica. The process without it is the hub. */
export const REPLICA_ENV = 'REPLICA';

export const replica = Number(process.env[REPLICA_ENV] ?? 0);

/**
 * Sends something to the hub.
 *
 * @param {string} path - Path on the hub
 * @param {unknown} data - Body, sent as JSON
 * @returns {Promise<T>} The answer
 */
export async function tell<T>(path: string, data: object): Promise<T> {
  const response = await fetch(`http://127.0.0.1:${HUB_PORT}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ replica, ...data }),
  });

  if (!response.ok) {
    throw new Error(`The hub answered ${response.status}`);
  }

  return (await response.json()) as T;
}
