import type { CacheEvent, UserName } from './events';

export const QUERY_MS = 1500;

export interface User {
  id: string;
  visits: number;
}

/** A database that takes its time, and tells the page whenever it is asked. */
export class Database {
  public emit: (event: CacheEvent) => void = () => {};

  private readonly fQueries: Map<string, number> = new Map();

  /**
   * @param {string} id - The user
   * @returns {number} How often the database was asked for that user
   */
  public queries(id: string): number {
    return this.fQueries.get(id) ?? 0;
  }

  /**
   * @param {string} id - The user
   * @returns {Promise<User>} The user, a second and a half later
   */
  public async findUser(id: string): Promise<User> {
    this.fQueries.set(id, this.queries(id) + 1);
    this.emit({ type: 'query', name: id as UserName });
    await new Promise((resolve) => setTimeout(resolve, QUERY_MS));
    this.emit({ type: 'result', name: id as UserName });

    return { id, visits: this.queries(id) };
  }

  /**
   * @param {string} _id - The user to change
   * @returns {Promise<void>} Once it is written
   */
  public async touchUser(_id: string): Promise<void> {}
}
