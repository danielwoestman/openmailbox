import { fireEvent, screen } from '@testing-library/react-native';
import { MailboxRole } from '@openmailbox/mail-core';

import LabelsScreen from '../../app/index';
import LabelSettingsScreen from '../../app/settings/labels';
import { queryClient, queryKeys } from '@/core/queryClient';
import { useSettingsStore } from '@/stores/settingsStore';
import i18n from '@/utils/i18n';

import { makeAccount, makeMailbox } from '../helpers/fixtures';
import { renderWithProviders } from '../helpers/render';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
jest.mock('@/ui/nativeChrome', () => ({
  NATIVE_CHROME: false,
  LIQUID_GLASS: false,
  translucentHeader: () => ({}),
}));
jest.mock('expo-router', () => {
  const { createElement } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  const passThrough = ({ children }: { children?: unknown }) => children;
  return {
    ...jest.requireActual('expo-router'),
    Stack: { Screen: () => null, SearchBar: () => null, Toolbar: () => null },
    Link: Object.assign(passThrough, { Trigger: passThrough, Preview: () => null, Menu: passThrough, MenuAction: () => null }),
    useRouter: () => mockRouter,
    router: { back: () => mockRouter.back(), replace: (href: string) => mockRouter.replace(href), canGoBack: () => true },
    Redirect: ({ href }: { href: string }) => createElement(Text, null, `redirect ${href}`),
  };
});

const ALICE = makeAccount();
const CLIENTS = makeMailbox({ id: 'label-clients', name: 'Clients', role: undefined, totalCount: 8, unreadCount: 3 });
const RECEIPTS = makeMailbox({ id: 'label-receipts', name: 'Receipts', role: undefined, totalCount: 4, unreadCount: 0 });

describe('labels home', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient.clear();
    useSettingsStore.setState({ homeLabelIds: [], accountNames: {}, accountOrder: [] });
    queryClient.setQueryData(queryKeys.accounts, [ALICE]);
    queryClient.setQueryData(queryKeys.mailboxes, [
      makeMailbox(),
      makeMailbox({ id: 'label-archive', name: 'Archive', role: MailboxRole.Archive }),
      CLIENTS,
      RECEIPTS,
    ]);
  });

  it('shows only the chosen labels with their unread and read counts', () => {
    useSettingsStore.setState({ homeLabelIds: ['label-clients'] });
    renderWithProviders(<LabelsScreen />);
    expect(screen.getByRole('button', { name: 'Clients, 3 unread, 5 read' })).toBeOnTheScreen();
    expect(screen.getByText('Clients')).toBeOnTheScreen();
    expect(screen.getByText('Unread')).toBeOnTheScreen();
    expect(screen.getByText('5 Read')).toBeOnTheScreen();
    expect(screen.queryByText('Receipts')).toBeNull();
  });

  it('opens the conversations of a tapped label', () => {
    useSettingsStore.setState({ homeLabelIds: ['label-clients'] });
    renderWithProviders(<LabelsScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Clients, 3 unread, 5 read' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/mailbox/label-clients');
  });

  it('asks to choose labels when none are on the home screen', () => {
    renderWithProviders(<LabelsScreen />);
    expect(screen.getByText('Pick the labels you want on this screen.')).toBeOnTheScreen();
    fireEvent.press(screen.getByRole('button', { name: 'Choose labels' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/settings/labels');
  });

  it('keeps the full mailbox list and settings one tap away', () => {
    renderWithProviders(<LabelsScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Mailboxes' }));
    fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(mockRouter.push.mock.calls).toEqual([['/mailboxes'], ['/settings']]);
  });

  it('sends a fresh install to onboarding', () => {
    queryClient.setQueryData(queryKeys.accounts, []);
    renderWithProviders(<LabelsScreen />);
    expect(screen.getByText('redirect /onboarding')).toBeOnTheScreen();
  });

  it('chooses which labels appear on the home screen', () => {
    renderWithProviders(<LabelSettingsScreen />);
    expect(screen.queryByRole('switch', { name: 'Show Archive on Home' })).toBeNull();
    const clients = screen.getByRole('switch', { name: 'Show Clients on Home' });
    expect(clients).not.toBeChecked();
    fireEvent(clients, 'valueChange', true);
    expect(useSettingsStore.getState().homeLabelIds).toEqual(['label-clients']);
    expect(screen.getByRole('switch', { name: 'Show Clients on Home' })).toBeChecked();

    fireEvent(screen.getByRole('switch', { name: 'Show Receipts on Home' }), 'valueChange', true);
    fireEvent(screen.getByRole('switch', { name: 'Show Clients on Home' }), 'valueChange', false);
    expect(useSettingsStore.getState().homeLabelIds).toEqual(['label-receipts']);
  });
});
