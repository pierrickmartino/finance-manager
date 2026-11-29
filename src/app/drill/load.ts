import 'server-only';
import { getServiceContext } from '@/server/app-context';
import { listAccounts, type Account } from '@/server/services/accounts';
import { listCategoryGroups, type CategoryGroup } from '@/server/services/categories';
import { ServiceError } from '@/server/services/errors';
import { listPayees, type Payee } from '@/server/services/payees';
import {
  runReportQuery,
  type ReportTable,
  type ReportQueryInput,
} from '@/server/services/reporting';
import { listTags, type Tag } from '@/server/services/tags';

/** What a Drill-down's filters are named from. */
export interface FilterLists {
  accounts: Account[];
  groups: CategoryGroup[];
  payees: Payee[];
  tags: Tag[];
}

/** Runs the query behind a Drill-down, turning an invalid query into a message for the page. */
export async function loadReport(
  query: ReportQueryInput,
): Promise<{ report: ReportTable | null; error: string | null }> {
  try {
    return { report: await runReportQuery(await getServiceContext(), query), error: null };
  } catch (error: unknown) {
    if (error instanceof ServiceError) return { report: null, error: error.message };
    throw error;
  }
}

/** The Accounts, Categories, Payees and Tags a Drill-down's filter line names. */
export async function loadFilterLists(): Promise<FilterLists> {
  const ctx = await getServiceContext();
  const [accounts, groups, payees, tags] = await Promise.all([
    listAccounts(ctx),
    listCategoryGroups(ctx),
    listPayees(ctx),
    listTags(ctx),
  ]);
  return { accounts, groups, payees, tags };
}
