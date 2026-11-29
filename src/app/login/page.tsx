import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getCurrentSession, getPublicServiceContext } from '@/server/app-context';
import { getAuthStatus } from '@/server/services/auth';
import { PrototypeSwitcher } from '@/components/prototype-switcher';
// PROTOTYPE: three login redesigns on this route, picked by `?variant=` (A, B, C).
import { LOGIN_VARIANTS, VariantA, VariantB, VariantC } from './login-variants.prototype';

export const metadata: Metadata = { title: 'Sign in · Finance Manager' };

interface LoginPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (!(await getAuthStatus(await getPublicServiceContext())).isSetUp) redirect('/setup');
  if (await getCurrentSession()) redirect('/');

  const raw = (await searchParams).variant;
  const variant = typeof raw === 'string' && ['A', 'B', 'C'].includes(raw) ? raw : 'A';

  return (
    <>
      {variant === 'A' && <VariantA />}
      {variant === 'B' && <VariantB />}
      {variant === 'C' && <VariantC />}
      <Suspense>
        <PrototypeSwitcher variants={LOGIN_VARIANTS} current={variant} />
      </Suspense>
    </>
  );
}
