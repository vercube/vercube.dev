import { Cache, type CacheTypes } from '@vercube/cache';
import { Inject } from '@vercube/di';
import { Database, type User } from './Database';

export class UsersService {
  @Inject(Database)
  private gDatabase!: Database;

  @Cache({ maxAge: 6 })
  public async getUser(id: string): Promise<User> {
    return this.gDatabase.findUser(id);
  }

  public async updateUser(id: string): Promise<void> {
    await this.gDatabase.touchUser(id);
    await (this.getUser as CacheTypes.CachedMethod<[string], User>).invalidate(id);
  }
}
