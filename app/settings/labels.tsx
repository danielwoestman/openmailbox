import { useMemo } from 'react';
import { useTheme } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Folder } from 'lucide-react-native';
import type { Mailbox } from '@openmailbox/mail-core';

import { useAccounts, useMailboxes } from '@/core/hooks';
import { accountName } from '@/features/accounts/accountName';
import { labelMailboxes } from '@/features/labels/labels';
import { mailboxName } from '@/features/mailboxes/mailboxPresentation';
import { SettingsPage } from '@/features/settings/components/SettingsPage';
import { useSettingsStore } from '@/stores/settingsStore';
import { FormSection, ListRow, Toggle, Typography } from '@/ui/components';


export default function LabelSettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const accounts = useAccounts();
  const mailboxes = useMailboxes();
  const homeLabelIds = useSettingsStore((state) => state.homeLabelIds);
  const setHomeLabelIds = useSettingsStore((state) => state.setHomeLabelIds);
  const accountNames = useSettingsStore((state) => state.accountNames);

  const labelsByAccount = useMemo(() => {
    const grouped = new Map<string, Mailbox[]>();
    for (const label of labelMailboxes(mailboxes)) {
      grouped.set(label.accountId, [...(grouped.get(label.accountId) ?? []), label]);
    }
    return grouped;
  }, [mailboxes]);

  const toggle = (label: Mailbox, shown: boolean) => {
    setHomeLabelIds(shown ? [...new Set([...homeLabelIds, label.id])] : homeLabelIds.filter((id) => id !== label.id));
  };

  return (
    <SettingsPage title={t('labels.chooseTitle')}>
      {accounts.map((account) => {
        const labels = labelsByAccount.get(account.id) ?? [];
        if (labels.length === 0) return null;
        return (
          <FormSection key={account.id} title={accountName(account, accountNames)} footer={t('labels.homeHint')}>
            {labels.map((label) => {
              const name = mailboxName(label, t);
              return (
                <ListRow
                  key={label.id}
                  title={name}
                  leading={<Folder size={22} color={colors.primary} />}
                  trailing={
                    <Toggle
                      value={homeLabelIds.includes(label.id)}
                      onValueChange={(shown) => toggle(label, shown)}
                      accessibilityLabel={t('labels.showOnHome', { name })}
                    />
                  }
                />
              );
            })}
          </FormSection>
        );
      })}
      {labelMailboxes(mailboxes).length === 0 ? (
        <Typography color="secondary" style={{ paddingHorizontal: 4 }}>
          {t('labels.noLabels')}
        </Typography>
      ) : null}
    </SettingsPage>
  );
}
