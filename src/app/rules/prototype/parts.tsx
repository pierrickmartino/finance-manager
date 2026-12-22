'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { GHOST_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/surface';
import type { PartKind, ProtoPart, ProtoRule } from './model';

/** PROTOTYPE: the few pieces the variants share. */

const TONES: Record<PartKind, string> = {
  payee: 'bg-info-tint text-info',
  category: 'bg-positive-tint text-positive',
  tag: 'bg-sunken text-ink-soft',
};
const KIND_LABELS: Record<PartKind, string> = { payee: 'Payee', category: 'Category', tag: 'Tag' };

export function PartChip({ part, isLost = false }: { part: ProtoPart; isLost?: boolean }) {
  return (
    <span
      title={`${KIND_LABELS[part.kind]}: ${part.name}`}
      className={`inline-block max-w-full truncate rounded-md px-2 py-0.5 text-xs font-medium ${isLost ? 'bg-sunken text-muted line-through' : TONES[part.kind]}`}
    >
      <span className="sr-only">{KIND_LABELS[part.kind]}: </span>
      {part.name}
    </span>
  );
}

interface SwitchProps {
  isOn: boolean;
  label: string;
  onToggle: () => void;
}

export function Switch({ isOn, label, onToggle }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label={label}
      onClick={onToggle}
      className={`touch-target relative flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition-colors ${isOn ? 'justify-end bg-accent-ink' : 'justify-start bg-rule-strong'}`}
    >
      <motion.span layout className="size-4 rounded-full bg-paper" />
    </button>
  );
}

export function RuleLinks({ rule }: { rule: ProtoRule }) {
  return (
    <>
      <Link href={`/rules/${rule.id}`} className={SECONDARY_BUTTON_CLASS}>
        Edit Rule
      </Link>
      <Link href={`/rules/apply?ruleId=${rule.id}`} className={GHOST_BUTTON_CLASS}>
        Apply to existing…
      </Link>
    </>
  );
}
