import statistics as st
from multiprocessing import Pool
from collections import Counter
from water import *
import ext
from bloom import Board, ORTH, PONDS

class View:  # board seen through blooms only
    def __init__(s, b, bloom): s.sp = {c: v for c, v in b.sp.items() if c in bloom}; s.weed = b.weed; s.flood = b.flood
    def empty(s, cell, R): return True

class Game4(Game3):
    def __init__(s, R, pols, seed):
        super().__init__(R, pols, seed)
        for p in s.P: p.bloom = set()
    def score_new(s, p):
        if not s.R.get('seedlings'): return super().score_new(p)
        if all(q.passed for q in s.P):          # end of Season: every seedling blooms
            p.bloom |= set(p.board.sp)
        real = p.board; p.board = View(real, p.bloom & set(real.sp))
        try: return super().score_new(p)
        finally: p.board = real
    def apply(s, p, a, roll):
        if s.R.get('seedlings') and a[0] in ('plant', 'trowel'):
            cell = a[2]
            if any((cell[0] + dr, cell[1] + dc) in PONDS for dr, dc in ORTH): p.bloom.add(cell)
        if s.R.get('seedlings') and a[0] == 'steal':
            s.P[a[1]].bloom.discard(a[2])
        super().apply(p, a, roll)
    def season(s, n):
        R = s.R; dc = R.get('draw_choose'); real = R['hand']
        if dc: R['hand'] = 0
        try: Game3.season(s, n)
        finally: R['hand'] = real
        if R.get('weed_spread') and n < R['seasons']:
            for p in s.P:
                for w in sorted(p.board.weed):
                    if s.weeds <= 0: break
                    nb = [(w[0] + a, w[1] + b) for a, b in ORTH]
                    nb = [c for c in nb if 1 <= c[0] <= 6 and 1 <= c[1] <= 6 and p.board.empty(c, R)]
                    if nb: p.board.weed.add(s.rng.choice(nb)); s.weeds -= 1; p.log['weed_spread'] += 1
        if dc:
            for p in s.P:
                first = True
                while len(p.hand) < R['hand'] and s.bag:
                    if dc == 'each' or (dc == 'once' and first):
                        k = min(s.rng.randint(1, 6), len(s.bag))
                        look = [s.bag.pop() for _ in range(k)]
                        keep = p.pol.choose_tile(s, p, look) if hasattr(p.pol, 'choose_tile') else s.rng.choice(look)
                        look.remove(keep); p.hand.append(keep); s.bag.extend(look); s.rng.shuffle(s.bag)
                        first = False
                    else:
                        p.hand.append(s.bag.pop())

def _choose_smart(self, g, p, look):
    cnt = Counter(p.board.sp.values()); have = Counter(p.hand)
    return max(look, key=lambda t: cnt[t] - 1.5 * have[t] + g.rng.random() * 0.1)
ext.Smart2.choose_tile = _choose_smart

def test(args):
    tag, R, seed = args
    w = 0; n = 300
    for k in range(n):
        pols = [ext.Smart2(), ext.Novice2()] if k % 2 == 0 else [ext.Novice2(), ext.Smart2()]
        r = Game4(R, pols, seed + k).play(); w += r['winner'] == k % 2
    sc = []; close = 0; comeback = 0; L = Counter(); m = 250
    for k in range(m):
        r = Game4(R, [ext.Smart2(), ext.Smart2()], seed + 5000 + k).play()
        sc += r['score']; s2 = sorted(r['score']); close += (s2[1] - s2[0]) / max(1, s2[1]) <= 0.1
        wi = r['winner']; mid = r['hist'][3]
        if wi >= 0 and mid[wi] < mid[1 - wi]: comeback += 1
        for lg in r['logs']: L.update(lg)
    keys = ('filled', 'act_shovel_weed', 'act_weed', 'weed_spread', 'act_steal', 'act_trowel')
    return tag, dict(skill=round(w / n, 2), score=round(st.mean(sc), 1), close=round(close / m, 2), comeback=round(comeback / m, 2),
                     **{k: round(L[k] / (2 * m), 1) for k in keys})

V3 = dict(B, event_deck=EVENTS)
V = {'v3 (with Event deck)': V3,
     '+ Seedlings bloom': dict(V3, seedlings=True),
     '+ Weeds spread': dict(V3, weed_spread=True),
     '+ Roll-and-pick, every tile': dict(V3, draw_choose='each'),
     '+ Roll-and-pick, once per Season': dict(V3, draw_choose='once'),
     'all three (pick every tile)': dict(V3, seedlings=True, weed_spread=True, draw_choose='each'),
     'all three (pick once/Season)': dict(V3, seedlings=True, weed_spread=True, draw_choose='once')}
if __name__ == '__main__':
    with Pool(2) as pool:
        for tag, d in pool.map(test, [(k, R, 110000) for k, R in V.items()]): print(f'{tag:34s}', d, flush=True)
