'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { addHref, type AddKind } from '@/lib/add-param';
import { Icon } from './app-shell/icon';
import { Button } from './ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

/** Marks the page's Add button, where focus goes back to as its Add drawer closes. */
export const ADD_BUTTON_ATTRIBUTE = 'data-add-button';

/** One kind of item the Add button creates, named in the glossary's terms. */
export interface AddChoice {
  kind: AddKind;
  /** The item's glossary name, as the button or its menu says it: "Bank", "Real Estate". */
  item: string;
}

interface AddButtonProps {
  /**
   * What the page creates. One choice: a link reading "Add <Item>" to its `?add=<kind>`. Several:
   * a button reading "Add" that opens a menu of them, each a link reading "Add <Item>" to its own
   * `?add=<kind>`.
   */
  choices: readonly [AddChoice, ...AddChoice[]];
}

/**
 * The Add button (ADR-0046): the page's one way to create its items, at the right of its title
 * row on every width (`TitleRow`'s `aside`; 44px on a touch screen), opening the Add drawer through `?add=<kind>` while
 * keeping the page's other query parameters. The view's primary action, with a "+".
 */
export function AddButton({ choices }: AddButtonProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const marker = { [ADD_BUTTON_ATTRIBUTE]: '' };

  if (choices.length === 1) {
    const [{ kind, item }] = choices;
    return (
      <Button asChild className="touch-target">
        <Link href={addHref(pathname, searchParams, kind)} scroll={false} {...marker}>
          <Icon name="plus" className="size-4" />
          Add {item}
        </Link>
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="touch-target" {...marker}>
          <Icon name="plus" className="size-4" />
          Add
          <Icon name="chevronDown" className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {choices.map(({ kind, item }) => (
          <DropdownMenuItem key={kind} asChild>
            <Link href={addHref(pathname, searchParams, kind)} scroll={false}>
              Add {item}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
