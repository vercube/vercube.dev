import { type Container, Inject } from '@vercube/di';
import type { Lifetime } from './events';
import { Database, type MemoryDatabase, type PostgresDatabase } from './Database';

export class Users {
  @Inject(Database)
  public gDatabase!: Database;
}

export class Orders {
  @Inject(Database)
  public gDatabase!: Database;
}

export class Reports {
  @Inject(Database)
  public gDatabase!: Database;
}

type Driver = typeof PostgresDatabase | typeof MemoryDatabase;

export function bindServices(container: Container, lifetime: Lifetime, driver: Driver): void {
  container.bind(Users);
  container.bind(Orders);
  container.bind(Reports);

  if (lifetime === 'singleton') container.bind(Database, driver);
  else container.bindTransient(Database, driver);
}
