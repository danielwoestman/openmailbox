import { act } from '@testing-library/react-native';
import { MailboxRole } from '@openmailbox/mail-core';

import { EMPTY_THREAD_FILTER } from '@/core/hooks';
import { queryClient, queryKeys } from '@/core/queryClient';
import {
  labelActionMessage,
  labelsToRemove,
  removeLabelButtonText,
  type LabelActionKind,
} from '@/features/labels/labels';
import { removeEverythingInLabel, removeWithUndo } from '@/features/labels/removal';
import { UNDO_VISIBLE_MS, useUndoStore } from '@/stores/undoStore';
import i18n from '@/utils/i18n';

import { core, makeMailbox, makeThread } from '../../helpers/fixtures';

const INBOX = makeMailbox({ id: 'inbox' });
const ARCHIVE = makeMailbox({ id: 'archive', name: 'Archive', role: MailboxRole.Archive });
const CLIENTS = makeMailbox({ id: 'clients', name: 'Clients', role: undefined });
const RECEIPTS = makeMailbox({ id: 'receipts', name: 'Receipts', role: undefined });
const SENT = makeMailbox({ id: 'sent', name: 'Sent', role: MailboxRole.Sent });
const TRASH = makeMailbox({ id: 'trash', name: 'Trash', role: MailboxRole.Trash });
const ACCOUNT_MAILBOXES = [INBOX, ARCHIVE, CLIENTS, RECEIPTS, SENT, TRASH];

const THREAD = makeThread({
  key: 'clients:thread-1',
  threadId: 'thread-1',
  mailboxId: 'clients',
  latest: makeThread({ threadId: 'thread-1' }).latest,
});
const KEPT = makeThread({
  key: 'clients:thread-2',
  threadId: 'thread-2',
  mailboxId: 'clients',
  latest: makeThread({ threadId: 'thread-2', latest: makeThread({ threadId: 'thread-2' }).latest }).latest,
});

const t = i18n.t.bind(i18n);

describe('label actions', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('maps the three actions to the folders to remove', () => {
    expect(labelsToRemove('removeLabel', CLIENTS, ACCOUNT_MAILBOXES)).toEqual(['clients']);
    expect(labelsToRemove('archive', CLIENTS, ACCOUNT_MAILBOXES)).toEqual(['clients', 'inbox']);
    expect(labelsToRemove('archive', INBOX, ACCOUNT_MAILBOXES)).toEqual(['inbox']);
    expect(labelsToRemove('removeAll', CLIENTS, ACCOUNT_MAILBOXES)).toEqual(['inbox', 'clients', 'receipts']);
  });

  it('describes what happened for single and every-conversation actions', () => {
    expect(labelActionMessage(t, 'removeLabel', 'Clients', 1, false)).toBe('Removed “Clients” from 1 conversation');
    expect(labelActionMessage(t, 'removeLabel', 'Clients', 3, false)).toBe('Removed “Clients” from 3 conversations');
    expect(labelActionMessage(t, 'archive', 'Clients', 2, false)).toBe('Archived 2 conversations');
    expect(labelActionMessage(t, 'removeAll', 'Clients', 2, false)).toBe('Removed all labels from 2 conversations');
    expect(labelActionMessage(t, 'archive', 'Clients', 0, true)).toBe('Archived everything in “Clients”');
  });

  it('labels the main selection button with the count or every conversation', () => {
    expect(removeLabelButtonText(t, 'Clients', 1, false)).toBe('Remove “Clients” from 1 conversation');
    expect(removeLabelButtonText(t, 'Clients', 0, true)).toBe('Remove “Clients” from every conversation');
  });
});

describe('label removal with undo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    queryClient.clear();
    useUndoStore.setState({ entry: null });
    core.removeThreadFromMailboxes.mockResolvedValue({ emailIds: ['email-1'], targetMailboxId: undefined });
    core.removeFromMailboxes.mockResolvedValue({ emailIds: ['email-1'], targetMailboxId: undefined });
  });

  afterEach(() => jest.useRealTimers());

  it('removes threads from the list at once and puts them back with every folder on undo', async () => {
    queryClient.setQueryData(queryKeys.threads('clients', EMPTY_THREAD_FILTER), {
      pages: [{ threads: [THREAD, KEPT] }],
      pageParams: [undefined],
    });

    await removeWithUndo(
      [{ reference: { mailboxId: 'clients', threadId: 'thread-1' }, mailboxIds: ['clients', 'inbox'] }],
      'Archived 1 conversation',
    );

    expect(core.removeThreadFromMailboxes).toHaveBeenCalledWith('clients', 'thread-1', ['clients', 'inbox'], UNDO_VISIBLE_MS);
    const pages = queryClient.getQueryData<{ pages: { threads: { threadId: string }[] }[] }>(
      queryKeys.threads('clients', EMPTY_THREAD_FILTER),
    );
    expect(pages?.pages[0].threads.map((thread) => thread.threadId)).toEqual(['thread-2']);
    expect(useUndoStore.getState().entry).toEqual({
      label: 'Archived 1 conversation',
      moves: [],
      restorations: [{ emailIds: ['email-1'], mailboxIds: ['clients', 'inbox'] }],
    });

    await act(() => useUndoStore.getState().undo());

    expect(core.restoreMailboxes).toHaveBeenCalledWith(['email-1'], ['clients', 'inbox']);
    expect(useUndoStore.getState().entry).toBeNull();
  });

  it('removes the shown messages of a search result instead of the whole conversation', async () => {
    await removeWithUndo(
      [{ reference: { mailboxId: 'clients', threadId: 'thread-1', emailIds: ['email-7'] }, mailboxIds: ['clients'] }],
      'Removed “Clients” from 1 conversation',
    );

    expect(core.removeFromMailboxes).toHaveBeenCalledWith(['email-7'], ['clients'], UNDO_VISIBLE_MS);
    expect(core.removeThreadFromMailboxes).not.toHaveBeenCalled();
  });

  it('groups restorations by the folders the action removed', async () => {
    core.removeThreadFromMailboxes
      .mockResolvedValueOnce({ emailIds: ['email-1'], targetMailboxId: undefined })
      .mockResolvedValueOnce({ emailIds: ['email-2'], targetMailboxId: undefined })
      .mockResolvedValueOnce({ emailIds: ['email-3'], targetMailboxId: undefined });

    await removeWithUndo(
      [
        { reference: { mailboxId: 'clients', threadId: 'thread-1' }, mailboxIds: ['clients'] },
        { reference: { mailboxId: 'clients', threadId: 'thread-2' }, mailboxIds: ['clients'] },
        { reference: { mailboxId: 'clients', threadId: 'thread-3' }, mailboxIds: ['clients', 'inbox'] },
      ],
      'Removed “Clients” from 3 conversations',
    );

    expect(useUndoStore.getState().entry?.restorations).toEqual([
      { emailIds: ['email-1', 'email-2'], mailboxIds: ['clients'] },
      { emailIds: ['email-3'], mailboxIds: ['clients', 'inbox'] },
    ]);
  });

  it('brings failed removals back and offers no undo for them', async () => {
    core.removeThreadFromMailboxes.mockRejectedValueOnce(new Error('offline'));

    await expect(
      removeWithUndo(
        [{ reference: { mailboxId: 'clients', threadId: 'thread-1' }, mailboxIds: ['clients'] }],
        'Removed “Clients” from 1 conversation',
      ),
    ).rejects.toThrow('offline');

    expect(useUndoStore.getState().entry).toBeNull();
  });

  it('removes every conversation of a label page by page without undo', async () => {
    const threadOne = makeThread({ key: 'clients:thread-1', mailboxId: 'clients', threadId: 'thread-1' });
    const threadTwo = makeThread({
      key: 'clients:thread-2',
      mailboxId: 'clients',
      threadId: 'thread-2',
      latest: makeThread({ threadId: 'thread-2' }).latest,
    });
    core.listThreads
      .mockResolvedValueOnce({ threads: [threadOne], nextCursor: 'next' })
      .mockResolvedValueOnce({ threads: [threadTwo], nextCursor: undefined });
    core.removeThreadFromMailboxes.mockResolvedValue({ emailIds: [], targetMailboxId: undefined });

    await removeEverythingInLabel('clients', ['clients', 'inbox'], 'Archived everything in “Clients”');

    expect(core.listThreads.mock.calls.map((call) => call[3])).toEqual([undefined, 'next']);
    expect(core.removeThreadFromMailboxes.mock.calls.map((call) => [call[0], call[1], call[2], call[3]])).toEqual([
      ['clients', 'thread-1', ['clients', 'inbox'], 0],
      ['clients', 'thread-2', ['clients', 'inbox'], 0],
    ]);
    expect(useUndoStore.getState().entry).toEqual({ label: 'Archived everything in “Clients”', moves: [] });
  });

  it('accepts all three action kinds in the message helper', () => {
    const kinds: LabelActionKind[] = ['removeLabel', 'archive', 'removeAll'];
    for (const kind of kinds) expect(labelActionMessage(t, kind, 'Clients', 1, false).length).toBeGreaterThan(0);
  });
});
