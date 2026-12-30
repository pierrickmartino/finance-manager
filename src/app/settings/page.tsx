import { SECTION_TITLE_CLASS, FORM_WIDTH_CLASS } from '@/components/surface';
import { PageHeader } from '@/components/page-header';
import type { Metadata } from 'next';
import { getRequestDisplaySettings } from '@/server/formatter';
import { DisplaySection } from './display-section';

export const metadata: Metadata = { title: 'Settings · Finance Manager' };

export default async function SettingsPage() {
  const settings = await getRequestDisplaySettings();

  return (
    <section className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      <section
        id="display"
        aria-labelledby="display-heading"
        className={`flex flex-col gap-3 ${FORM_WIDTH_CLASS}`}
      >
        <h2 id="display-heading" className={SECTION_TITLE_CLASS}>
          Display
        </h2>
        <DisplaySection settings={settings} />
      </section>
    </section>
  );
}
