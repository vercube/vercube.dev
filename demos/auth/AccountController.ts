import { Auth, AuthProvider, type AuthTypes, User } from '@vercube/auth';
import { Controller, Get } from '@vercube/core';
import { Inject } from '@vercube/di';
import { type Person, Tokens } from './Tokens';

export class TokenProvider extends AuthProvider<Person> {
  @Inject(Tokens)
  private gTokens!: Tokens;

  public validate(request: Request, params?: AuthTypes.MiddlewareOptions): AuthTypes.ValidationResult<Person> {
    const user = this.getCurrentUser(request);
    if (!user) return { error: 'No valid token' };

    const missing = params?.roles?.some((role) => !user.roles.includes(role));
    return missing ? { error: 'Role missing' } : { user };
  }

  public getCurrentUser(request: Request): Person | null {
    return this.gTokens.owner(request);
  }
}

@Controller('/')
export class AccountController {
  @Get('/news')
  public news(): string[] {
    return ['Open to everyone'];
  }

  @Get('/profile')
  @Auth()
  public profile(@User() user: Person): Person {
    return user;
  }

  @Get('/admin')
  @Auth({ roles: ['admin'] })
  public admin(@User() user: Person): Person {
    return user;
  }
}
