import type { NextRequest } from 'next/server';
import { parseAmount } from '@/lib/format/parse-amount';
import type { Formatter } from '@/lib/format';
import { searchValues, withQuery } from '@/lib/transactions/links';
import { getFormatter } from '@/server/formatter';
import { searchTransactions, type SizeRange, type TransactionHits } from '@/server/services/search';
import { respondToSearch } from './respond';

/** The last minor unit of a whole amount: "127" also finds 127.38. */
const LAST_MINOR = 99;

export interface TransactionSearchResponse extends TransactionHits {
  /** The Transactions list, searched the same way. */
  allHref: string;
}

/** The sizes a typed amount stands for, or null when `text` is not an amount. */
function sizeOf(text: string, fmt: Formatter): SizeRange | null {
  const minor = parseAmount(text, fmt.settings.numberFormat);
  if (minor === null) return null;
  const min = Math.abs(minor);
  const isWhole = parseAmount(text, fmt.settings.numberFormat, 'JPY') !== null;
  return { min, max: isWhole ? min + LAST_MINOR : min };
}

/** `GET /api/search?q=`: the newest Transactions the app's search finds. Signed in only. */
export async function GET(request: NextRequest): Promise<Response> {
  const text = request.nextUrl.searchParams.get('q')?.trim() ?? '';
  return respondToSearch(async (ctx): Promise<TransactionSearchResponse> => {
    const fmt = await getFormatter();
    const size = sizeOf(text, fmt);
    const { hits, total, matched } = await searchTransactions(ctx, { text, size });
    const filter =
      matched === 'amount' && size
        ? { amountMin: fmt.amount(size.min), amountMax: fmt.amount(size.max) }
        : { text };
    const filled = Object.entries(searchValues(filter)).filter(([, value]) => value !== '');
    return { hits, total, allHref: withQuery('/transactions', new URLSearchParams(filled)) };
  });
}
