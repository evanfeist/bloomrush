// Plays many bot-only games with the engine and checks every game finishes with sane totals.
// Run: node app/test-autoplay.mjs [games]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('./engine.js');
const B = globalThis.Bloom;
const n = +(process.argv[2] || 200);
let total = 0, filled = 0, close = 0;
for (let k = 0; k < n; k++) {
  const players = [{ name: 'A' }, { name: 'B' }, ...(k % 3 === 0 ? [{ name: 'C' }] : [])];
  const g = B.autoplay({ seed: 5000 + k, players });
  if (!g.over) throw new Error('game ' + k + ' did not finish');
  // every tile is in the bag, a hand or a garden
  const onBoards = g.players.reduce((s, p) => s + p.board.flat().filter(x => x.sp).length, 0);
  const inHands = g.players.reduce((s, p) => s + p.hand.length, 0);
  if (onBoards + inHands + g.bag.length !== 120) throw new Error(`game ${k}: ${onBoards + inHands + g.bag.length} tiles, expected 120`);
  const weeds = g.players.reduce((s, p) => s + p.board.flat().filter(x => x.weed).length, 0);
  if (weeds + g.weeds !== 10) throw new Error(`game ${k}: ${weeds + g.weeds} weeds, expected 10`);
  g.players.forEach(p => { total += p.score; filled += p.board.flat().filter(x => x.sp).length; });
  const s = g.players.map(p => p.score).sort((a, b) => b - a); if ((s[0] - s[1]) / s[0] <= 0.1) close++;
}
console.log(`${n} games OK. Average score ${(total / (n * 2.33)).toFixed(1)}, close games ${(100 * close / n).toFixed(0)}%`);
