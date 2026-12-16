'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { FidorMark } from '@/components/brand/fidor-brand';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import type { PeekFailReason, PeekResult } from '@/lib/auth/peek-result';

const FAIL_KEY: Record<
  PeekFailReason,
  'notFound' | 'used' | 'expired' | 'rateLimited' | 'serverError'
> = {
  not_found: 'notFound',
  used: 'used',
  expired: 'expired',
  rate_limited: 'rateLimited',
  server_error: 'serverError',
};

export function signupView(
  inviteToken: string | null,
  peek: PeekResult | null
): 'notice' | 'verifying' | 'error' | 'form' {
  if (!inviteToken) return 'notice';
  if (!peek) return 'verifying';
  if (!peek.ok) return 'error';
  return 'form';
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-4">
      <Card className="border-border bg-card w-full max-w-md">{children}</Card>
    </div>
  );
}

export function SignupBlocked({
  inviteToken,
  peek,
}: {
  inviteToken: string | null;
  peek: PeekResult | null;
}) {
  const t = useTranslations('SignupPage');
  const tJoin = useTranslations('JoinPage');
  const view = signupView(inviteToken, peek);

  if (view === 'form') return null;

  if (view === 'verifying') {
    return (
      <Frame>
        <CardContent className="text-muted-foreground py-12 text-center text-sm">
          {tJoin('verifying')}
        </CardContent>
      </Frame>
    );
  }

  if (view === 'error' && peek && !peek.ok) {
    const failKey = FAIL_KEY[peek.reason];
    return (
      <Frame>
        <CardHeader className="items-center text-center">
          <CardTitle className="text-foreground text-xl">
            {tJoin(`fail.${failKey}Title`)}
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            {tJoin(`fail.${failKey}Body`)}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/login">
            <Button
              variant="outline"
              className="border-border text-muted-foreground hover:bg-muted hover:text-foreground w-full"
            >
              {tJoin('signIn')}
            </Button>
          </Link>
        </CardContent>
      </Frame>
    );
  }

  return (
    <Frame>
      <CardHeader className="items-center text-center">
        <div className="bg-primary/10 mb-2 flex h-12 w-12 items-center justify-center justify-self-center rounded-xl">
          <FidorMark />
        </div>
        <CardTitle className="text-foreground text-xl">{t('title')}</CardTitle>
        <CardDescription className="text-muted-foreground">
          {t('inviteOnly')}
        </CardDescription>
      </CardHeader>
      <CardContent className="text-center">
        <Link href="/login" className="text-primary hover:text-primary/80">
          {t('signIn')}
        </Link>
      </CardContent>
    </Frame>
  );
}
