import { create } from 'zustand';
import { Destination, type Relocation } from '@openmailbox/mail-core';

import { mailCore } from '@/core/mailCore';
import { queryClient, queryKeys } from '@/core/queryClient';
import { useDepartedHitsStore } from '@/stores/departedHitsStore';

export const UNDO_VISIBLE_MS = 5000;

export interface UndoRestoration {
  emailIds: string[];
  mailboxIds: string[];
}

export interface UndoEntry {
  label: string;
  moves: { relocation: Relocation; sourceMailboxId: string }[];
  restorations?: UndoRestoration[];
}

interface UndoState {
  entry: UndoEntry | null;
  show: (entry: UndoEntry) => void;
  undo: () => Promise<void>;
  dismiss: () => void;
}

let timer: ReturnType<typeof setTimeout> | undefined;

export const useUndoStore = create<UndoState>()((set, get) => ({
  entry: null,
  show: (entry) => {
    clearTimeout(timer);
    set({ entry });
    timer = setTimeout(() => {
      if (get().entry === entry) set({ entry: null });
    }, UNDO_VISIBLE_MS);
  },
  undo: async () => {
    const { entry } = get();
    if (!entry) return;
    clearTimeout(timer);
    set({ entry: null });
    const restorations = entry.restorations ?? [];
    useDepartedHitsStore.getState().restore([
      ...entry.moves.flatMap(({ relocation }) => relocation.emailIds),
      ...restorations.flatMap((restoration) => restoration.emailIds),
    ]);
    await Promise.all([
      ...entry.moves.map(({ relocation, sourceMailboxId }) =>
        mailCore().moveEmails(
          relocation.emailIds,
          relocation.targetMailboxId!,
          new Destination.Mailbox({ mailboxId: sourceMailboxId }),
          0,
        ),
      ),
      ...restorations.map((restoration) => mailCore().restoreMailboxes(restoration.emailIds, restoration.mailboxIds)),
    ]);
    if (restorations.length > 0) {
      queryClient.invalidateQueries({ queryKey: ['threads'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.mailboxes });
      queryClient.invalidateQueries({ queryKey: ['thread'] });
      queryClient.invalidateQueries({ queryKey: ['search'] });
    }
  },
  dismiss: () => {
    clearTimeout(timer);
    set({ entry: null });
  },
}));
