import { Container } from '@vercube/di';
import type { ContainerEvent, Lifetime, ServiceName, Step } from './events';
import { type Database, MemoryDatabase, PostgresDatabase } from './Database';
import { bindServices, Orders, Reports, Users } from './Services';

const DRIVERS = { PostgresDatabase, MemoryDatabase };
const SERVICES: Record<ServiceName, typeof Users> = { Users, Orders, Reports };

export type DriverName = keyof typeof DRIVERS;

/** Builds containers for the page, apart from the one the demo itself runs on. */
export class Builder {
  public emit: (event: ContainerEvent) => void = () => {};

  /**
   * Builds a container, resolves the three services, and tells what that took.
   *
   * @param {Lifetime} lifetime - How the database is bound
   * @param {DriverName} driver - The class behind it
   * @returns {void}
   */
  public build(lifetime: Lifetime, driver: DriverName): void {
    const container = new Container();

    bindServices(container, lifetime, DRIVERS[driver]);

    // Numbered as they are first seen in a service. The container creates a transient twice and drops the first
    // one before anybody gets it, so counting what is created would show databases that no service has.
    const numbers = new Map<Database, number>();
    const steps: Step[] = [];

    for (const name of Object.keys(SERVICES) as ServiceName[]) {
      const { gDatabase } = container.get(SERVICES[name]);

      steps.push({ service: name });
      if (!numbers.has(gDatabase)) {
        numbers.set(gDatabase, numbers.size + 1);
        steps.push({ database: numbers.get(gDatabase)! });
      }
      steps.push({ into: name, database: numbers.get(gDatabase)! });
    }

    this.emit({ type: 'built', lifetime, driver, steps });
  }
}
