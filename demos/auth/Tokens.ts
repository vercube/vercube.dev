export interface Person {
  name: string;
  roles: string[];
}

/** Who a token belongs to. An application would verify a JWT or look up a session here. */
export class Tokens {
  private readonly fPeople = new Map<string, Person>([
    ['Bearer ada', { name: 'Ada', roles: ['user'] }],
    ['Bearer grace', { name: 'Grace', roles: ['user', 'admin'] }],
  ]);

  /**
   * @param {Request} request - Carries the token in its authorization header
   * @returns {Person | null} Whose token it is
   */
  public owner(request: Request): Person | null {
    return this.fPeople.get(request.headers.get('authorization') ?? '') ?? null;
  }
}
