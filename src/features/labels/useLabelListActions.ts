import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Mailbox, ThreadSummary } from '@openmailbox/mail-core';

import { wholeConversation, type ThreadReference } from '@/core/actions';
import { mailboxName } from '@/features/mailboxes/mailboxPresentation';

import {
  labelActionConfirm,
  labelActionMessage,
  labelsToRemove,
  type LabelActionKind,
} from './labels';
import { removeEverythingInLabel, removeWithUndo } from './removal';

export function useLabelListActions(
  mailbox: Mailbox | undefined,
  accountMailboxes: Mailbox[],
  selectedThreads: ThreadSummary[],
  allInLabel: boolean,
  onDone: () => void,
  referenceOf: (thread: ThreadSummary) => ThreadReference = wholeConversation,
) {
  const { t } = useTranslation();

  const run = useCallback(
    (kind: LabelActionKind) => {
      if (!mailbox) return;
      const mailboxIds = labelsToRemove(kind, mailbox, accountMailboxes);
      const labelName = mailboxName(mailbox, t);
      if (allInLabel) {
        const message = labelActionMessage(t, kind, labelName, selectedThreads.length, true);
        Alert.alert(labelActionConfirm(t, kind, labelName), t('labels.confirmEveryMessage'), [
          { text: t('common.cancel'), style: 'cancel' },
          {
            text: t('labels.confirmEveryAction'),
            style: 'destructive',
            onPress: () => {
              onDone();
              removeEverythingInLabel(mailbox.id, mailboxIds, message).catch(() => undefined);
            },
          },
        ]);
        return;
      }
      if (selectedThreads.length === 0) return;
      const label = labelActionMessage(t, kind, labelName, selectedThreads.length, false);
      const targets = selectedThreads.map((thread) => ({ reference: referenceOf(thread), mailboxIds }));
      onDone();
      removeWithUndo(targets, label).catch(() => undefined);
    },
    [mailbox, accountMailboxes, allInLabel, selectedThreads, onDone, referenceOf, t],
  );

  return {
    run,
    removeLabel: () => run('removeLabel'),
    archive: () => run('archive'),
    removeAll: () => run('removeAll'),
  };
}
