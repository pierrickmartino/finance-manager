import type { NextRequest } from 'next/server';
import { offeredTaxYear } from '@/lib/tax/year';
import { getCurrentSession, getServiceContext } from '@/server/app-context';
import { getFormatter } from '@/server/formatter';
import { swissToday } from '@/server/services/fx/dates';
import { exportTaxCsv, listTaxYears } from '@/server/services/tax';

/**
 * Downloads the Tax file of one Tax year (`?year=`) as CSV. Signed in only. A year the page does
 * not offer is refused: the page falls back to another, but a saved file must be the one asked for.
 */
export async function GET(request: NextRequest): Promise<Response> {
  if (!(await getCurrentSession())) {
    return Response.json({ error: 'Not signed in' }, { status: 401 });
  }
  const [ctx, fmt] = await Promise.all([getServiceContext(), getFormatter()]);
  const today = swissToday();
  const [named, ...repeated] = request.nextUrl.searchParams.getAll('year');
  const years = await listTaxYears(ctx, { today });
  const year = repeated.length === 0 ? offeredTaxYear(named, years) : null;
  if (year === null) return Response.json({ error: 'Choose a Tax year' }, { status: 400 });

  const { fileName, text } = await exportTaxCsv(ctx, { year, today, fmt });
  return new Response(text, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
