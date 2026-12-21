import type { InfiniteData } from '@tanstack/react-query';
import { ThreadScope, type ThreadPage, type ThreadSummary } from '@openmailbox/mail-core';

import type { ThreadReference } from '@/core/actions';
import { EMPTY_THREAD_FILTER } from '@/core/hooks';
import { mailCore } from '@/core/mailCore';
import { queryClient, queryKeys } from '@/core/queryClient';
import { hideFromLists, showAgain } from '@/features/threads/moves';
import { UNDO_VISIBLE_MS, useUndoStore, type UndoRestoration } from '@/stores/undoStore';
import { haptic } from '@/utils/haptics';

const ALL_PAGE_SIZE = 100;
const REMOVAL_BATCH_SIZE = 20;

export interface RemovalTarget {
  reference: ThreadReference;
  mailboxIds: string[];
}

function relocateRemoval(reference: ThreadReference, mailboxIds: string[], holdMs: number) {
  if (reference.emailIds) return mailCore().removeFromMailboxes(reference.emailIds, mailboxIds, holdMs);
  return mailCore().removeThreadFromMailboxes(reference.mailboxId, reference.threadId, mailboxIds, holdMs);
}

export async function removeWithUndo(targets: RemovalTarget[], label: string): Promise<void> {
  if (targets.length === 0) return;
  haptic();
  const references = targets.map((target) => target.reference);
  hideFromLists(references);
  const results = await Promise.allSettled(
    targets.map((target) => relocateRemoval(target.reference, target.mailboxIds, UNDO_VISIBLE_MS)),
  );
  const groups = new Map<string, UndoRestoration>();
  results.forEach((result, index) => {
    if (result.status !== 'fulfilled' || result.value.emailIds.length === 0) return;
    const mailboxIds = targets[index].mailboxIds;
    const key = mailboxIds.join(',');
    const group = groups.get(key) ?? { emailIds: [], mailboxIds };
    group.emailIds = [...new Set([...group.emailIds, ...result.value.emailIds])];
    groups.set(key, group);
  });
  const restorations = [...groups.values()];
  if (restorations.length > 0) {
    useUndoStore.getState().show({ label, moves: [], restorations });
  } else {
    showAgain(references);
  }
  const rejectedIndex = results.findIndex((result) => result.status === 'rejected');
  if (rejectedIndex >= 0) {
    const rejected = results[rejectedIndex] as PromiseRejectedResult;
    showAgain(references.filter((_reference, index) => results[index].status === 'rejected'));
    throw rejected.reason;
  }
}

async function allThreadsInMailbox(mailboxId: string): Promise<ThreadSummary[]> {
  const threads: ThreadSummary[] = [];
  let cursor: string | undefined;
  do {
    const page = await mailCore().listThreads(
      new ThreadScope.Mailbox({ mailboxId }),
      EMPTY_THREAD_FILTER,
      undefined,
      cursor,
      ALL_PAGE_SIZE,
    );
    threads.push(...page.threads);
    cursor = page.nextCursor;
  } while (cursor);
  return threads;
}

function clearMailboxThreads(mailboxId: string): void {
  queryClient.setQueriesData<InfiniteData<ThreadPage>>({ queryKey: ['threads', mailboxId] }, (data) =>
    data
      ? {
          ...data,
          pages: data.pages.map((page) => ({ ...page, threads: [] })),
        }
      : data,
  );
}

export async function removeEverythingInLabel(mailboxId: string, mailboxIds: string[], label: string): Promise<void> {
  haptic();
  clearMailboxThreads(mailboxId);
  try {
    const threads = await allThreadsInMailbox(mailboxId);
    for (let index = 0; index < threads.length; index += REMOVAL_BATCH_SIZE) {
      const batch = threads.slice(index, index + REMOVAL_BATCH_SIZE);
      await Promise.all(
        batch.map((thread) => mailCore().removeThreadFromMailboxes(mailboxId, thread.threadId, mailboxIds, 0)),
      );
    }
    useUndoStore.getState().show({ label, moves: [] });
  } finally {
    queryClient.invalidateQueries({ queryKey: ['threads'] });
    queryClient.invalidateQueries({ queryKey: queryKeys.mailboxes });
    queryClient.invalidateQueries({ queryKey: ['search'] });
  }
}
