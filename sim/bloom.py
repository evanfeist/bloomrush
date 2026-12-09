"""Bloom Rush simulator, written from the Rules doc (Oct 2025) with switches for each ambiguity / proposed change."""
import random, itertools
from collections import Counter

SPECIES = 'RLDF'           # Rose Lily Daisy Fern
N = 6
CELLS = [(r, c) for r in range(1, 7) for c in range(1, 7)]
PONDS = {(2, 3), (2, 5), (5, 2), (5, 5)}
BEES = {(1, 2), (2, 5), (6, 3), (6, 6)}     # (2,5) is also a pond in the app's layout
ORTH = [(-1, 0), (1, 0), (0, -1), (0, 1)]

BASE = dict(
    seasons=8, hand=5, tokens=3, token_end=2, weeds=10,
    tok_per_pattern=True,      # rules table: +1T per pattern; app code: +1T per pattern type, once
    mirror_repeat=True,        # each mirrored shape scores; app: only one ever
    pollinator_repeat=True,
    flood_clears_before_play=True,   # as written: flood at end of S6 clears at start of S7 (no effect)
    ponds_plantable=False,
    roll_per='season',         # 'season' (as written) or 'turn'
    line=3, cluster=4, mirror=5, poll=6, pond=1, harvest=2,
    rain=(5, 3, 1), bonus_bloom_after=3, rain_after=5, flood_after=6,
    zone_faces=('Diagonal', 'Edge', 'Center', 'Free'),
    color_faces='RLDFWW',
    rowcol='or',               # legal if row OR col matches (as written)
    reroll_dice=0,             # tokens: pay 1 to reroll one placement die (proposal)
    trowel=0,                  # proposal: pay this many tokens to plant ignoring the Placement dice (0 = off)
)


def zone_ok(z, r, c):
    if z == 'Free': return True
    if z == 'Diagonal': return r == c or r + c == 7
    if z == 'Edge': return r in (1, 6) or c in (1, 6)
    if z == 'Center': return 2 <= r <= 5 and 2 <= c <= 5
    if z == 'Corners': return (r <= 3) == (c <= 3)
    return True


class Board:
    def __init__(s):
        s.sp = {}          # (r,c) -> species
        s.weed = set(); s.flood = set()

    def empty(s, cell, R):
        return cell not in s.sp and cell not in s.weed and cell not in s.flood and (R['ponds_plantable'] or cell not in PONDS)


def comps(sp, same):
    seen = set(); out = []
    for cell in sp:
        if cell in seen: continue
        st = [cell]; comp = []; seen.add(cell)
        while st:
            x = st.pop(); comp.append(x)
            for dr, dc in ORTH:
                y = (x[0] + dr, x[1] + dc)
                if y in sp and y not in seen and (not same or sp[y] == sp[cell]):
                    seen.add(y); st.append(y)
        out.append(comp)
    return out


def patterns(b):
    """Counts of each pattern type on a board right now."""
    sp = b.sp
    lines = 0
    for fixed in range(1, 7):
        for axis in (0, 1):
            run, cur = 0, None
            for k in range(1, 8):
                cell = (fixed, k) if axis == 0 else (k, fixed)
                s = sp.get(cell) if k <= 6 else None
                if s and s == cur: run += 1
                else:
                    if cur and run >= 3: lines += 1
                    cur, run = s, (1 if s else 0)
    same = comps(sp, True)
    clusters = sum(1 for c in same if len(c) >= 4)
    anyc = comps(sp, False)
    mirror = 0; poll = 0
    for comp in anyc:
        cs = set(comp)
        if len(comp) >= 2 and all((r, 7 - c) in cs and sp[(r, 7 - c)] == sp[(r, c)] for r, c in comp): mirror += 1
        if len(comp) >= 5 and len(cs & BEES) >= 2: poll += 1
    pond = sum(1 for (r, c) in sp if any((r + dr, c + dc) in PONDS for dr, dc in ORTH))
    return dict(line=lines, cluster=clusters, mirror=mirror, poll=poll, pond=pond)


def pond_touch(b):
    return sum(1 for (r, c) in b.sp if any((r + dr, c + dc) in PONDS for dr in (-1, 0, 1) for dc in (-1, 0, 1)))


class Player:
    def __init__(s, i, pol):
        s.i = i; s.pol = pol; s.board = Board(); s.hand = []; s.tok = 0; s.score = 0
        s.hw = Counter()   # high-water mark of each pattern count (only NEW patterns score)
        s.passed = False; s.log = Counter()


def value_of(R, pat):
    return (R['line'] * pat['line'] + R['cluster'] * pat['cluster'] + R['mirror'] * (pat['mirror'] if R['mirror_repeat'] else min(1, pat['mirror']))
            + R['poll'] * (pat['poll'] if R['pollinator_repeat'] else min(1, pat['poll'])) + R['pond'] * pat['pond'])


class Game:
    def __init__(s, R, pols, seed):
        s.R = R; s.rng = random.Random(seed)
        s.bag = list(SPECIES) * 30; s.rng.shuffle(s.bag)
        s.P = [Player(i, p) for i, p in enumerate(pols)]
        for p in s.P:
            p.hand = [s.bag.pop() for _ in range(R['hand'])]; p.tok = R['tokens']
        s.weeds = R['weeds']; s.start = 0; s.stats = Counter()

    # ---------------- dice
    def roll(s):
        R = s.R
        cols = (s.rng.choice(R['color_faces']), s.rng.choice(R['color_faces']))
        return dict(cols=cols, row=s.rng.randint(1, 6), col=s.rng.randint(1, 6), zone=s.rng.choice(R['zone_faces']))

    def legal_cells(s, b, roll):
        R = s.R; out = []
        for (r, c) in CELLS:
            if not b.empty((r, c), R): continue
            if R['rowcol'] == 'or': ok = r == roll['row'] or c == roll['col']
            elif R['rowcol'] == 'either_die':   # choose row OR col die, any cell in that line
                ok = r == roll['row'] or c == roll['col']
            else: ok = True
            if ok and zone_ok(roll['zone'], r, c): out.append((r, c))
        return out

    def allowed_species(s, hand, roll):
        if 'W' in roll['cols']: return set(hand)
        return {h for h in hand if h in roll['cols']}

    # ---------------- scoring
    def score_new(s, p):
        pat = patterns(p.board); R = s.R
        gained = 0
        for k in ('line', 'cluster', 'mirror', 'poll', 'pond'):
            v = pat[k]
            if k == 'mirror' and not R['mirror_repeat']: v = min(1, v)
            if k == 'poll' and not R['pollinator_repeat']: v = min(1, v)
            new = max(0, v - p.hw[k])
            if new:
                pts = new * R[k]; p.score += pts; gained += pts; p.log[k] += pts
                if k != 'pond':
                    t = new if R['tok_per_pattern'] else (1 if p.hw[k] == 0 else 0)
                    p.tok += t; p.log['tok_earned'] += t
                p.hw[k] = v
        return gained

    # ---------------- season
    def season(s, n):
        R = s.R
        for p in s.P: p.passed = False; p.trowels = 0
        if R['flood_clears_before_play'] or n != R['flood_after'] + 1:
            for p in s.P: p.board.flood.clear()
        roll = s.roll(); s.cur = roll
        order = [(s.start + k) % len(s.P) for k in range(len(s.P))]
        guard = 0
        while not all(p.passed for p in s.P) and guard < 200:
            guard += 1
            for i in order:
                p = s.P[i]
                if p.passed: continue
                if R['roll_per'] == 'turn': roll = s.roll(); s.cur = roll
                a = p.pol.act(s, p, roll)
                s.apply(p, a, roll)
        if R['flood_clears_before_play'] is False and n == R['flood_after'] + 1:
            for p in s.P: p.board.flood.clear()
        for p in s.P: s.score_new(p)
        # water track
        if n == R['bonus_bloom_after']: s.bonus_bloom()
        if n == R['rain_after']: s.rain()
        if n == R['flood_after']: s.flood()
        for p in s.P:
            while len(p.hand) < R['hand'] and s.bag: p.hand.append(s.bag.pop())
        if not s.R.get('fixed_start'): s.start = (s.start + 1) % len(s.P)

    def apply(s, p, a, roll):
        t = a[0]; s.stats[t] += 1; p.log['act_' + t] += 1
        if t == 'pass': p.passed = True; return
        if t == 'trowel':
            _, sp, cell = a; p.board.sp[cell] = sp; p.hand.remove(sp); p.tok -= s.R['trowel']; p.trowels += 1; return
        if t == 'plant':
            _, sp, cell = a; p.board.sp[cell] = sp; p.hand.remove(sp)
            if s.R.get('score_on_plant'): s.score_new(p)
        elif t == 'weed':
            _, o, cell = a; s.P[o].board.weed.add(cell); p.tok -= 1; s.weeds -= 1
        elif t == 'shovel_weed':
            _, cell = a; p.board.weed.discard(cell); p.tok -= 1; s.weeds += 1
        elif t == 'shovel_flood':
            _, cell = a; p.board.flood.discard(cell); p.tok -= 1
        elif t == 'steal':
            _, o, frm, cell = a; sp = s.P[o].board.sp.pop(frm); p.board.sp[cell] = sp; p.tok -= 2
        elif t == 'swap':
            _, o, mine, theirs = a; b1, b2 = p.board.sp, s.P[o].board.sp
            b1[mine], b2[theirs] = b2[theirs], b1[mine]; p.tok -= 3

    def bonus_bloom(s):
        for p in s.P:
            if not p.hand: continue
            best = None
            for cell in CELLS:
                if not p.board.empty(cell, s.R): continue
                for sp in set(p.hand):
                    v = p.pol.eval_plant(s, p, sp, cell)
                    if best is None or v > best[0]: best = (v, sp, cell)
            if best:
                p.board.sp[best[2]] = best[1]; p.hand.remove(best[1])
            s.score_new(p)

    def rain(s):
        ranks = sorted(s.P, key=lambda p: -pond_touch(p.board))
        vals = sorted({pond_touch(p.board) for p in s.P}, reverse=True)
        for p in s.P:
            place = vals.index(pond_touch(p.board))
            if place < len(s.R['rain']) and len(s.P) > 1:
                pts = s.R['rain'][place]; p.score += pts; p.log['rain'] += pts

    def flood(s):
        for p in s.P:
            best = max(PONDS, key=lambda pd: sum(1 for dr, dc in ORTH if (pd[0] + dr, pd[1] + dc) in CELLS and p.board.empty((pd[0] + dr, pd[1] + dc), s.R)))
            for dr, dc in ORTH:
                y = (best[0] + dr, best[1] + dc)
                if 1 <= y[0] <= 6 and 1 <= y[1] <= 6 and p.board.empty(y, s.R): p.board.flood.add(y)

    def play(s):
        for n in range(1, s.R['seasons'] + 1): s.season(n)
        for p in s.P:
            h = patterns(p.board)['cluster'] * s.R['harvest']; p.score += h; p.log['harvest'] += h
            e = p.tok * s.R['token_end']; p.score += e; p.log['tokens_end'] += e
            p.log['filled'] = len(p.board.sp)
        sc = [p.score for p in s.P]; m = max(sc)
        w = [i for i, x in enumerate(sc) if x == m]
        return dict(score=sc, winner=w[0] if len(w) == 1 else -1, logs=[p.log for p in s.P])


# ---------------------------------------------------------------- policies
class Casual:
    """Plants a random legal flower; never sabotages."""
    def act(s, g, p, roll):
        cells = g.legal_cells(p.board, roll); sps = g.allowed_species(p.hand, roll)
        if not cells or not sps: return ('pass',)
        return ('plant', g.rng.choice(sorted(sps)), g.rng.choice(cells))

    def eval_plant(s, g, p, sp, cell): return g.rng.random()


class Smart:
    """Greedy on pattern value + adjacency heuristics; uses sabotage when it beats the token's end value."""
    def __init__(s, sab=True, adj=0.6, keep=0.0):
        s.sab = sab; s.adj = adj; s.keep = keep

    def eval_plant(s, g, p, sp, cell):
        b = p.board
        before = value_of(g.R, patterns(b)); b.sp[cell] = sp
        after = value_of(g.R, patterns(b)); del b.sp[cell]
        r, c = cell
        same = sum(1 for dr, dc in ORTH if b.sp.get((r + dr, c + dc)) == sp)
        mir = 1 if b.sp.get((r, 7 - c)) == sp else 0
        bee = 0.3 if cell in BEES else 0
        return after - before + s.adj * same + 0.8 * mir + bee

    def best_plant(s, g, p, roll):
        cells = g.legal_cells(p.board, roll); sps = g.allowed_species(p.hand, roll)
        best = None
        for cell in cells:
            for sp in sps:
                v = s.eval_plant(g, p, sp, cell)
                if best is None or v > best[0]: best = (v, sp, cell)
        return best

    def act(s, g, p, roll):
        bp = s.best_plant(g, p, roll)
        R = g.R; tokv = R['token_end']
        opts = []
        if bp: opts.append((bp[0] + 1.0, ('plant', bp[1], bp[2])))   # +1: tile on board is worth having
        if R['trowel'] and p.tok >= R['trowel'] and s.sab and getattr(p, 'trowels', 0) < R.get('trowel_max', 99):
            sps = g.allowed_species(p.hand, roll); best = None
            for cell in CELLS:
                if not p.board.empty(cell, R): continue
                for sp in sps:
                    v = s.eval_plant(g, p, sp, cell)
                    if best is None or v > best[0]: best = (v, sp, cell)
            if best: opts.append((best[0] + 1.0 - R['trowel'] * tokv - 0.3, ('trowel', best[1], best[2])))
        if s.sab and len(g.P) > 1:
            leader = max((o for o in g.P if o is not p), key=lambda o: (o.score, g.rng.random()))
            # weed: deny leader's best current cell
            if p.tok >= 1 and g.weeds > 0 and not leader.passed:
                lb = s.best_plant(g, leader, roll)
                if lb:
                    opts.append((lb[0] * 0.8 - tokv, ('weed', leader.i, lb[2])))
            # steal: take an opponent flower matching a colour die
            if p.tok >= 2:
                myc = g.legal_cells(p.board, roll)
                if myc:
                    cands = []
                    for o in g.P:
                        if o is p: continue
                        base = value_of(R, patterns(o.board))
                        for frm, sp in list(o.board.sp.items()):
                            if 'W' not in roll['cols'] and sp not in roll['cols']: continue
                            del o.board.sp[frm]; lose = base - value_of(R, patterns(o.board)); o.board.sp[frm] = sp
                            cands.append((lose, o, frm, sp))
                    cands.sort(key=lambda x: -x[0])
                    for lose, o, frm, sp in cands[:3]:
                        for cell in myc[:8]:
                            gain = s.eval_plant(g, p, sp, cell)
                            opts.append((gain + 0.5 * lose - 2 * tokv, ('steal', o.i, frm, cell)))
            # shovel own weed when it blocks a good cell
            if p.tok >= 1 and p.board.weed:
                for cell in p.board.weed:
                    v = 2.0 + (2.5 if g.R.get('weed_spread') else 0)
                    if g.R.get('weed_spread') or cell in g.legal_cells_ignoring(p.board, roll):
                        opts.append((v - tokv, ('shovel_weed', cell)))
        if not opts: return ('pass',)
        v, a = max(opts, key=lambda x: x[0])
        if a[0] != 'plant' and v <= 0:
            return ('plant', bp[1], bp[2]) if bp else ('pass',)
        return a


def _legal_ignoring(g, b, roll):
    out = []
    for (r, c) in CELLS:
        if (r == roll['row'] or c == roll['col']) and zone_ok(roll['zone'], r, c): out.append((r, c))
    return out
Game.legal_cells_ignoring = _legal_ignoring


def run(R, pols, n, seed0=1):
    res = []
    for k in range(n):
        ps = pols[k % len(pols)] if isinstance(pols[0], list) else pols
        res.append(Game(R, ps, seed0 + k).play())
    return res


class Novice(Smart):
    """A reasonable new player: plants for points that are visible now, some noise, no sabotage, no setup thinking."""
    def __init__(s, noise=1.5):
        super().__init__(sab=False, adj=0.0); s.noise = noise
    def eval_plant(s, g, p, sp, cell):
        b = p.board; before = value_of(g.R, patterns(b)); b.sp[cell] = sp
        after = value_of(g.R, patterns(b)); del b.sp[cell]
        return after - before + g.rng.random() * s.noise
