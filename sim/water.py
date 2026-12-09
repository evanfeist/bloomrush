from ideas import *
import ext
EVENTS = ['bloom', 'rain', 'flood', 'shower', 'swarm', 'gust', 'calm']
class Game3(Game2):
    def __init__(s, R, pols, seed):
        super().__init__(R, pols, seed)
        if R.get('event_deck'):
            s.deck = list(R['event_deck']); s.rng.shuffle(s.deck)
            s.R = dict(R, bonus_bloom_after=-1, rain_after=-1, flood_after=-1)
    def season(s, n):
        if s.R.get('event_deck'):
            s.R['flood_after'] = -1
        Game2.season(s, n)
        if s.R.get('event_deck') and n < s.R['seasons'] and s.deck:
            ev = s.deck.pop()
            if ev == 'bloom': s.bonus_bloom()
            elif ev == 'rain': s.rain()
            elif ev == 'flood':
                s.flood(); s.R['flood_after'] = n   # floods block the next Season, then clear
            elif ev == 'shower':
                for p in s.P:
                    for _ in range(2):
                        if s.bag: p.hand.append(s.bag.pop())
            elif ev == 'swarm':
                for p in s.P:
                    pts = 2 * sum(b in p.board.sp for b in ext.BEES2); p.score += pts; p.log['swarm'] += pts
            elif ev == 'gust':
                hands = [p.hand.pop(s.rng.randrange(len(p.hand))) if p.hand else None for p in s.P]
                for i, p in enumerate(s.P):
                    t = hands[i - 1]
                    if t: p.hand.append(t)

import ideas as I
I.Game2 = Game3
B = dict(V2, low_picks_zone=True, goals=3, goal_pts=(5, 2), score_on_plant=True)
V = {'v3, fixed Water Track': B,
     'v3, Event deck (7 cards, 1 per Season)': dict(B, event_deck=EVENTS),
     'v3, Event deck without Flood/Gust': dict(B, event_deck=['bloom','rain','shower','swarm','calm','bloom','rain'])}
if __name__ == '__main__':
    with Pool(2) as pool:
        for tag, d in pool.map(I.test, [(k, R, 90000) for k, R in V.items()]): print(f'{tag:42s}', d)
