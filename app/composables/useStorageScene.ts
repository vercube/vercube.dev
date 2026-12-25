import type { MountName, StorageEvent } from '~~/demos/storage/events';

export interface Read {
  id: number;
  mount: MountName;
  key: string;
  found: boolean;
}

export interface StorageState {
  app: 'off' | 'starting' | 'on';
  keys: Record<MountName, string[]>;
  /** The last reads, oldest first. */
  reads: Read[];
  /** Grows with every reset, so that the stage starts over with it. */
  round: number;
  /** The storage in focus: where the next note goes. */
  mount: MountName;
}

export type StorageHot = 'save' | 'read' | MountName | undefined;

const KEPT = 10;

const fresh = (round = 0): StorageState => ({
  app: 'on',
  keys: { cache: [], files: [] },
  reads: [],
  round,
  mount: 'cache',
});

/** Turns what the app does with its storages into the state of the stage. */
export function useStorageScene() {
  const state = ref(fresh());
  const caption = ref('');
  const hot = ref<StorageHot>();
  let id = 0;
  let cooling: ReturnType<typeof setTimeout> | undefined;

  function tell(text: string, part: StorageHot) {
    caption.value = text;
    hot.value = part;
    clearTimeout(cooling);
    cooling = setTimeout(() => (hot.value = undefined), 1800);
  }

  function dispatch(event: StorageEvent) {
    switch (event.type) {
      case 'app': {
        const before = state.value.app;
        state.value.app = event.state;
        if (event.state === 'off') tell('The app is gone, and its memory with it. The files are still on the disk.', 'cache');
        if (event.state !== 'on') break;
        state.value.keys = { cache: [...event.keys.cache], files: [...event.keys.files] };
        if (before === 'on') break;
        const { length } = event.keys.files;
        tell(`The app is back. The cache starts empty, files has ${length === 1 ? 'its note' : `all ${length} notes`}.`, 'files');
        if (length === 0) caption.value = 'The app is back, and both storages are empty.';
        break;
      }
      case 'saved': {
        const { mount, key } = event;
        state.value.mount = mount;
        state.value.keys[mount] = [...state.value.keys[mount], key];
        tell(mount === 'cache' ? 'Saved to cache, which is memory.' : 'Saved to files, with the same call.', 'save');
        break;
      }
      case 'removed': {
        state.value.keys[event.mount] = state.value.keys[event.mount].filter((key) => key !== event.key);
        break;
      }
      case 'read': {
        const { mount, key, found } = event;
        state.value.mount = mount;
        state.value.reads = [...state.value.reads.slice(-KEPT), { id: ++id, mount, key, found }];
        tell(found ? `${mount} still has ${key}.` : `${mount} has no ${key}. The read returns nothing.`, 'read');
      }
    }
  }

  function reset() {
    state.value = fresh(state.value.round + 1);
    caption.value = '';
    clearTimeout(cooling);
    hot.value = undefined;
  }
  onScopeDispose(() => clearTimeout(cooling));

  return { state, caption, hot, dispatch, reset };
}
