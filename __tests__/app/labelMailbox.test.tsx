import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { MailboxRole } from '@openmailbox/mail-core';

import MailboxScreen from '../../app/mailbox/[id]';
import { queryClient, queryKeys } from '@/core/queryClient';
import { DEFAULT_FILTER_CRITERIA } from '@/features/threads/threadFilter';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUndoStore } from '@/stores/undoStore';
import i18n from '@/utils/i18n';

import { core, makeAccount, makeEmail, makeMailbox, makeThread } from '../helpers/fixtures';
import { renderWithProviders } from '../helpers/render';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockParams = { id: 'label-clients' };
jest.mock('expo-router', () => ({
  ...jest.requireActual('expo-router'),
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
}));

const FIRST = makeThread({
  key: 'label-clients:thread-1',
  threadId: 'thread-1',
  mailboxId: 'label-clients',
  latest: makeEmail({ id: 'email-1', threadId: 'thread-1', subject: 'Lancement du projet Atlas' }),
});
const SECOND = makeThread({
  key: 'label-clients:thread-2',
  threadId: 'thread-2',
  mailboxId: 'label-clients',
  latest: makeEmail({ id: 'email-2', threadId: 'thread-2', subject: 'Facture disponible', isSeen: true }),
});
const THIRD = makeThread({
  key: 'label-clients:thread-3',
  threadId: 'thread-3',
  mailboxId: 'label-clients',
  latest: makeEmail({ id: 'email-3', threadId: 'thread-3', subject: 'Devis signé' }),
});

describe('label conversations', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient.clear();
    useUndoStore.getState().dismiss();
    useSettingsStore.setState({
      filterEnabled: false,
      filterCriteria: DEFAULT_FILTER_CRITERIA,
      inboxFilter: 'all',
      categoriesEnabled: true,
    });
    queryClient.setQueryData(queryKeys.accounts, [makeAccount()]);
    queryClient.setQueryData(queryKeys.mailboxes, [
      makeMailbox(),
      makeMailbox({ id: 'mailbox-archive', name: 'Archive', role: MailboxRole.Archive }),
      makeMailbox({ id: 'label-clients', name: 'Clients', role: undefined }),
      makeMailbox({ id: 'label-receipts', name: 'Receipts', role: undefined }),
      makeMailbox({ id: 'mailbox-sent', name: 'Sent', role: MailboxRole.Sent }),
      makeMailbox({ id: 'mailbox-trash', name: 'Trash', role: MailboxRole.Trash }),
    ]);
    core.listThreads.mockImplementation(async (_scope, _filter, _category, cursor) => ({
      threads: cursor ? [THIRD] : [FIRST, SECOND],
      nextCursor: cursor ? undefined : 'next',
    }));
    core.removeThreadFromMailboxes.mockImplementation(async (_mailboxId, threadId) => ({
      emailIds: [`${threadId}-email`],
      targetMailboxId: undefined,
    }));
  });

  afterEach(() => useUndoStore.getState().dismiss());

  it('removes the current label from selected conversations and offers undo', async () => {
    renderWithProviders(<MailboxScreen />);
    await screen.findByText('Facture disponible');
    fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    fireEvent.press(screen.getByText('Lancement du projet Atlas'));
    fireEvent.press(screen.getByText('Facture disponible'));

    expect(screen.getByText('2 selected')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Remove “Clients” from 2 conversations' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Remove all labels' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Archive' })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Remove “Clients” from 2 conversations' })));

    await waitFor(() =>
      expect(core.removeThreadFromMailboxes.mock.calls.map((call) => [call[0], call[1], call[2], call[3]])).toEqual([
        ['label-clients', 'thread-1', ['label-clients'], 5000],
        ['label-clients', 'thread-2', ['label-clients'], 5000],
      ]),
    );
    expect(useUndoStore.getState().entry).toEqual({
      label: 'Removed “Clients” from 2 conversations',
      moves: [],
      restorations: [{ emailIds: ['thread-1-email', 'thread-2-email'], mailboxIds: ['label-clients'] }],
    });

    await act(() => useUndoStore.getState().undo());
    expect(core.restoreMailboxes).toHaveBeenCalledWith(['thread-1-email', 'thread-2-email'], ['label-clients']);
  });

  it('archives selected conversations by removing them from Inbox and the label', async () => {
    renderWithProviders(<MailboxScreen />);
    await screen.findByText('Facture disponible');
    fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    fireEvent.press(screen.getByText('Lancement du projet Atlas'));

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Archive' })));

    await waitFor(() =>
      expect(core.removeThreadFromMailboxes).toHaveBeenCalledWith(
        'label-clients',
        'thread-1',
        ['label-clients', 'mailbox-inbox'],
        5000,
      ),
    );
  });

  it('removes every label from selected conversations without touching Archive or Sent', async () => {
    renderWithProviders(<MailboxScreen />);
    await screen.findByText('Facture disponible');
    fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    fireEvent.press(screen.getByText('Lancement du projet Atlas'));

    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Remove all labels' })));

    await waitFor(() =>
      expect(core.removeThreadFromMailboxes).toHaveBeenCalledWith(
        'label-clients',
        'thread-1',
        ['mailbox-inbox', 'label-clients', 'label-receipts'],
        5000,
      ),
    );
  });

  it('selects every conversation in the label after a confirmation and leaves nothing to undo', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const pending: Array<(page: { threads: typeof THIRD[]; nextCursor: undefined }) => void> = [];
    core.listThreads.mockImplementation((_scope, _filter, _category, cursor) => {
      if (cursor) {
        return new Promise((resolve) => {
          pending.push(resolve);
        });
      }
      return Promise.resolve({ threads: [FIRST, SECOND], nextCursor: 'next' });
    });
    renderWithProviders(<MailboxScreen />);
    await screen.findByText('Facture disponible');
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    fireEvent.press(screen.getByRole('button', { name: 'Select' }));
    fireEvent.press(screen.getByRole('button', { name: 'Select All' }));

    const banner = screen.getByRole('button', {
      name: '2 loaded conversations selected. Select every conversation in “Clients”',
    });
    fireEvent.press(banner);
    expect(screen.getByRole('button', { name: 'Remove “Clients” from every conversation' })).toBeOnTheScreen();

    fireEvent.press(screen.getByRole('button', { name: 'Remove “Clients” from every conversation' }));
    expect(alert).toHaveBeenCalledWith(
      'Remove “Clients” from every conversation in it?',
      'This includes conversations not loaded yet and can’t be undone.',
      expect.any(Array),
    );

    const destructive = alert.mock.calls[0][2]!.find((button) => button.style === 'destructive')!;
    await act(async () => {
      destructive.onPress!();
    });
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    await act(async () => {
      pending.shift()!({ threads: [THIRD], nextCursor: undefined });
    });
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    await act(async () => {
      pending.shift()!({ threads: [THIRD], nextCursor: undefined });
    });

    await waitFor(() =>
      expect(core.removeThreadFromMailboxes.mock.calls.map((call) => [call[1], call[2], call[3]])).toEqual([
        ['thread-1', ['label-clients'], 0],
        ['thread-2', ['label-clients'], 0],
        ['thread-3', ['label-clients'], 0],
      ]),
    );
    expect(useUndoStore.getState().entry).toEqual({
      label: 'Removed “Clients” from everything in it',
      moves: [],
    });
    expect(core.restoreMailboxes).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('removes the label from a single conversation from its preview', async () => {
    renderWithProviders(<MailboxScreen />);
    fireEvent(await screen.findByText('Lancement du projet Atlas'), 'longPress');
    fireEvent.press(await screen.findByRole('button', { name: 'Remove label' }));

    await waitFor(() =>
      expect(core.removeThreadFromMailboxes).toHaveBeenCalledWith(
        'label-clients',
        'thread-1',
        ['label-clients'],
        5000,
      ),
    );
    expect(useUndoStore.getState().entry?.label).toBe('Removed “Clients” from 1 conversation');
  });
});
