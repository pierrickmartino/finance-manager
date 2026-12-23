# PROTOTYPE: throwaway, do not merge

Three variants of the Accounts page, switchable via `?variant=`, on the existing `/accounts` route.

- **A, Playhead**: organised by time. "What did I hold then, and what moved since?"
- **B, Balance sheet**: organised by proportion. "What is it all made of?"
- **C, Statement**: organised for comparison. "Which Accounts moved, side by side?"

No `variant` shows the page as it is today. Read-only, and off in production builds. Remove this
folder, `src/components/prototype-switcher.tsx` and the marked block in `../page.tsx` when done.
