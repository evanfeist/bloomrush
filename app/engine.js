/* Bloom Rush v3 engine. Pure game state + rules + bots. No DOM. */
(function (root) {
'use strict';
const SPECIES = ['Rose', 'Lily', 'Daisy', 'Fern'];
const PONDS = [[1, 2], [1, 4], [4, 1], [4, 4]];            // zero-based (row, col)
const BEES = [[0, 1], [2, 5], [5, 2], [5, 5]];
const ZONES = { 1: 'Diagonal', 2: 'Edge', 3: 'Center', 4: 'Free', 5: 'Free', 6: 'Free' };
const COLORS = { 1: 'Rose', 2: 'Lily', 3: 'Daisy', 4: 'Fern', 5: 'Wild', 6: 'Wild' };
const VAL = { line: 3, cluster: 4, mirror: 5, poll: 6 };
const EVENTS = ['Bonus Bloom', 'Rain Boost', 'Flood', 'Spring Shower', 'Bee Swarm', 'Gust', 'Calm'];
const GOALS = {
  Hedgerow: 'Fill any one row with Blooms', Trellis: 'Fill any one column with Blooms',
  'Four Corners': 'Blooms in all 4 corners', Specialist: '8 Blooms of one flower',
  Beekeeper: 'Blooms on all 4 Bee cells', Waterside: 'A Bloom beside each of the 4 Ponds',
  Bouquet: '3 Blooms of each flower', Centerpiece: 'All 4 flowers in the center 4 cells'
};
const COST = { trowel: 2, weed: 1, shovel: 1, steal: 2, swap: 3 };
const ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const isPond = (r, c) => PONDS.some(p => p[0] === r && p[1] === c);
const isBee = (r, c) => BEES.some(p => p[0] === r && p[1] === c);
const inB = (r, c) => r >= 0 && r < 6 && c >= 0 && c < 6;
const nearPond = (r, c) => ORTH.some(([a, b]) => isPond(r + a, c + b));

function makeRng(seed) {
  if (seed == null) return Math.random;
  let t = seed >>> 0;
  return () => { t += 0x6D2B79F5; let x = Math.imul(t ^ t >>> 15, 1 | t); x ^= x + Math.imul(x ^ x >>> 7, 61 | x); return ((x ^ x >>> 14) >>> 0) / 4294967296; };
}
const d6 = g => 1 + Math.floor(g.rng() * 6);
function shuffle(a, rng) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function newBoard() { return Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => ({ sp: null, bloom: false, weed: false, flood: false }))); }
const empty = (b, r, c) => inB(r, c) && !isPond(r, c) && !b[r][c].sp && !b[r][c].weed && !b[r][c].flood;

// ------------------------------------------------------------------ patterns
function patterns(b, bloomOnly) {
  const get = (r, c) => { const x = b[r][c]; return x.sp && (!bloomOnly || x.bloom) ? x.sp : null; };
  let line = 0;
  for (let i = 0; i < 6; i++) for (const axis of [0, 1]) {
    let run = 0, cur = null;
    for (let k = 0; k <= 6; k++) {
      const s = k < 6 ? (axis ? get(k, i) : get(i, k)) : null;
      if (s && s === cur) run++; else { if (cur && run >= 3) line++; cur = s; run = s ? 1 : 0; }
    }
  }
  const comps = same => {
    const seen = new Set(), out = [];
    for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
      const s = get(r, c); if (!s || seen.has(r * 6 + c)) continue;
      const st = [[r, c]], comp = []; seen.add(r * 6 + c);
      while (st.length) {
        const [x, y] = st.pop(); comp.push([x, y]);
        for (const [a, d] of ORTH) { const u = x + a, v = y + d; if (inB(u, v) && !seen.has(u * 6 + v)) { const t = get(u, v); if (t && (!same || t === s)) { seen.add(u * 6 + v); st.push([u, v]); } } }
      }
      out.push(comp);
    }
    return out;
  };
  const cluster = comps(true).filter(c => c.length >= 4).length;
  let mirror = 0, poll = 0;
  for (const comp of comps(false)) {
    const set = new Set(comp.map(([r, c]) => r * 6 + c));
    if (comp.length >= 2 && comp.every(([r, c]) => set.has(r * 6 + (5 - c)) && get(r, 5 - c) === get(r, c))) mirror++;
    if (comp.length >= 5 && comp.filter(([r, c]) => isBee(r, c)).length >= 2) poll++;
  }
  return { line, cluster, mirror, poll };
}
const patValue = p => p.line * 3 + p.cluster * 4 + p.mirror * 5 + p.poll * 6;
function pondCount(b) { let n = 0; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (b[r][c].sp && nearPond(r, c)) n++; return n; }

const goalCheck = {
  Hedgerow: b => [0, 1, 2, 3, 4, 5].some(r => b[r].every(x => x.sp && x.bloom)),
  Trellis: b => [0, 1, 2, 3, 4, 5].some(c => b.every(row => row[c].sp && row[c].bloom)),
  'Four Corners': b => [[0, 0], [0, 5], [5, 0], [5, 5]].every(([r, c]) => b[r][c].sp && b[r][c].bloom),
  Specialist: b => SPECIES.some(s => b.flat().filter(x => x.sp === s && x.bloom).length >= 8),
  Beekeeper: b => BEES.every(([r, c]) => b[r][c].sp && b[r][c].bloom),
  Waterside: b => PONDS.every(([r, c]) => ORTH.some(([a, d]) => inB(r + a, c + d) && b[r + a][c + d].sp && b[r + a][c + d].bloom)),
  Bouquet: b => SPECIES.every(s => b.flat().filter(x => x.sp === s && x.bloom).length >= 3),
  Centerpiece: b => new Set([[2, 2], [2, 3], [3, 2], [3, 3]].map(([r, c]) => b[r][c].bloom ? b[r][c].sp : null).filter(Boolean)).size === 4
};

// ------------------------------------------------------------------ game
function newGame(opts) {
  const g = {
    rng: makeRng(opts.seed), season: 1, start: 0, cur: 0, phase: 'roll', weeds: 10, roll: null, log: [],
    variant: opts.variant || 'standard', over: false
  };
  g.bag = shuffle([].concat(...SPECIES.map(s => Array(30).fill(s))), g.rng);
  g.events = shuffle(EVENTS.slice(), g.rng);
  g.goals = g.variant === 'first' ? [] : shuffle(Object.keys(GOALS), g.rng).slice(0, 3).map(n => ({ name: n, claims: [] }));
  g.players = opts.players.map((p, i) => ({
    i, name: p.name, human: !!p.human, board: newBoard(), hand: g.bag.splice(-5), seeds: 3, score: 0,
    tracker: { line: 0, cluster: 0, mirror: 0, poll: 0 }, passed: false, log: {}
  }));
  return g;
}
const YOU_V = { scores: 'score', plants: 'plant', uses: 'use', passes: 'pass', rolls: 'roll', steals: 'steal', swaps: 'swap', shovels: 'shovel', clears: 'clear', digs: 'dig', gets: 'get', sets: 'set', wins: 'win' };
const say = (g, s) => { s = s.replace(/\bYou( \(last place\))? (\w+)/g, (m, lp, v) => 'You' + (lp || '') + ' ' + (YOU_V[v] || v)); g.log.push(s); if (g.log.length > 200) g.log.shift(); };
const P = g => g.players[g.cur];

function rollDice(g) {
  g.roll = { c1: d6(g), c2: d6(g), row: d6(g), col: d6(g), zone: d6(g) };
  for (const p of g.players) p.passed = false;
  g.cur = g.start;
  say(g, `Season ${g.season}: ${g.players[g.start].name} rolls ${rollText(g.roll)}.`);
  return g.roll;
}
function rollText(r) { return `${COLORS[r.c1]} / ${COLORS[r.c2]}, Row ${r.row}, Column ${r.col}, ${ZONES[r.zone]}`; }
function lastPlace(g) {
  const sc = g.players.map(p => p.score); const lo = Math.min(...sc);
  if (sc.every(s => s === lo)) return null;
  const n = g.players.length;
  for (let k = 1; k <= n; k++) { const p = g.players[(g.start + k) % n]; if (p.score === lo) return p; }
  return null;
}
function setZone(g, face) { g.roll.zone = face; say(g, `${lastPlace(g).name} (last place) sets the Zone to ${ZONES[face]}.`); }

const zoneOk = (z, r, c) => {
  const n = ZONES[z];
  if (n === 'Diagonal') return r === c || r + c === 5;
  if (n === 'Edge') return r === 0 || r === 5 || c === 0 || c === 5;
  if (n === 'Center') return r >= 1 && r <= 4 && c >= 1 && c <= 4;
  return true;
};
const spotOk = (g, r, c) => (r === g.roll.row - 1 || c === g.roll.col - 1) && zoneOk(g.roll.zone, r, c);
const legal = (g, b, r, c) => empty(b, r, c) && spotOk(g, r, c);
function colorOk(g, sp) { const a = COLORS[g.roll.c1], b = COLORS[g.roll.c2]; return a === 'Wild' || b === 'Wild' || sp === a || sp === b; }
function legalCells(g, b) { const o = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (legal(g, b, r, c)) o.push([r, c]); return o; }
function emptyCells(b) { const o = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (empty(b, r, c)) o.push([r, c]); return o; }

// ------------------------------------------------------------------ scoring
function addPts(g, p, n, why) { if (!n) return; p.score += n; p.log[why] = (p.log[why] || 0) + n; }
function scoreNew(g, p) {
  const pat = patterns(p.board, true); const msgs = [];
  for (const k of ['line', 'cluster', 'mirror', 'poll']) {
    const d = pat[k] - p.tracker[k];
    if (d > 0) { addPts(g, p, d * VAL[k], k); p.seeds += d; p.tracker[k] = pat[k]; msgs.push(`${d} ${({ line: 'Line', cluster: 'Cluster', mirror: 'Mirror', poll: 'Pollinator Path' })[k]}${d > 1 ? 's' : ''} (+${d * VAL[k]}, +${d} Seed)`); }
  }
  for (const gl of g.goals) {
    if (gl.claims.includes(p.i) || gl.claims.length >= 2) continue;
    if (goalCheck[gl.name](p.board)) { const pts = gl.claims.length === 0 ? 5 : 2; gl.claims.push(p.i); addPts(g, p, pts, 'goals'); msgs.push(`Goal ${gl.name} (+${pts})`); }
  }
  if (msgs.length) say(g, `${p.name} scores ${msgs.join(', ')}.`);
}
function placeFlower(g, p, sp, r, c, viaBloom) {
  const x = p.board[r][c]; x.sp = sp; x.bloom = !!viaBloom || nearPond(r, c);
  if (nearPond(r, c)) addPts(g, p, 1, 'pond');
  if (x.bloom) scoreNew(g, p);
}

// ------------------------------------------------------------------ actions
// a = {type:'plant'|'trowel', sp, r, c} | {type:'weed', o, r, c} | {type:'shovel', r, c} | {type:'steal', o, fr, fc, r, c}
//   | {type:'swap', o, mr, mc, tr, tc} | {type:'pass'}
function canDo(g, p, a) {
  const b = p.board;
  switch (a.type) {
    case 'pass': return true;
    case 'plant': return p.hand.includes(a.sp) && colorOk(g, a.sp) && legal(g, b, a.r, a.c);
    case 'trowel': return p.seeds >= 2 && p.hand.includes(a.sp) && colorOk(g, a.sp) && empty(b, a.r, a.c);
    case 'weed': { const o = g.players[a.o]; return o !== p && p.seeds >= 1 && g.weeds > 0 && legal(g, o.board, a.r, a.c); }
    case 'shovel': { const x = b[a.r][a.c]; return p.seeds >= 1 && (x.weed || x.flood || !!x.sp); }
    case 'steal': {
      if (g.variant === 'first') return false;
      const o = g.players[a.o]; const x = o.board[a.fr][a.fc];
      return o !== p && p.seeds >= 2 && !!x.sp && colorOk(g, x.sp) && legal(g, b, a.r, a.c);
    }
    case 'swap': {
      if (g.variant === 'first') return false;
      const o = g.players[a.o]; const m = b[a.mr][a.mc], t = o.board[a.tr][a.tc];
      return o !== p && p.seeds >= 3 && !!m.sp && !!t.sp && spotOk(g, a.mr, a.mc) && spotOk(g, a.tr, a.tc);
    }
  }
  return false;
}
function act(g, a) {
  const p = P(g);
  if (!canDo(g, p, a)) return false;
  const b = p.board;
  switch (a.type) {
    case 'pass': p.passed = true; say(g, `${p.name} passes.`); break;
    case 'plant': case 'trowel':
      p.hand.splice(p.hand.indexOf(a.sp), 1);
      if (a.type === 'trowel') p.seeds -= 2;
      say(g, `${p.name} ${a.type === 'trowel' ? 'uses a Trowel to plant' : 'plants'} a ${a.sp} at row ${a.r + 1}, column ${a.c + 1}${nearPond(a.r, a.c) ? ' by a Pond (+1)' : ''}.`);
      placeFlower(g, p, a.sp, a.r, a.c); break;
    case 'weed': { const o = g.players[a.o]; o.board[a.r][a.c].weed = true; g.weeds--; p.seeds -= 1; say(g, `${p.name} plants a Weed in ${o.name}'s garden.`); break; }
    case 'shovel': {
      const x = b[a.r][a.c]; p.seeds -= 1;
      if (x.weed) { x.weed = false; g.weeds++; say(g, `${p.name} shovels out a Weed.`); }
      else if (x.flood) { x.flood = false; say(g, `${p.name} clears a Flooded cell.`); }
      else { g.bag.push(x.sp); shuffle(g.bag, g.rng); x.sp = null; x.bloom = false; say(g, `${p.name} digs up a flower.`); }
      break;
    }
    case 'steal': {
      const o = g.players[a.o]; const x = o.board[a.fr][a.fc]; const sp = x.sp; x.sp = null; x.bloom = false; p.seeds -= 2;
      say(g, `${p.name} steals a ${sp} from ${o.name}.`); placeFlower(g, p, sp, a.r, a.c); break;
    }
    case 'swap': {
      const o = g.players[a.o]; const m = b[a.mr][a.mc], t = o.board[a.tr][a.tc]; [m.sp, t.sp] = [t.sp, m.sp];
      m.bloom = nearPond(a.mr, a.mc); t.bloom = nearPond(a.tr, a.tc); p.seeds -= 3;
      say(g, `${p.name} swaps a ${t.sp} for ${o.name}'s ${m.sp}.`);
      if (m.bloom) scoreNew(g, p); if (t.bloom) scoreNew(g, o); break;
    }
  }
  return true;
}
function nextTurn(g) {
  if (g.players.every(p => p.passed)) return 'seasonEnd';
  const n = g.players.length;
  do { g.cur = (g.cur + 1) % n; } while (g.players[g.cur].passed);
  return 'turn';
}

// ------------------------------------------------------------------ end of season
function bloomAll(g) {
  for (const p of g.players) for (const row of p.board) for (const x of row) if (x.sp) x.bloom = true;
  for (const p of g.players) scoreNew(g, p);
  for (const p of g.players) for (const row of p.board) for (const x of row) x.flood = x.flood && x.floodUntil > g.season ? x.flood : false;
}
function spreadWeeds(g) {
  const n = g.players.length;
  for (const p of g.players) {
    const chooser = g.players[(p.i + 1) % n];
    const ws = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (p.board[r][c].weed) ws.push([r, c]);
    let grew = 0;
    for (const [r, c] of ws) {
      if (g.weeds <= 0) break;
      const nb = ORTH.map(([a, d]) => [r + a, c + d]).filter(([u, v]) => empty(p.board, u, v));
      if (!nb.length) continue;
      const [u, v] = chooser.human ? nb[Math.floor(g.rng() * nb.length)] : botWeedSpot(g, p, nb);
      p.board[u][v].weed = true; g.weeds--; grew++;
    }
    if (grew) say(g, `${grew} Weed${grew > 1 ? 's' : ''} spread in ${p.name}'s garden.`);
  }
}
function drawEvent(g) {
  const ev = g.events.pop(); g.lastEvent = ev; say(g, `Water Event: ${ev}.`); return ev;
}
function resolveEvent(g, ev, choices) {
  const n = g.players.length;
  if (ev === 'Bonus Bloom') {
    for (const p of g.players) {
      if (!p.hand.length) continue;
      const pick = (choices && choices[p.i]) || botBonusBloom(g, p);
      if (!pick) continue;
      p.hand.splice(p.hand.indexOf(pick.sp), 1);
      placeFlower(g, p, pick.sp, pick.r, pick.c, true);
      say(g, `${p.name} plants a bonus ${pick.sp}.`);
    }
  } else if (ev === 'Rain Boost') {
    const touch = p => { let k = 0; for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (p.board[r][c].sp) { let t = false; for (let a = -1; a <= 1; a++) for (let d = -1; d <= 1; d++) if ((a || d) && isPond(r + a, c + d)) t = true; if (t) k++; } return k; };
    const vals = [...new Set(g.players.map(touch))].sort((a, b) => b - a); const award = [5, 3, 1];
    for (const p of g.players) { const pl = vals.indexOf(touch(p)); if (pl < 3) { addPts(g, p, award[pl], 'rain'); say(g, `${p.name} gets ${award[pl]} from Rain Boost.`); } }
  } else if (ev === 'Flood') {
    for (const p of g.players) {
      let best = null, bn = -1;
      for (const [r, c] of PONDS) { const k = ORTH.filter(([a, d]) => empty(p.board, r + a, c + d)).length; if (k > bn) { bn = k; best = [r, c]; } }
      for (const [a, d] of ORTH) { const u = best[0] + a, v = best[1] + d; if (empty(p.board, u, v)) { p.board[u][v].flood = true; p.board[u][v].floodUntil = g.season + 1; } }
    }
    say(g, 'Floods block cells beside one Pond in every garden until the end of next Season.');
  } else if (ev === 'Spring Shower') {
    for (const p of g.players) p.hand.push(...g.bag.splice(-2));
  } else if (ev === 'Bee Swarm') {
    for (const p of g.players) { const k = BEES.filter(([r, c]) => p.board[r][c].sp).length; if (k) { addPts(g, p, 2 * k, 'swarm'); say(g, `${p.name} scores ${2 * k} from the Bee Swarm.`); } }
  } else if (ev === 'Gust') {
    const passed = g.players.map(p => { if (!p.hand.length) return null; const sp = (choices && choices[p.i]) || botGustTile(g, p); p.hand.splice(p.hand.indexOf(sp), 1); return sp; });
    g.players.forEach((p, i) => { const t = passed[(i - 1 + n) % n]; if (t) p.hand.push(t); });
    say(g, 'Gust: everyone passes a tile to the left.');
  }
}
// refill: returns the look-tiles for roll-and-pick; caller picks; finishRefill draws the rest
function refillLook(g, p) {
  if (p.hand.length >= 5 || !g.bag.length) return null;
  const k = Math.min(d6(g), g.bag.length);
  return { roll: k, tiles: g.bag.splice(-k) };
}
function refillPick(g, p, look, sp) {
  const i = look.tiles.indexOf(sp); look.tiles.splice(i, 1); p.hand.push(sp);
  g.bag.push(...look.tiles); shuffle(g.bag, g.rng);
  while (p.hand.length < 5 && g.bag.length) p.hand.push(g.bag.pop());
}
function advance(g) {
  g.start = (g.start + 1) % g.players.length; g.season++;
}
function finalScore(g) {
  for (const p of g.players) {
    const h = patterns(p.board, true).cluster * 2; addPts(g, p, h, 'harvest');
    addPts(g, p, p.seeds, 'seeds');
    say(g, `${p.name}: Harvest +${h}, leftover Seeds +${p.seeds}. Final score ${p.score}.`);
  }
  g.over = true;
  const best = Math.max(...g.players.map(p => p.score));
  g.winners = g.players.filter(p => p.score === best);
  say(g, `${g.winners.map(p => p.name).join(' and ')} win${g.winners.length > 1 || g.winners[0].name === 'You' ? '' : 's'} with ${best}!`);
}

// ------------------------------------------------------------------ bots
function evalPlant(g, p, sp, r, c) {
  const b = p.board; const before = patValue(patterns(b, false)); b[r][c].sp = sp;
  const after = patValue(patterns(b, false)); b[r][c].sp = null;
  let same = 0; for (const [a, d] of ORTH) if (inB(r + a, c + d) && b[r + a][c + d].sp === sp) same++;
  let v = after - before + 0.6 * same + (b[r][5 - c].sp === sp ? 0.8 : 0) + (isBee(r, c) ? 0.3 : 0) + (nearPond(r, c) ? 1 : 0);
  for (const gl of g.goals) {
    if (gl.claims.includes(p.i) || gl.claims.length >= 2) continue;
    b[r][c].sp = sp; b[r][c].bloom = true; const done = goalCheck[gl.name](b); b[r][c].sp = null; b[r][c].bloom = false;
    if (done) v += gl.claims.length ? 2 : 5;
  }
  return v;
}
function bestPlant(g, p, anywhere) {
  let best = null; const sps = [...new Set(p.hand)].filter(s => colorOk(g, s));
  const cells = anywhere ? emptyCells(p.board) : legalCells(g, p.board);
  for (const [r, c] of cells) for (const sp of sps) { const v = evalPlant(g, p, sp, r, c); if (!best || v > best.v) best = { v, sp, r, c }; }
  return best;
}
function botChoose(g) {
  const p = P(g); const opts = [];
  const bp = bestPlant(g, p, false);
  if (bp) opts.push([bp.v + 1, { type: 'plant', sp: bp.sp, r: bp.r, c: bp.c }]);
  if (p.seeds >= 2) { const tp = bestPlant(g, p, true); if (tp) opts.push([tp.v + 1 - 2.3, { type: 'trowel', sp: tp.sp, r: tp.r, c: tp.c }]); }
  const rivals = g.players.filter(o => o !== p);
  if (p.seeds >= 1 && g.weeds > 0) {
    const leader = rivals.slice().sort((a, b) => b.score - a.score || g.rng() - 0.5)[0];
    if (!leader.passed) { const lb = bestPlant(g, leader, false); if (lb) opts.push([lb.v * 0.8 - 1, { type: 'weed', o: leader.i, r: lb.r, c: lb.c }]); }
  }
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if (p.board[r][c].weed && p.seeds >= 1) opts.push([3.5, { type: 'shovel', r, c }]);
  if (g.variant !== 'first' && p.seeds >= 2) {
    const myc = legalCells(g, p.board);
    if (myc.length) for (const o of rivals) for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) {
      const x = o.board[r][c]; if (!x.sp || !colorOk(g, x.sp)) continue;
      const before = patValue(patterns(o.board, false)); const sp = x.sp; x.sp = null; const lose = before - patValue(patterns(o.board, false)); x.sp = sp;
      if (lose < 3) continue;
      for (const [u, v] of myc.slice(0, 8)) opts.push([evalPlant(g, p, sp, u, v) + 0.5 * lose - 2, { type: 'steal', o: o.i, fr: r, fc: c, r: u, c: v }]);
    }
  }
  if (!opts.length) return { type: 'pass' };
  opts.sort((a, b) => b[0] - a[0]);
  const [v, a] = opts[0];
  if (a.type !== 'plant' && v <= 0) return bp ? { type: 'plant', sp: bp.sp, r: bp.r, c: bp.c } : { type: 'pass' };
  return a;
}
function botZone(g, p) {
  let best = 4, bn = -1;
  for (const f of [1, 2, 3, 4]) { const save = g.roll.zone; g.roll.zone = f; const n = legalCells(g, p.board).length; g.roll.zone = save; if (n > bn) { bn = n; best = f; } }
  return best;
}
function botPick(g, p, tiles) {
  const cnt = s => p.board.flat().filter(x => x.sp === s).length, have = s => p.hand.filter(h => h === s).length;
  return tiles.slice().sort((a, b) => (cnt(b) - 1.5 * have(b)) - (cnt(a) - 1.5 * have(a)))[0];
}
function botBonusBloom(g, p) {
  let best = null;
  for (const [r, c] of emptyCells(p.board)) for (const sp of new Set(p.hand)) { const v = evalPlant(g, p, sp, r, c); if (!best || v > best.v) best = { v, sp, r, c }; }
  return best;
}
function botGustTile(g, p) {
  const cnt = s => p.board.flat().filter(x => x.sp === s).length;
  return p.hand.slice().sort((a, b) => cnt(a) - cnt(b))[0];
}
function botWeedSpot(g, victim, nb) {
  let best = nb[0], bv = -1;
  for (const [r, c] of nb) { let v = 0; for (const [a, d] of ORTH) if (inB(r + a, c + d) && victim.board[r + a][c + d].sp) v++; if (v > bv) { bv = v; best = [r, c]; } }
  return best;
}

// ------------------------------------------------------------------ whole bot game (for tests)
function autoplay(opts) {
  const g = newGame(opts);
  while (true) {
    rollDice(g);
    const lp = lastPlace(g); if (lp) setZone(g, botZone(g, lp));
    let guard = 0;
    while (guard++ < 500) { act(g, botChoose(g)) || act(g, { type: 'pass' }); if (nextTurn(g) === 'seasonEnd') break; }
    bloomAll(g);
    if (g.season === 8) { finalScore(g); return g; }
    spreadWeeds(g);
    resolveEvent(g, drawEvent(g));
    for (const p of g.players) { const look = refillLook(g, p); if (look) refillPick(g, p, look, botPick(g, p, look.tiles)); }
    advance(g);
  }
}

root.Bloom = { SPECIES, PONDS, BEES, ZONES, COLORS, VAL, EVENTS, GOALS, COST, isPond, isBee, nearPond, patterns, pondCount, newGame, rollDice, rollText,
  lastPlace, setZone, legal, spotOk, colorOk, legalCells, emptyCells, empty, canDo, act, nextTurn, bloomAll, spreadWeeds, drawEvent, resolveEvent,
  refillLook, refillPick, advance, finalScore, botChoose, botZone, botPick, botBonusBloom, botGustTile, autoplay, P, say };
})(typeof window !== 'undefined' ? window : globalThis);
