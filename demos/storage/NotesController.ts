import { Body, Controller, Get, Post } from '@vercube/core';
import { Inject } from '@vercube/di';
import { StorageManager } from '@vercube/storage';
import type { MountName } from './events';
import { Notes } from './Notes';

/** The app's own routes. The hub calls them, the page does not. */
@Controller('/notes')
export class NotesController {
  @Inject(Notes)
  private gNotes!: Notes;

  @Inject(StorageManager)
  private gStorages!: StorageManager;

  /** @returns {Promise<{ ok: boolean }>} Once it is saved */
  @Post('/save')
  public async save(@Body() body: { mount: MountName; key: string }): Promise<{ ok: boolean }> {
    await this.gNotes.save(body.mount, body.key, 'Hello');

    return { ok: true };
  }

  /** @returns {Promise<{ found: boolean }>} Whether there is such a note */
  @Post('/read')
  public async read(@Body() body: { mount: MountName; key: string }): Promise<{ found: boolean }> {
    return { found: !!(await this.gNotes.read(body.mount, body.key)) };
  }

  /** @returns {Promise<{ ok: boolean }>} Once it is gone */
  @Post('/remove')
  public async remove(@Body() body: { mount: MountName; key: string }): Promise<{ ok: boolean }> {
    await this.gNotes.remove(body.mount, body.key);

    return { ok: true };
  }

  /** @returns {Promise<Record<MountName, string[]>>} What is in both storages */
  @Get('/keys')
  public async keys(): Promise<Record<MountName, string[]>> {
    return {
      cache: await this.gStorages.getKeys({ storage: 'cache' }),
      files: await this.gStorages.getKeys({ storage: 'files' }),
    };
  }
}
