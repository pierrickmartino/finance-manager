import type { NextRequest } from 'next/server';
import { previewItem } from '@/server/services/search';
import { respondToSearch } from '../respond';

/** `GET /api/search/preview?kind=&id=`: an item's newest Transactions. Signed in only. */
export async function GET(request: NextRequest): Promise<Response> {
  const params = request.nextUrl.searchParams;
  return respondToSearch((ctx) =>
    previewItem(ctx, { kind: params.get('kind') ?? '', id: params.get('id') ?? '' }),
  );
}
