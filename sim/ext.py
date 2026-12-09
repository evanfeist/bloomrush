"""Extensions on top of v2 for idea testing."""
from bloom import *
import bloom

BEES2 = {(1, 2), (3, 6), (6, 3), (6, 6)}   # v2: bee moved off the pond at (2,5)
V2 = dict(BASE, flood_clears_before_play=False, zone_faces=('Diagonal','Edge','Center','Free','Free','Free'), trowel=2, token_end=1)

# ---- public goal cards: progress functions return 0..1
def g_row(b): return max(sum((r, c) in b.sp for c in range(1, 7)) for r in range(1, 7)) / 6
def g_col(b): return max(sum((r, c) in b.sp for r in range(1, 7)) for c in range(1, 7)) / 6
def g_corners(b): return sum(x in b.sp for x in [(1,1),(1,6),(6,1),(6,6)]) / 4
def g_mono(b): return min(1, max([list(b.sp.values()).count(s) for s in SPECIES] + [0]) / 8)
def g_bees(b): return sum(x in b.sp for x in BEES2) / 4
def g_ponds(b): return sum(any((p[0]+dr, p[1]+dc) in b.sp for dr, dc in ORTH) for p in PONDS) / 4
def g_rainbow(b): return min(1, sum(min(3, list(b.sp.values()).count(s)) for s in SPECIES) / 12)
def g_center(b): return len({b.sp.get(x) for x in [(3,3),(3,4),(4,3),(4,4)]} - {None}) / 4
GOALS = dict(row=g_row, col=g_col, corners=g_corners, mono=g_mono, bees=g_bees, ponds=g_ponds, rainbow=g_rainbow, center=g_center)

class Game2(Game):
    def __init__(s, R, pols, seed):
        super().__init__(R, pols, seed)
        s.goals = s.rng.sample(sorted(GOALS), R.get('goals', 0)) if R.get('goals') else []
        s.goal_taken = {g: [] for g in s.goals}
        s.market = [s.bag.pop() for _ in range(R.get('market', 0))]
        s.hist = []
    def roll(s):
        r = super().roll()
        if s.R.get('low_picks_zone') and s.cur_scores_differ():
            low = min(s.P, key=lambda p: (p.score, s.rng.random()))
            r['zone'] = max(set(s.R['zone_faces']), key=lambda z: len(s.legal_cells(low.board, dict(r, zone=z))))
        return r
    def cur_scores_differ(s): return len({p.score for p in s.P}) > 1
    def score_new(s, p):
        g = super().score_new(p)
        if s.R.get('line_fill'):
            full = sum(all((r, c) in p.board.sp for c in range(1, 7)) for r in range(1, 7)) + sum(all((r, c) in p.board.sp for r in range(1, 7)) for c in range(1, 7))
            new = max(0, full - p.hw['full']); p.hw['full'] = max(full, p.hw['full'])
            if new: p.score += new * s.R['line_fill']; p.log['full_lines'] += new * s.R['line_fill']
        for gk in s.goals:
            if p.i not in s.goal_taken[gk] and GOALS[gk](p.board) >= 1:
                place = len(s.goal_taken[gk])
                pts = s.R['goal_pts'][place] if place < len(s.R['goal_pts']) else 0
                s.goal_taken[gk].append(p.i); p.score += pts; p.log['goals'] += pts
        return g
    def apply(s, p, a, roll):
        super().apply(p, a, roll)
        if s.R.get('score_on_plant') and a[0] in ('plant', 'trowel', 'steal'): s.score_new(p)
    def season(s, n):
        super().season(n)
        s.hist.append([p.score for p in s.P])
    def play(s):
        res = super().play(); res['hist'] = s.hist; return res

# market refill: replace the bag refill
_orig_season = Game.season
def _season(s, n):
    if not s.R.get('market'): return _orig_season(s, n)
    R = s.R; real_hand = R['hand']; R['hand'] = 0          # stop base refill
    try: _orig_season(s, n)
    finally: R['hand'] = real_hand
    for p in s.P:
        while len(p.hand) < R['hand'] and (s.bag or s.market):
            pick = p.pol.pick_tile(s, p) if hasattr(p.pol, 'pick_tile') else None
            if pick is not None and pick in s.market:
                s.market.remove(pick); p.hand.append(pick)
                if s.bag: s.market.append(s.bag.pop())
            elif s.bag: p.hand.append(s.bag.pop())
            else: p.hand.append(s.market.pop())
Game2.season = lambda s, n: (_season(s, n), s.hist.append([p.score for p in s.P]))[0]

class Smart2(Smart):
    def eval_plant(s, g, p, sp, cell):
        v = super().eval_plant(g, p, sp, cell)
        if getattr(g, 'goals', None):
            b = p.board
            for gk in g.goals:
                if p.i in g.goal_taken[gk]: continue
                left = len(g.R['goal_pts']) - len(g.goal_taken[gk])
                if left <= 0: continue
                before = GOALS[gk](b); b.sp[cell] = sp; after = GOALS[gk](b); del b.sp[cell]
                v += (after - before) * g.R['goal_pts'][len(g.goal_taken[gk])] * (1.5 if after >= 1 else 0.6)
        if g.R.get('line_fill'):
            r, c = cell
            v += 0.25 * (sum((r, k) in p.board.sp for k in range(1, 7)) + sum((k, c) in p.board.sp for k in range(1, 7))) / 5
        return v
    def pick_tile(s, g, p):
        cnt = Counter(p.board.sp.values()); have = Counter(p.hand)
        best = max(g.market, key=lambda t: cnt[t] - 1.5 * have[t], default=None)
        return best if best is not None and cnt[best] - 1.5 * have[best] > 0 else None

class Novice2(Novice):
    def pick_tile(s, g, p): return g.rng.choice(g.market) if g.market and g.rng.random() < 0.5 else None

bloom.BEES.clear(); bloom.BEES.update(BEES2)
