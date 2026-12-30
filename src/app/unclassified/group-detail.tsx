import { Fact, Facts } from '@/components/facts';
import { CARD_CLASS, SECTION_TITLE_CLASS } from '@/components/surface';
import type { Formatter } from '@/lib/format';
import { getServiceContext } from '@/server/app-context';
import { listCategoryGroups } from '@/server/services/categories';
import { listPayees } from '@/server/services/payees';
import { listTags } from '@/server/services/tags';
import { listUnclassifiedGroupTransactions } from '@/server/services/transactions/unclassified';
import { GroupTransactions } from './group-transactions';
import { groupFacts } from './view';

interface GroupDetailProps {
  groupKey: string;
  fmt: Formatter;
  /** The next group, for "Apply and go to next group"; null for the last one. */
  nextHref: string | null;
}

/** The detail pane: the selected group's key facts, its Transactions and the Bulk edit dock. */
export async function GroupDetail({ groupKey, fmt, nextHref }: GroupDetailProps) {
  const ctx = await getServiceContext();
  const [members, categoryGroups, payees, tags] = await Promise.all([
    listUnclassifiedGroupTransactions(ctx, groupKey),
    listCategoryGroups(ctx),
    listPayees(ctx),
    listTags(ctx),
  ]);
  const description = members.transactions[0]?.rawDescription || groupKey || '(no description)';

  return (
    <article
      aria-label={`Group ${description}`}
      className={`${CARD_CLASS} flex flex-col gap-6 p-4`}
    >
      {members.total > 0 && <GroupHeader description={description} members={members} fmt={fmt} />}
      {/* Rendered for an emptied group too, so the dock keeps the last edit's result. */}
      <GroupTransactions
        groupKey={groupKey}
        description={description}
        transactions={members.transactions}
        groupCount={members.total}
        nextHref={nextHref}
        lists={{ groups: categoryGroups, payeeNames: payees.map((payee) => payee.name), tags }}
      />
    </article>
  );
}

interface GroupHeaderProps {
  description: string;
  members: Awaited<ReturnType<typeof listUnclassifiedGroupTransactions>>;
  fmt: Formatter;
}

function GroupHeader({ description, members, fmt }: GroupHeaderProps) {
  const isPartial = members.total > members.transactions.length;
  const facts = groupFacts(members.transactions);
  const dates = [facts.firstDate, facts.lastDate]
    .filter((date): date is string => date !== undefined)
    .map((date) => fmt.date(date));
  const total = facts.totals
    .map(({ currency, amountMinor }) => fmt.amount(amountMinor, { currency }))
    .join(' + ');

  return (
    <header className="flex flex-col gap-3">
      <h2 className={`${SECTION_TITLE_CLASS} break-words`}>{description}</h2>
      <Facts>
        <Fact label="Transactions">{members.total}</Fact>
        <Fact label={isPartial ? 'Total of those shown' : 'Total'}>{total}</Fact>
        <Fact label="Dates">{dates[0] === dates[1] ? dates[0] : dates.join(' – ')}</Fact>
        {facts.counterparties.length > 0 && (
          <Fact label="Counterparties" title={facts.counterparties.join(', ')}>
            {facts.counterparties.slice(0, 2).join(', ')}
          </Fact>
        )}
      </Facts>
      {isPartial && (
        <p className="text-sm text-muted">
          Showing the {members.transactions.length} newest of {members.total}. Tick them all to
          select the whole group.
        </p>
      )}
    </header>
  );
}
