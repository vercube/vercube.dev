import { Inject } from '@vercube/di';
import { StorageManager } from '@vercube/storage';
import { MemoryStorage } from '@vercube/storage/drivers/MemoryStorage';
import type { MountName } from './events';
import { FileStorage } from './FileStorage';

export function mountStorages(storages: StorageManager, folder: string): void {
  storages.mount({ name: 'cache', storage: MemoryStorage });
  storages.mount({ name: 'files', storage: FileStorage, initOptions: { folder } });
}

export class Notes {
  @Inject(StorageManager)
  private gStorages!: StorageManager;

  public async save(storage: MountName, key: string, text: string): Promise<void> {
    await this.gStorages.setItem({ storage, key, value: { text } });
  }

  public async read(storage: MountName, key: string): Promise<{ text: string } | null> {
    return this.gStorages.getItem<{ text: string }>({ storage, key });
  }

  public async remove(storage: MountName, key: string): Promise<void> {
    await this.gStorages.deleteItem({ storage, key });
  }
}
