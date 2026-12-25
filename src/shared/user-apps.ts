import type { UserAppStatus } from './types';

export const USER_APP_STATUSES: readonly UserAppStatus[] = ['pending', 'signed', 'installed'] as const;

const ALLOWED_TRANSITIONS: Record<UserAppStatus, readonly UserAppStatus[]> = {
  pending: ['pending', 'signed'],
  signed: ['pending', 'signed', 'installed'],
  installed: ['signed', 'installed'],
};

/** يسمح بالتقدّم الطبيعي: قيد الانتظار ← مُوقَّع ← مُثبَّت، مع إعادة التوقيع من مُثبَّت إلى مُوقَّع. */
export function canTransitionUserAppStatus(from: UserAppStatus, to: UserAppStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/** يتحقق من أن السجل يخص المستخدم النشط فقط. */
export function isUserAppOwner(rowUserId: string, activeUserId: string): boolean {
  return Boolean(rowUserId) && Boolean(activeUserId) && rowUserId === activeUserId;
}
