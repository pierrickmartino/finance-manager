import { redirect } from 'next/navigation';

/**
 * The landing page is Analytics, over its default Period (Last 12 months; ADR-0016), the only
 * report page (ADR-0023).
 */
export default function HomePage() {
  redirect('/analytics');
}
