import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell/app-shell';
import { loadSearchIndex } from '@/components/app-shell/prototype/load-search-index';
import { ShellPrototype } from '@/components/app-shell/prototype/shell-prototype';
import { streamAttentionItems } from '@/components/app-shell/stream-attention-items';
import { FormatterProvider } from '@/components/formatter-provider';
import { getCurrentSession } from '@/server/app-context';
import { getRequestDisplaySettings } from '@/server/formatter';
import './globals.css';

/**
 * The design system's type (docs/design-system.md, ADR-0029): Archivo, self-hosted because the
 * copies Google Fonts serves drop its slashed zero. One variable file: weight 400–700, width
 * 87.5–100% (the display role narrows to 87.5%). Latin and Latin Extended only.
 */
const archivo = localFont({
  src: './fonts/Archivo.woff2',
  weight: '400 700',
  declarations: [{ prop: 'font-stretch', value: '87.5% 100%' }],
  variable: '--font-archivo',
});

export const metadata: Metadata = {
  title: 'Finance Manager',
  description: 'Household income and expense tracking',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [settings, session] = await Promise.all([getRequestDisplaySettings(), getCurrentSession()]);
  // Login and setup render in this layout too: show the app shell only when signed in.
  const isSignedIn = session !== null;
  // PROTOTYPE: the shell's variants (`?variant=A|B|C|current`), in development only.
  const isPrototype = process.env.NODE_ENV !== 'production';
  return (
    <html lang="en" className={archivo.variable}>
      <body>
        <FormatterProvider settings={settings}>
          {isPrototype ? (
            <ShellPrototype
              index={isSignedIn ? loadSearchIndex() : undefined}
              attentionItems={isSignedIn ? streamAttentionItems() : undefined}
            >
              {children}
            </ShellPrototype>
          ) : (
            <AppShell
              showNavigation={isSignedIn}
              attentionItems={isSignedIn ? streamAttentionItems() : undefined}
            >
              {children}
            </AppShell>
          )}
        </FormatterProvider>
      </body>
    </html>
  );
}
