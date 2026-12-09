import statistics as st
from multiprocessing import Pool
from collections import Counter
from ext import *
def test(args):
    tag, R, seed = args
    w = 0; mg = []; n = 300
    for k in range(n):
        pols = [Smart2(), Novice2()] if k % 2 == 0 else [Novice2(), Smart2()]
        r = Game2(R, pols, seed + k).play(); si = k % 2
        w += r['winner'] == si
    sc = []; close = 0; comeback = 0; L = Counter(); m = 250
    for k in range(m):
        r = Game2(R, [Smart2(), Smart2()], seed + 5000 + k).play()
        sc += r['score']; s2 = sorted(r['score']); close += (s2[1] - s2[0]) / max(1, s2[1]) <= 0.1
        wi = r['winner']; mid = r['hist'][3]
        if wi >= 0 and mid[wi] < mid[1 - wi]: comeback += 1
        for lg in r['logs']: L.update(lg)
    keys = ('filled', 'pond', 'line', 'cluster', 'mirror', 'poll', 'goals', 'full_lines', 'act_trowel', 'act_steal', 'act_weed')
    return tag, dict(skill=round(w / n, 2), score=round(st.mean(sc), 1), close=round(close / m, 2), comeback=round(comeback / m, 2),
                     **{k: round(L[k] / (2 * m), 1) for k in keys if L[k]})
V = {'v2': V2,
     'v2 + seed market (3 face-up tiles)': dict(V2, market=3),
     'v2 + 3 public Goal cards (5/2)': dict(V2, goals=3, goal_pts=(5, 2)),
     'v2 + last place sets the Zone die': dict(V2, low_picks_zone=True),
     'v2 + score patterns as you plant': dict(V2, score_on_plant=True),
     'v2 + full row/column +3': dict(V2, line_fill=3)}
if __name__ == '__main__':
    with Pool(2) as pool:
        for tag, d in pool.map(test, [(k, R, 60000) for k, R in V.items()]): print(f'{tag:40s}', d)
