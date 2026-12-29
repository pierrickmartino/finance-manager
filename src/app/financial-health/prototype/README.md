# PROTOTYPE: throwaway, never merge

Question: what should Financial health look like?

Three variants of the page on the existing `/financial-health` route, switchable via `?variant=`:

- `today`: the page as it is, to compare with (also without the parameter).
- `A` Register: every indicator in one table, the selected one worked out beside it.
- `B` Findings: the rules' findings lead, each beside its evidence; the figures are an appendix.
- `C` Two beams: the figures hang on what they are part of: Income split, then gross assets split.

Run `pnpm dev`, open `/financial-health?variant=A`, flip with the bar or the left and right arrow keys.
Read-only, development only. Not tested, not checked for accessibility.
