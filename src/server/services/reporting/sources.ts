/** The ways a Card's figures can be drawn. The table is the plain rows × columns. */
export const VISUALISATIONS = ['table', 'line', 'stacked_bar', 'donut', 'number'] as const;
export type Visualisation = (typeof VISUALISATIONS)[number];

/**
 * Where a Card's figures come from: a report query, or the Account balances in CHF today (a
 * stock, not a flow, so not an engine query).
 */
export const REPORT_SOURCES = ['query', 'account_balances'] as const;
export type ReportSource = (typeof REPORT_SOURCES)[number];
