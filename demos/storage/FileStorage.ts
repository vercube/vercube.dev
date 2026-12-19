import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Storage } from '@vercube/storage';

/** A driver of our own: every item is a file in a folder. */
export class FileStorage extends Storage<{ folder: string }> {
  private fFolder: string = '';

  /**
   * @param {{ folder: string }} options - Where the files go
   * @returns {Promise<void>} Once the folder is there
   */
  public async initialize(options: { folder: string }): Promise<void> {
    this.fFolder = options.folder;
    await mkdir(this.fFolder, { recursive: true });
  }

  /**
   * @param {string} key - The item
   * @returns {Promise<T>} Its value, undefined when there is none
   */
  public async getItem<T = unknown>(key: string): Promise<T> {
    const text = await readFile(this.file(key), 'utf8').catch(() => undefined);

    return (text === undefined ? undefined : JSON.parse(text)) as T;
  }

  /**
   * @param {string[]} keys - The items
   * @returns {Promise<T[]>} Their values
   */
  public async getItems<T = unknown>(keys: string[]): Promise<T[]> {
    return Promise.all(keys.map((key) => this.getItem<T>(key)));
  }

  /**
   * @param {string} key - The item
   * @param {T} value - Its new value
   * @returns {Promise<void>} Once it is on the disk
   */
  public async setItem<T = unknown>(key: string, value: T): Promise<void> {
    await writeFile(this.file(key), JSON.stringify(value));
  }

  /**
   * @param {string} key - The item
   * @returns {Promise<void>} Once its file is gone
   */
  public async deleteItem(key: string): Promise<void> {
    await rm(this.file(key), { force: true });
  }

  /**
   * @param {string} key - The item
   * @returns {Promise<boolean>} Whether there is one
   */
  public async hasItem(key: string): Promise<boolean> {
    return (await this.getKeys()).includes(key);
  }

  /** @returns {Promise<string[]>} Every key */
  public async getKeys(): Promise<string[]> {
    return (await readdir(this.fFolder)).map((name) => decodeURIComponent(name));
  }

  /** @returns {Promise<void>} Once the folder is empty */
  public async clear(): Promise<void> {
    await Promise.all((await this.getKeys()).map((key) => this.deleteItem(key)));
  }

  /** @returns {Promise<number>} How many items there are */
  public async size(): Promise<number> {
    return (await this.getKeys()).length;
  }

  /**
   * @param {string} key - The item
   * @returns {string} The path of its file
   */
  private file(key: string): string {
    return join(this.fFolder, encodeURIComponent(key));
  }
}
