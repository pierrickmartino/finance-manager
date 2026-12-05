---
status: accepted (supersedes ADR-0017's glass, tile glow and page glow)
---

# Containers are opaque; only floating layers let the page through

ADR-0017 made every container glass: a translucent fill that blurred the page, inside a luminous border. Analytics' tiles also had an inner glow from the ramp, and a fixed blue and violet glow lit the page behind everything. Together they read as a generic neon dashboard, and they work against what the app is for: a close, unhurried read of dense figures. Glass changes what a number sits on as the page scrolls, and a glow adds weight that carries no information. So containers become opaque. Cards, tiles, notices, the Period bar and the mobile drawer's panel take an opaque fill inside a hairline `rule` border, with no shadow and no glow. Translucency stays only where something really floats above the page and the page behind it still matters: the Bulk edit dock, popovers and menu panels, and a drawer's backdrop. The tile glow and the page glow go. ADR-0017's dark-only theme and its one cyan accent stand.

## Considered Options

- **Keep glass and drop only the glows.** Rejected: a translucent card still changes behind its figures as the page scrolls, and its blur traps fixed and stacked children. That made every glass container a special case (`Menu`'s solid panel, the pivot table's portal, hand-lifted z-indexes).
- **Opaque everywhere, floating layers included.** Rejected: the dock and popovers sit over the rows they act on. A little of the page showing through keeps that context, and a firmer edge and a shadow already set them apart.
- **Keep the tile glow so tiles stand out from working lists.** Rejected: Analytics' hierarchy comes from type, size and spacing, not from lighting one kind of box.

## Consequences

- `GLASS_CLASS` and the `glass-*` utility go. Containers take `SURFACE_CLASS`, an opaque `surface` fill in a 1px `rule` border. Notices use their tint colour as an opaque fill. The insight tile is opaque `insight`.
- Floating layers take `FLOATING_CLASS`: `surface` at `--float-opacity` with `--float-blur` behind it (the `floating-surface` utility), inside a `rule-strong` edge and paired with a shadow. The dock keeps its `accent/60` ring.
- `TILE_GLOW_CLASS`, the `tile-glow` utility and `--page-glow` go, and so does the card's small shadow. Containers are flat. Only floating layers cast a shadow.
- Under reduced transparency, or without `backdrop-filter`, the one global rule now turns only the floating layers opaque. AA is still measured against that opaque fallback.
- No container blurs anymore, so nothing inside one is held to it. `Menu` loses `isSolid`, and the Transactions toolbar's More filters panel floats like every other menu.
- `e2e/design-system.spec.ts` checks the reverse of before: tiles and cards are opaque, flat and edged in a hairline, and nothing glows. Only the floating layers open on a page blur anything, and no page glow is drawn. The "every tile of Analytics glows" check goes.
