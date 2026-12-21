import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, Stack, useRouter, useTheme } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Folder, Inbox, Settings, Tags } from 'lucide-react-native';
import type { Mailbox } from '@openmailbox/mail-core';

import { accountsQuery, mailboxesQuery, useAccounts } from '@/core/hooks';
import { labelMailboxes } from '@/features/labels/labels';
import { mailboxName } from '@/features/mailboxes/mailboxPresentation';
import { useSyncLabel } from '@/features/sync/useSyncLabel';
import { useSettingsStore } from '@/stores/settingsStore';
import { Button, EmptyState, IconButton, Spinner, Typography, ViewContainer } from '@/ui/components';
import { LIQUID_GLASS, NATIVE_CHROME, translucentHeader } from '@/ui/nativeChrome';

function LabelCard({ label, onPress }: { label: Mailbox; onPress: () => void }) {
  const { t } = useTranslation();
  const { colors, radius } = useTheme();
  const name = mailboxName(label, t);
  const unread = label.unreadCount;
  const read = Math.max(label.totalCount - unread, 0);
  const hasUnread = unread > 0;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('labels.cardLabel', { name, unread, read })}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border, borderRadius: radius.lg, opacity: pressed ? 0.75 : 1 },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardName}>
          <Folder size={22} color={colors.primary} />
          <Typography variant="h4" numberOfLines={2} style={styles.cardTitle}>
            {name}
          </Typography>
        </View>
        <View style={styles.unread}>
          <Typography
            style={[styles.unreadCount, { color: hasUnread ? colors.primary : colors.textSecondary }]}
            weight="600"
          >
            {unread}
          </Typography>
          <Typography variant="caption" color={hasUnread ? colors.primary : colors.textSecondary}>
            {t('labels.unread')}
          </Typography>
        </View>
      </View>
      <Typography variant="caption" color={colors.textSecondary} style={styles.read}>
        {t('labels.read', { count: read })}
      </Typography>
    </Pressable>
  );
}

export default function LabelsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors } = useTheme();
  const accountsStatus = useQuery(accountsQuery);
  const accounts = useAccounts();
  const mailboxesStatus = useQuery(mailboxesQuery);
  const mailboxes = mailboxesStatus.data ?? [];
  const homeLabelIds = useSettingsStore((state) => state.homeLabelIds);
  const syncLabel = useSyncLabel(accounts.map((account) => account.id));

  const labels = useMemo(() => labelMailboxes(mailboxes), [mailboxes]);
  const shown = useMemo(
    () => homeLabelIds.map((id) => labels.find((label) => label.id === id)).filter((label): label is Mailbox => label !== undefined),
    [homeLabelIds, labels],
  );

  if (accountsStatus.isPending) return <ViewContainer grouped />;
  if (accountsStatus.isError) {
    return (
      <ViewContainer grouped centered>
        <EmptyState
          title={t('errors.generic')}
          action={<Button title={t('common.retry')} onPress={() => accountsStatus.refetch()} />}
        />
      </ViewContainer>
    );
  }
  if (accounts.length === 0) return <Redirect href="/onboarding" />;

  const content =
    mailboxesStatus.isPending ? (
      <Spinner style={styles.loading} />
    ) : shown.length === 0 ? (
      <EmptyState
        icon={<Tags />}
        title={labels.length === 0 ? t('labels.noLabels') : t('labels.empty')}
        action={<Button title={t('labels.choose')} onPress={() => router.push('/settings/labels')} />}
      />
    ) : (
      shown.map((label) => (
        <LabelCard key={label.id} label={label} onPress={() => router.push(`/mailbox/${label.id}`)} />
      ))
    );

  const toolbarButtons = (
    <>
      <IconButton round glass size={40} accessibilityLabel={t('mailboxes.title')} onPress={() => router.push('/mailboxes')}>
        <Inbox size={20} color={colors.text} />
      </IconButton>
      <IconButton round glass size={40} accessibilityLabel={t('settings.title')} onPress={() => router.push('/settings')}>
        <Settings size={20} color={colors.text} />
      </IconButton>
    </>
  );

  const list = (
    <ScrollView
      style={{ backgroundColor: colors.groupedBackground }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={styles.header}>
        {NATIVE_CHROME ? null : <Typography variant="h1">{t('labels.title')}</Typography>}
        {syncLabel ? (
          <Typography variant="caption" color={colors.textSecondary} style={styles.subtitle}>
            {syncLabel}
          </Typography>
        ) : null}
      </View>
      {content}
    </ScrollView>
  );

  if (NATIVE_CHROME) {
    return (
      <>
        {list}
        <Stack.Screen
          options={{
            headerShown: true,
            title: t('labels.title'),
            headerLargeTitle: true,
            ...translucentHeader(colors.groupedBackground),
            headerShadowVisible: false,
          }}
        />
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="folder" accessibilityLabel={t('mailboxes.title')} onPress={() => router.push('/mailboxes')} />
          <Stack.Toolbar.Button icon="gearshape" accessibilityLabel={t('settings.title')} onPress={() => router.push('/settings')} />
        </Stack.Toolbar>
        {LIQUID_GLASS ? (
          <Stack.Toolbar placement="bottom">
            <Stack.Toolbar.Button icon="folder" accessibilityLabel={t('mailboxes.title')} onPress={() => router.push('/mailboxes')} />
            <Stack.Toolbar.Spacer />
            <Stack.Toolbar.Button icon="square.and.pencil" accessibilityLabel={t('compose.newMessage')} onPress={() => router.push('/compose')} />
          </Stack.Toolbar>
        ) : null}
      </>
    );
  }

  return (
    <ViewContainer grouped>
      <SafeAreaView edges={['top']} style={styles.flex}>
        <View style={styles.toolbar}>{toolbarButtons}</View>
        {list}
      </SafeAreaView>
    </ViewContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingHorizontal: 16, minHeight: 52, alignItems: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48, gap: 16, width: '100%', maxWidth: 700, alignSelf: 'center' },
  header: { marginLeft: 4, marginBottom: 4 },
  subtitle: { marginTop: 2, fontSize: 13 },
  card: { borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, gap: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardName: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { flex: 1, fontSize: 22, lineHeight: 27 },
  unread: { alignItems: 'center', minWidth: 64 },
  unreadCount: { fontSize: 38, lineHeight: 42 },
  read: { alignSelf: 'flex-end', fontSize: 15 },
  loading: { marginTop: 40 },
});
