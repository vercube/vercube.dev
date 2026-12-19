export type Field = 'name' | 'email' | 'age' | 'role';

/** The body of a request, as the page chose it. */
export interface Draft {
  name: string;
  email: string;
  age: number;
}

/** What the page is told about every request to `POST /users`, as it happens. */
export type ValidationEvent =
  /** First line of every stream. */
  | { type: 'hello' }
  /** A request was sent with this body. */
  | { type: 'sent'; id: number; body: Draft }
  /** The schema let the body through, and the handler got what the schema returned. */
  | { type: 'handled'; id: number; role: string }
  /** The answer. Of a body the schema refused, every field it found wrong, with what it said. */
  | { type: 'answered'; id: number; status: number; issues: { field: Field; message: string }[] };
