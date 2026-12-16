'use client';

import { useTranslations } from 'next-intl';

// GoTrue surfaces a raised signup trigger as this generic message.
// The plaintext is the same in every locale; the friendly copy is not.
const DATABASE_SAVE_ERROR = 'Database error saving new user';

export function SignupSubmitError({ message }: { message: string }) {
  const t = useTranslations('SignupPage');
  const text =
    message === DATABASE_SAVE_ERROR ? t('inviteNoLongerValid') : message;

  return (
    <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
      {text}
    </div>
  );
}
