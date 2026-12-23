import 'server-only';
import { getCurrentSession, getServiceContext } from '@/server/app-context';
import type { ServiceContext } from '@/server/services/context';
import { ServiceError } from '@/server/services/errors';

/** The search routes' shared frame: signed in only, never cached, a bad query a 400. */
export async function respondToSearch(
  read: (ctx: ServiceContext) => Promise<unknown>,
): Promise<Response> {
  if (!(await getCurrentSession())) {
    return Response.json({ error: 'Not signed in' }, { status: 401 });
  }
  try {
    const found = await read(await getServiceContext());
    return Response.json(found, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: unknown) {
    if (error instanceof ServiceError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }
}
