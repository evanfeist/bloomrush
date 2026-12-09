# Bloom Rush simulator

Python bot-vs-bot simulator used to balance Rules v3 (December 2026). No dependencies beyond Python 3.

| File | What it adds |
| --- | --- |
| `bloom.py` | Core v1 rules with switches for each fix (flood timing, Zone faces, Trowel, token value), plus the `Smart`, `Novice` and `Casual` bots |
| `ext.py` | Goal cards, last place sets the Zone, scoring as you plant, seed market, row/column bonus; `Smart2` / `Novice2` bots |
| `ideas.py` | `test()`: skill (Smart vs Novice), average score, close games, comebacks |
| `water.py` | The Water Event deck in place of the fixed Water Track |
| `grow.py` | Seedlings and Blooms, spreading Weeds, roll-and-pick refill. `V['all three (pick once/Season)']` is v3 |

Run `python3 grow.py` to compare v3 with its parts (about 5 minutes on 2 cores).

v3 results (2 players): average score about 59, gardens 70% full, 21% of games won by under 10%, strong bot beats beginner bot about 95%.

The web app's engine (`app/engine.js`) is a separate JavaScript port of these rules; `node app/test-autoplay.mjs` checks it.
