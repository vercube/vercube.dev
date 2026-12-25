/** What the services ask for. The class behind it is picked where it is bound. */
export abstract class Database {
  public abstract readonly name: string;
}

export class PostgresDatabase extends Database {
  public readonly name: string = 'Postgres';
}

export class MemoryDatabase extends Database {
  public readonly name: string = 'Memory';
}
