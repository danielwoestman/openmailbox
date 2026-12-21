import { MailboxRole, type Mailbox } from '@openmailbox/mail-core';
import type { TFunction } from 'i18next';

export type LabelActionKind = 'removeLabel' | 'archive' | 'removeAll';

export function isLabelMailbox(mailbox: Mailbox | undefined): mailbox is Mailbox {
  return mailbox?.role === undefined;
}

export function labelMailboxes(mailboxes: Mailbox[]): Mailbox[] {
  return mailboxes.filter((mailbox) => isLabelMailbox(mailbox) && mailbox.selectable);
}

export function clearableLabelIds(accountMailboxes: Mailbox[]): string[] {
  return accountMailboxes
    .filter((mailbox) => mailbox.role === undefined || mailbox.role === MailboxRole.Inbox)
    .map((mailbox) => mailbox.id);
}

export function labelsToRemove(kind: LabelActionKind, currentMailbox: Mailbox, accountMailboxes: Mailbox[]): string[] {
  if (kind === 'removeLabel') return [currentMailbox.id];
  const inbox = accountMailboxes.find((mailbox) => mailbox.role === MailboxRole.Inbox);
  if (kind === 'archive') {
    const ids = [currentMailbox.id];
    if (inbox && inbox.id !== currentMailbox.id) ids.push(inbox.id);
    return [...new Set(ids)];
  }
  return [...new Set([...clearableLabelIds(accountMailboxes), currentMailbox.id])];
}

export function labelActionMessage(
  t: TFunction,
  kind: LabelActionKind,
  labelName: string,
  count: number,
  allInLabel: boolean,
): string {
  switch (kind) {
    case 'removeLabel':
      return allInLabel
        ? t('undo.removedLabelEverything', { label: labelName })
        : t('undo.removedLabel', { label: labelName, count });
    case 'archive':
      return allInLabel
        ? t('undo.archivedEverything', { label: labelName })
        : t('undo.archivedCount', { count });
    case 'removeAll':
      return allInLabel
        ? t('undo.removedAllEverything', { label: labelName })
        : t('undo.removedAllCount', { count });
  }
}

export function labelActionConfirm(t: TFunction, kind: LabelActionKind, labelName: string): string {
  switch (kind) {
    case 'removeLabel':
      return t('labels.confirmRemoveEvery', { label: labelName });
    case 'archive':
      return t('labels.confirmArchiveEvery', { label: labelName });
    case 'removeAll':
      return t('labels.confirmRemoveAllEvery', { label: labelName });
  }
}

export function removeLabelButtonText(
  t: TFunction,
  labelName: string,
  count: number,
  allInLabel: boolean,
): string {
  return allInLabel
    ? t('labels.removeFromAll', { label: labelName })
    : t('labels.removeFromCount', { label: labelName, count });
}
