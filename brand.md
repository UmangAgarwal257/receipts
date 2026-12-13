# Brand — Receipts

_Status: active · direction "The Counter" · Solana PnL you can verify_

## Idea

The page is a shop counter; anything with numbers arrives as thermal paper. Crypto Twitter says "show me the
receipts", so the product is literally receipts: printed, itemized, stamped when verified.

## Palette

| Name | Hex | Use |
|---|---|---|
| Counter cobalt | `#2340D8` | page background |
| Deep cobalt | `#1B33B5` | hover on the counter |
| Counter soft | `#CDD5FF` | secondary text on cobalt (5.2:1) |
| Thermal paper | `#F6F7F3` | receipts, tapes, toasts, menus, inputs |
| Print ink | `#1C1C24` | text on paper |
| Faded print | `#676A75` | secondary text on paper |
| Stamp red | `#D7261F` | the VERIFIED stamp, the one action that signs, losses on paper |
| Highlighter | `#F6E65A` | keyboard focus and hover on paper only |

No green anywhere. Gains are printed in ink with a "+", losses in red ("in the red").

## Type

* **Archivo**: interface text; condensed (wdth 72%) and heavy (800) for display (`.display`).
* **Courier Prime**: only what is printed on paper. All caps appears only on paper, as real receipts print it.
  Wallet addresses stay in their real case: base58 is case-sensitive.

## Rules

* One orchestrated moment: on the home page the receipt prints, then the stamp lands. Nothing else animates on load.
* No cards: content on the counter is plain type; content with numbers is a paper slip with perforated edges.
* Lists are itemized tape (label, dotted leader, amount), not tables of cards.
* Don't let the stamp cover the total.
* Copy is plain and specific; buttons say what happens ("Sign and mint my receipt").
