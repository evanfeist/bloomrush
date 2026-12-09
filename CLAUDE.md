# Bloom Rush

Evan's garden-building board game for 2–6 players (best at 2–4), and a web app to play it against bots. Physical play must stay Shabbat-friendly: no writing, stickers or app needed at the table, only tiles, standard dice, cards, tokens and a score track.

The rules below are Rules v3 (December 2026). Treat every rule as decided: ask Evan before changing any of them. The rulebook is the source of truth if this file and it ever disagree: https://claude.ai/artifact/87K7aWqfpytFMe5okF7A2i

## Board and pieces
- 6×6 Garden Board per player. Ponds (can't be planted) at row 2 col 3, row 2 col 5, row 5 col 2, row 5 col 5. Bee cells at row 1 col 2, row 3 col 6, row 6 col 3, row 6 col 6. A mirror line between columns 3 and 4.
- 120 two-sided Flower tiles (30 each of Rose, Lily, Daisy, Fern): Seedling side, Bloom side. 10 shared Weeds. 30 Seed tokens. 7 Water Event cards, 8 Goal cards (3 used per game).
- Five standard dice with a chart on every board. Color dice: 1 Rose, 2 Lily, 3 Daisy, 4 Fern, 5–6 Wild. Zone die: 1 Diagonal, 2 Edge, 3 Center, 4–6 Free. Plus a Row die and a Column die.
- Setup: 5 tiles and 3 Seeds each; Pattern Tracker cubes on 0; highest die roll starts.

## A Season (8 in all)
1. Start Player rolls 2 Color dice, Row, Column and Zone; everyone uses that roll all Season. The player in last place may turn the Zone die to any face (nobody in Season 1).
2. Clockwise, one action per turn until everyone has passed.
3. Bloom: every Seedling flips to Bloom; score new patterns and Goals.
4. Weeds spread: each Weed grows into one empty cell beside it (the player to that garden's left picks); none if the supply is out.
5. Water Event: turn over the top card.
6. Refill to 5: roll a die, draw that many, keep 1, put the rest back; draw the others blind.
7. Pass the Start Player left.
After Season 8, skip steps 4–7.

## Legal planting
- A flower matching either Color die (Wild = any), on an empty cell that is in the rolled Row **or** Column **and** inside the Zone.
- Never on a Pond, Weed, Flooded cell or another flower.

## Actions
| Action | Seeds | Effect |
|---|---|---|
| Plant | 0 | Matching flower on a legal cell |
| Trowel | 2 | Matching flower on any empty cell |
| Weed | 1 | Weed on an empty legal cell of a rival's garden |
| Shovel | 1 | Remove your Weed (to supply), a Flooded cell, or your own flower (to bag) |
| Steal | 2 | Take a rival's flower matching a Color die; plant it on your legal cell |
| Swap | 3 | Trade a flower with a rival; both spots in the Row/Column and Zone |
| Pass | – | Out until next Season |
Stolen and swapped flowers land Seedling side up.

## Seedlings and scoring
- Flowers are planted Seedling side up and bloom at the end of the Season. A flower sharing an edge with a Pond blooms at once and scores 1.
- Only Blooms make patterns: Line (3+ of one flower in a row/column) 3; Cluster (4+ of one flower joined) 4; Mirror (2+ joined flowers matching their reflection across the center line) 5; Pollinator Path (5+ joined flowers touching 2 Bee cells) 6. Each also gives +1 Seed.
- Pattern Tracker: one cube per pattern type = how many scored. Score only when the garden shows more than the cube; it never goes down.
- Goals: first to complete with Blooms scores 5, second 2. Hedgerow (full row), Trellis (full column), Four Corners, Specialist (8 of one flower), Beekeeper (all 4 Bee cells), Waterside (a Bloom beside each Pond), Bouquet (3 of each flower), Centerpiece (all 4 flowers in the center 4).

## Water Events (one after each of Seasons 1–7, all 7 per game)
Bonus Bloom (plant 1 anywhere, Bloom side up) · Rain Boost (most flowers touching Ponds incl. diagonally: 5/3/1, ties share) · Flood (left player picks a Pond; its empty neighbours are blocked until the end of next Season) · Spring Shower (draw 2) · Bee Swarm (+2 per flower on a Bee cell) · Gust (pass a tile of your choice left) · Calm.

## Game end
After Season 8: +2 per Cluster, +1 per leftover Seed. Tie: largest Cluster, then fewest empty cells.
Variants: First Garden (no Goals, Steal or Swap); Short Season (6 Seasons, remove Calm and Gust).

## This repo
- `app/` — the v3 web app: `engine.js` (rules and bots, no DOM), `ui.js`, `page.html`. `node app/build.mjs` writes `docs/index.html`, which GitHub Pages serves from `main`.
- `sim/` — the Python balance simulator (see `sim/README.md`). Retune with it before any rules change.
- `legacy-v1/` — the old v1 TypeScript app and its online-play server. Its rules are out of date; don't build on it without asking Evan.

## App differences from the table
- When the human player would choose where a Weed spreads or which Pond floods, the app picks for them.

## Testing
- `node app/test-autoplay.mjs 300`: every game finishes with all 120 tiles and 10 Weeds accounted for.
- Then play a full game in a headless browser (Playwright) clicking through the page: no errors.
- Check the layout at about 390 px wide.
- One commit per change, with a clear message.

## Related documents (claude.ai)
- Rules v3: https://claude.ai/artifact/87K7aWqfpytFMe5okF7A2i
- Rule sheet (2 pages, print): https://claude.ai/artifact/8HekA9wBHXJp7bADMoukzD
- Playable app: https://claude.ai/artifact/Uz613yLJuZhJFDe6D7Bcpy
