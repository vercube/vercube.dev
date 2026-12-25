import { tell } from './hub';

/** The work of the job: a report the hub takes a while to make. */
export class Reports {
  /**
   * @param {string} occurrence - Id of the occurrence, the same on every replica
   * @returns {Promise<void>} Resolves once the report is made
   */
  public async refresh(occurrence: string): Promise<void> {
    await tell('/reports', { occurrence });
  }
}
