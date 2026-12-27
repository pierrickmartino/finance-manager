import { groupRules, type RuleGroup, type RuleGroupBy, type RuleSummary } from './view';

/**
 * The geometry of the Rules flow (ADR-0051), in px down the page: where each Rule and each Payee
 * or Category it sets stands, and how thick the ribbon between them is. Pure.
 */

/** A row's height at least: for a mouse, and to touch (ADR-0034). */
export const ROW_HEIGHT = 32;
export const TOUCH_ROW_HEIGHT = 44;
const RULE_GAP = 4;
const TARGET_GAP = 14;
/** The thickest ribbon: the busiest Rule's. */
const MAX_RIBBON = 56;
/** The thinnest ribbon of a Rule that matches something; one that matches nothing is a hairline. */
const MIN_RIBBON = 2;
const HAIRLINE = 1;

export interface FlowRule extends RuleSummary {
  /** Transactions it matches now. */
  matchCount: number;
}

export interface PlacedRule<T extends FlowRule> {
  rule: T;
  top: number;
  height: number;
  /** The ribbon's thickness. */
  ribbon: number;
  /** Where the ribbon arrives. */
  targetTop: number;
}

export interface PlacedTarget<T extends FlowRule> {
  group: RuleGroup<T>;
  top: number;
  height: number;
  /** Its Rules' matches added up. */
  matches: number;
}

export interface FlowLayout<T extends FlowRule> {
  /** Grouped by target, in run order within each. */
  rules: PlacedRule<T>[];
  targets: PlacedTarget<T>[];
  height: number;
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const matchesOf = <T extends FlowRule>({ rules }: RuleGroup<T>) =>
  sum(rules.map((rule) => rule.matchCount));

/** Most matches first, the Rules that set none last; ties keep the A–Z order of `groupRules`. */
function byMatches<T extends FlowRule>(a: RuleGroup<T>, b: RuleGroup<T>): number {
  if (a.name === null || b.name === null) return Number(a.name === null) - Number(b.name === null);
  return matchesOf(b) - matchesOf(a);
}

/** One target and its Rules, from `start` down; the target is centred on its Rules. */
function placeGroup<T extends FlowRule>(
  group: RuleGroup<T>,
  start: number,
  ribbonOf: (rule: T) => number,
  rowHeight: number,
): { rules: PlacedRule<T>[]; target: PlacedTarget<T>; end: number } {
  const ribbons = group.rules.map(ribbonOf);
  const heights = ribbons.map((ribbon) => Math.max(rowHeight, ribbon));
  const span = sum(heights) + RULE_GAP * (heights.length - 1);
  const height = Math.max(rowHeight, sum(ribbons));
  const top = start + (span - height) / 2;
  const firstRibbon = top + (height - sum(ribbons)) / 2;
  return {
    target: { group, top, height, matches: matchesOf(group) },
    rules: group.rules.map((rule, i) => ({
      rule,
      top: start + sum(heights.slice(0, i)) + RULE_GAP * i,
      height: heights[i]!,
      ribbon: ribbons[i]!,
      targetTop: firstRibbon + sum(ribbons.slice(0, i)),
    })),
    end: start + span,
  };
}

/**
 * The Rules stacked by the Payee or the Category they set, so no two ribbons cross, each row at least
 * `rowHeight` tall.
 */
export function layOutFlow<T extends FlowRule>(
  rules: readonly T[],
  by: RuleGroupBy,
  rowHeight = ROW_HEIGHT,
): FlowLayout<T> {
  const busiest = Math.max(1, ...rules.map((rule) => rule.matchCount));
  const ribbonOf = ({ matchCount }: T) =>
    matchCount === 0 ? HAIRLINE : Math.max(MIN_RIBBON, (matchCount / busiest) * MAX_RIBBON);
  return groupRules(rules, by)
    .sort(byMatches)
    .reduce<FlowLayout<T>>(
      (layout, group) => {
        const start = layout.targets.length === 0 ? 0 : layout.height + TARGET_GAP;
        const placed = placeGroup(group, start, ribbonOf, rowHeight);
        return {
          rules: [...layout.rules, ...placed.rules],
          targets: [...layout.targets, placed.target],
          height: placed.end,
        };
      },
      { rules: [], targets: [], height: 0 },
    );
}

/** The ribbon as an SVG path, 100 wide (stretched to fit) and in px down. */
export function ribbonPath({
  top,
  height,
  ribbon,
  targetTop,
}: Omit<PlacedRule<FlowRule>, 'rule'>): string {
  const from = top + (height - ribbon) / 2;
  const to = targetTop;
  return `M0 ${from} C50 ${from} 50 ${to} 100 ${to} L100 ${to + ribbon} C50 ${to + ribbon} 50 ${from + ribbon} 0 ${from + ribbon} Z`;
}
