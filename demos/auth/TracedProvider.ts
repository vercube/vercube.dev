import { Inject } from '@vercube/di';
import type { VisitorName } from './events';
import type { Person } from './Tokens';
import type { AuthTypes } from '@vercube/auth';
import { TokenProvider } from './AccountController';
import { Visitors } from './Visitors';

/** The provider of the listing, and the page gets to know what it decides. */
export class TracedProvider extends TokenProvider {
  @Inject(Visitors)
  private gVisitors!: Visitors;

  /**
   * @param {Request} request - The request to check
   * @param {AuthTypes.MiddlewareOptions} [params] - The roles the route asks for
   * @returns {AuthTypes.ValidationResult<Person>} What the provider decided
   */
  public override validate(request: Request, params?: AuthTypes.MiddlewareOptions): AuthTypes.ValidationResult<Person> {
    const result = super.validate(request, params);
    const name = (this.getCurrentUser(request)?.name ?? 'Guest') as VisitorName;
    const refused = typeof result === 'object' && result !== null && 'error' in result;

    this.gVisitors.emit({ type: 'checked', name, ...(refused ? { error: result.error } : {}) });

    return result;
  }
}
