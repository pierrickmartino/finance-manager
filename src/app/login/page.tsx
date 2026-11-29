import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentSession, getPublicServiceContext } from '@/server/app-context';
import { getAuthStatus } from '@/server/services/auth';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Sign in · Finance Manager' };

export default async function LoginPage() {
  if (!(await getAuthStatus(await getPublicServiceContext())).isSetUp) redirect('/setup');
  if (await getCurrentSession()) redirect('/');

  return (
    <section className="mx-auto flex min-h-[80vh] max-w-sm flex-col justify-center gap-6">
      <p className="flex items-center gap-1.5 font-display text-base">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-accent" />
        Finance Manager
      </p>
      <LoginForm />
    </section>
  );
}
