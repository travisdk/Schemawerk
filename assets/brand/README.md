# Schemawerks ikon og logo

| Fil               | Brug                                              |
| ----------------- | ------------------------------------------------- |
| `icon.svg`        | Fuld udgave, fra 48 pixel og op                   |
| `icon-simple.svg` | Forenklet, under 48 pixel                         |
| `icon-small.svg`  | Forenklet med tykkere streger, til 16 og 24 pixel |
| `logo-light.svg`  | Ikon og navn til lys baggrund (navnet `#17302e`)  |
| `logo-dark.svg`   | Ikon og navn til mørk baggrund (navnet `#fbfaf7`) |

Farver: baggrund `#1f6d68`, streger `#fbfaf7`. Tegnet ligger på et lærred på 100 × 100.

Navnet i logoet er sat med [Space Grotesk](space-grotesk/LICENSE.txt) (SIL OFL 1.1), «Schema» i vægt 700 og
«werk» i 400, og omsat til konturer, så skrifttypen ikke skal være installeret. Skrifttypen selv følger ikke med.
Konturerne ligger også i `packages/editor/src/brand-paths.ts`, som appen tegner fra; en test fejler, hvis de to
ikke stemmer overens.

Alle afledte ikonfiler (web og desktop) laves af `node scripts/brand-icons.mjs`; ret ikke i dem i hånden.
