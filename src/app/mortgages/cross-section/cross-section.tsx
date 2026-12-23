'use client';

import { MotionConfig, useReducedMotion } from 'motion/react';
import { useSearchParams } from 'next/navigation';
import { useEffect, useEffectEvent, useState } from 'react';
import { PageFigures } from './page-figures';
import { openSectionOf, sectionHref, type Figures, type Section } from './sections';
import { SectionColumn } from './section-column';

const SPRING = { type: 'spring', stiffness: 260, damping: 32 } as const;
const STILL = { duration: 0 } as const;

interface CrossSectionProps {
  sections: readonly Section[];
  /** The household's figures, shown while no section is open. */
  totals: Figures;
  date: string;
}

/**
 * Every Real Estate as a section on one scale (GLOSSARY: Mortgages page, ADR-0054): its debt from
 * the ground up, a layer per Tranche, its Equity above. One opens in place into its Mortgages and
 * Tranches, and the figures turn to its own. The open one is in the URL (`?open=`), so it can be
 * linked to and the back button closes it, or finds it again from a Mortgage's page.
 */
export function CrossSection({ sections, totals, date }: CrossSectionProps) {
  const isReduced = useReducedMotion();
  const searchParams = useSearchParams();
  const [pointedId, setPointedId] = useState<string | null>(null);
  const open = openSectionOf(searchParams, sections);

  const go = (id: string | null) => {
    setPointedId(null);
    window.history.pushState(null, '', sectionHref(new URLSearchParams(searchParams), id));
  };
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    // A drawer or a menu over the page takes its own Escape.
    const isOverlaid = document.querySelector('dialog[open], [role="menu"]') !== null;
    if (event.key === 'Escape' && open && !event.defaultPrevented && !isOverlaid) go(null);
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, []);

  return (
    // Every movement below takes this transition, so reduced motion stills them all, sizes included.
    <MotionConfig reducedMotion="user" transition={isReduced ? STILL : SPRING}>
      <div className="flex flex-col gap-6">
        <PageFigures figures={open ?? totals} subject={open?.name ?? 'every Real Estate'} />
        <div className="flex h-[32rem] items-stretch gap-2 overflow-x-auto overflow-y-hidden border-b border-rule-strong sm:gap-4">
          {sections.map((section) => (
            <SectionColumn
              key={section.id}
              section={section}
              date={date}
              state={!open ? 'idle' : section === open ? 'open' : 'aside'}
              pointedId={pointedId}
              onPoint={setPointedId}
              onToggle={() => go(section === open ? null : section.id)}
            />
          ))}
        </div>
        <p className="text-xs text-muted">
          Every height is on one scale. The debt is stacked from the ground, a layer per Tranche,
          and what is above it is Equity. The dashed lines mark a Loan-to-value of ⅔ and 80%: above
          them it reads amber, then coral.
        </p>
      </div>
    </MotionConfig>
  );
}
