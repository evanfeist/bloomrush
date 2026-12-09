# Bloom Rush

*Cultivate beauty, sow a little chaos.*

A garden-building board game for 2–6 players (best at 2–4), ages 10+, about 30–45 minutes. Over 8 Seasons you plant flowers where the dice allow, let Seedlings bloom into scoring patterns, and fight off the weeds your rivals plant and spread.

## Play in the browser
Open `docs/index.html`, or the GitHub Pages site once Pages is set to serve `/docs` from `main`. You play against 1–3 bots under the full Rules v3, with a First Garden option for new players.

## Repo layout
| Folder | Contents |
| --- | --- |
| `app/` | Web app source: `engine.js` (rules and bots), `ui.js`, `page.html` |
| `docs/` | The built page (`node app/build.mjs`) |
| `sim/` | Python simulator used to balance v3 |
| `legacy-v1/` | The original v1 TypeScript app and online-play server, kept for reference |

## Build and test
```
node app/build.mjs           # writes docs/index.html
node app/test-autoplay.mjs   # bot games: all finish, all tiles accounted for
```

The full rules are in `CLAUDE.md`.
