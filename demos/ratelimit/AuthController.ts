import { Controller, Post } from '@vercube/core';
import { RateLimit } from '@vercube/ratelimit';

@Controller('/auth')
export class AuthController {
  @Post('/login')
  @RateLimit({ limit: 5, window: '10s' })
  public login(): void {}

  @Post('/reset')
  @RateLimit({ limit: 5, window: '10s', algorithm: 'sliding' })
  public reset(): void {}
}
