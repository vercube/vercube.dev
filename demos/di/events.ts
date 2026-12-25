export type Lifetime = 'singleton' | 'transient';
export type ServiceName = 'Users' | 'Orders' | 'Reports';

/** Something that came out of the container while it resolved the services, in order. */
export type Step =
  /** A service was resolved. */
  | { service: ServiceName }
  /** It has a database no service before it had. */
  | { database: number }
  /** The service has this database. */
  | { into: ServiceName; database: number };

/** What the page is told about every container that is built. */
export type ContainerEvent = { type: 'hello' } | { type: 'built'; lifetime: Lifetime; driver: string; steps: Step[] };
