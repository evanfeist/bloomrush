(function () {
'use strict';
const B = window.Bloom;
const ICON = { Rose: '🌹', Lily: '🌷', Daisy: '🌼', Fern: '🌿' };
const HUE = { Rose: '#d9465f', Lily: '#c86fb6', Daisy: '#e9b72c', Fern: '#3f9a55' };
const $ = s => document.querySelector(s);
let g = null, ui = { mode: 'plant', sel: null, pick: null, busy: false, modal: null };
const me = () => g.players[0];
const myTurn = () => g && !g.over && g.phase === 'turn' && g.cur === 0 && !ui.modal;

// ----------------------------------------------------------- setup
function startGame() {
  const bots = +$('#nbots').value, variant = $('#variant').value;
  const players = [{ name: ($('#pname').value || 'You').slice(0, 14), human: true }];
  for (let i = 1; i <= bots; i++) players.push({ name: 'Bot ' + i });
  g = B.newGame({ players, variant });
  $('#setup').hidden = true; $('#game').hidden = false;
  startSeason();
}
function startSeason() {
  g.phase = 'roll'; B.rollDice(g);
  const lp = B.lastPlace(g);
  if (lp && lp.human) {
    g.phase = 'zone';
    showModal(`<h3>You're in last place</h3><p>Set the Zone die for this Season.</p><div class="row">${[1, 2, 3, 4].map(f =>
      `<button data-zone="${f}">${B.ZONES[f]}</button>`).join('')}</div><p class="sub">Rolled: ${B.ZONES[g.roll.zone]}</p>`);
    return render();
  }
  if (lp) B.setZone(g, B.botZone(g, lp));
  g.phase = 'turn'; render(); runTurns();
}
function runTurns() {
  if (g.players.every(p => p.passed)) return endSeason();
  const p = B.P(g);
  if (p.passed) { B.nextTurn(g); return runTurns(); }
  render();
  if (!p.human) {
    ui.busy = true;
    setTimeout(() => {
      const a = B.botChoose(g); B.act(g, a) || B.act(g, { type: 'pass' }); ui.busy = false;
      if (B.nextTurn(g) === 'seasonEnd') return endSeason();
      runTurns();
    }, window.BOT_DELAY ?? 520);
  }
}
function humanAct(a) {
  if (!myTurn()) return;
  if (!B.act(g, a)) { toast("That move isn't allowed."); return; }
  ui.sel = null; ui.pick = null;
  if (B.nextTurn(g) === 'seasonEnd') return endSeason();
  runTurns();
}
function endSeason() {
  g.phase = 'end'; B.bloomAll(g); render();
  if (g.season === 8) { B.finalScore(g); render(); return showFinal(); }
  B.spreadWeeds(g);
  const ev = B.drawEvent(g);
  if (ev === 'Bonus Bloom' && me().hand.length) {
    g.phase = 'bonus'; ui.mode = 'bonus'; ui.sel = null; render();
    return showModal(eventCard(ev) + `<p>Pick a tile from your hand, then tap any empty cell in your garden. It goes in Bloom side up.</p><button data-close>OK</button>`, true);
  }
  if (ev === 'Gust' && me().hand.length) {
    g.phase = 'gust'; render();
    return showModal(eventCard(ev) + `<p>Choose a tile to pass to ${g.players[1].name}:</p><div class="row">${me().hand.map((s, i) =>
      `<button class="tilebtn" data-gust="${i}">${ICON[s]} ${s}</button>`).join('')}</div>`);
  }
  B.resolveEvent(g, ev); afterEvent(ev);
}
function afterEvent(ev) {
  render();
  showModal(eventCard(ev) + `<button data-next="refill">Continue</button>`);
}
function refill() {
  for (const p of g.players.slice(1)) { const look = B.refillLook(g, p); if (look) B.refillPick(g, p, look, B.botPick(g, p, look.tiles)); }
  const look = B.refillLook(g, me());
  if (!look) return nextSeason();
  ui.look = look; render();
  showModal(`<h3>Refill: roll-and-pick</h3><p>You rolled <b>${look.roll}</b>. Keep one; the rest go back in the bag. Any other tiles you need are drawn blind.</p>
    <div class="row">${look.tiles.map((s, i) => `<button class="tilebtn" data-pickt="${i}">${ICON[s]} ${s}</button>`).join('')}</div>`);
}
function nextSeason() { B.advance(g); ui.mode = 'plant'; startSeason(); }
function showFinal() {
  const rows = g.players.slice().sort((a, b) => b.score - a.score).map(p => `<tr><td>${p.name}</td><td>${p.score}</td></tr>`).join('');
  showModal(`<h3>${g.winners.map(p => p.name).join(' & ')} win${g.winners.length > 1 || g.winners[0].name === 'You' ? '' : 's'}!</h3><table class="final">${rows}</table>
    <div class="row"><button data-again>Play again</button><button data-close>Look at the gardens</button></div>`);
}
function eventCard(ev) {
  const txt = {
    'Bonus Bloom': 'Each player plants 1 flower from hand on any empty cell, Bloom side up.',
    'Rain Boost': 'Most flowers touching a Pond (diagonals count): 5, then 3, then 1.',
    Flood: 'Cells beside one Pond in each garden are Flooded until the end of next Season.',
    'Spring Shower': 'Everyone draws 2 tiles.', 'Bee Swarm': '2 points for each flower on a Bee cell.',
    Gust: 'Everyone passes one tile to the left.', Calm: 'Nothing happens.'
  }[ev];
  return `<div class="event"><div class="evname">💧 ${ev}</div><div>${txt}</div><div class="sub">After Season ${g.season} · ${g.events.length} cards left</div></div>`;
}

// ----------------------------------------------------------- modal + toast
function showModal(html, nonBlocking) { ui.modal = nonBlocking ? null : true; $('#modal').innerHTML = `<div class="box">${html}</div>`; $('#modal').hidden = false; }
function closeModal() { ui.modal = null; $('#modal').hidden = true; render(); }
let tt; function toast(s) { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 2200); }

document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-cell],[data-hand]'); if (!t) return;
  const d = t.dataset;
  if (t.id === 'startbtn') return startGame();
  if ('zone' in d) { B.setZone(g, +d.zone); closeModal(); g.phase = 'turn'; render(); return runTurns(); }
  if ('close' in d) return closeModal();
  if ('again' in d) { $('#modal').hidden = true; ui.modal = null; $('#game').hidden = true; $('#setup').hidden = false; return; }
  if (d.next === 'refill') { closeModal(); return refill(); }
  if ('pickt' in d) { B.refillPick(g, me(), ui.look, ui.look.tiles[+d.pickt]); ui.look = null; closeModal(); return nextSeason(); }
  if ('gust' in d) { const sp = me().hand[+d.gust]; const ch = {}; ch[0] = sp; closeModal(); B.resolveEvent(g, 'Gust', ch); return afterEvent('Gust'); }
  if ('mode' in d) { if (!myTurn()) return; ui.mode = d.mode; ui.sel = null; ui.pick = null; if (d.mode === 'pass') return humanAct({ type: 'pass' }); return render(); }
  if ('hand' in d) { if (!(myTurn() || g.phase === 'bonus')) return; ui.sel = ui.sel === +d.hand ? null : +d.hand; if (ui.mode !== 'trowel' && g.phase !== 'bonus') ui.mode = 'plant'; return render(); }
  if ('cell' in d) return cellClick(+d.owner, +d.r, +d.c);
});
function cellClick(o, r, c) {
  const p = me();
  if (g.phase === 'bonus') {
    if (o !== 0 || ui.sel == null || !B.empty(p.board, r, c)) return toast('Pick a tile, then an empty cell in your garden.');
    const ch = {}; ch[0] = { sp: p.hand[ui.sel], r, c }; ui.sel = null; ui.mode = 'plant'; g.phase = 'end';
    B.resolveEvent(g, 'Bonus Bloom', ch); return afterEvent('Bonus Bloom');
  }
  if (!myTurn()) return;
  const m = ui.mode;
  if (m === 'plant' || m === 'trowel') {
    if (o !== 0) return toast('Plant in your own garden.');
    if (ui.sel == null) return toast('Pick a flower from your hand first.');
    return humanAct({ type: m, sp: p.hand[ui.sel], r, c });
  }
  if (m === 'weed') { if (o === 0) return toast("Tap a rival's garden."); return humanAct({ type: 'weed', o, r, c }); }
  if (m === 'shovel') { if (o !== 0) return toast('Shovel in your own garden.'); return humanAct({ type: 'shovel', r, c }); }
  if (m === 'steal') {
    if (!ui.pick) { if (o === 0) return toast("First tap a rival's flower."); ui.pick = { o, r, c }; return render(); }
    if (o !== 0) { ui.pick = { o, r, c }; return render(); }
    return humanAct({ type: 'steal', o: ui.pick.o, fr: ui.pick.r, fc: ui.pick.c, r, c });
  }
  if (m === 'swap') {
    if (!ui.pick) { if (o !== 0) return toast('First tap one of your flowers.'); ui.pick = { r, c }; return render(); }
    if (o === 0) { ui.pick = { r, c }; return render(); }
    return humanAct({ type: 'swap', o, mr: ui.pick.r, mc: ui.pick.c, tr: r, tc: c });
  }
}

// ----------------------------------------------------------- targets for highlighting
function targetsFor(o, r, c) {
  if (g.phase === 'bonus') return o === 0 && ui.sel != null && B.empty(me().board, r, c);
  if (!myTurn()) return false;
  const p = me(), m = ui.mode, sp = ui.sel != null ? p.hand[ui.sel] : null;
  if (m === 'plant') return o === 0 && sp && B.canDo(g, p, { type: 'plant', sp, r, c });
  if (m === 'trowel') return o === 0 && sp && B.canDo(g, p, { type: 'trowel', sp, r, c });
  if (m === 'weed') return o !== 0 && B.canDo(g, p, { type: 'weed', o, r, c });
  if (m === 'shovel') return o === 0 && B.canDo(g, p, { type: 'shovel', r, c });
  if (m === 'steal') {
    if (!ui.pick) { const x = g.players[o].board[r][c]; return o !== 0 && p.seeds >= 2 && !!x.sp && B.colorOk(g, x.sp); }
    return o === 0 && B.canDo(g, p, { type: 'steal', o: ui.pick.o, fr: ui.pick.r, fc: ui.pick.c, r, c });
  }
  if (m === 'swap') {
    if (!ui.pick) return o === 0 && p.seeds >= 3 && !!p.board[r][c].sp && B.spotOk(g, r, c);
    return o !== 0 && !!g.players[o].board[r][c].sp && B.spotOk(g, r, c);
  }
  return false;
}

// ----------------------------------------------------------- render
function cellHTML(p, r, c, big) {
  const x = p.board[r][c];
  const cls = ['cell']; let inner = '';
  if (B.isPond(r, c)) { cls.push('pond'); inner = '💧'; }
  else if (x.weed) { cls.push('weed'); inner = '🌵'; }
  else if (x.flood) { cls.push('flood'); inner = '🌊'; }
  else if (x.sp) {
    cls.push(x.bloom ? 'bloom' : 'seed');
    inner = x.bloom ? ICON[x.sp] : `<span class="sprout" style="--h:${HUE[x.sp]}">🌱</span>`;
  }
  if (B.isBee(r, c)) inner += '<span class="bee">🐝</span>';
  if (c === 2) cls.push('mirrorR');
  if (g.roll && g.phase !== 'end' && !B.isPond(r, c) && B.spotOk(g, r, c)) cls.push('lane');
  if (targetsFor(p.i, r, c)) cls.push('target');
  if (ui.pick && ((ui.mode === 'steal' && ui.pick.o === p.i) || (ui.mode === 'swap' && p.i === 0)) && ui.pick.r === r && ui.pick.c === c) cls.push('picked');
  const title = x.sp ? `${x.sp}${x.bloom ? '' : ' (Seedling)'}` : B.isPond(r, c) ? 'Pond' : x.weed ? 'Weed' : x.flood ? 'Flooded' : '';
  return `<div class="${cls.join(' ')}" data-cell data-owner="${p.i}" data-r="${r}" data-c="${c}" title="${title}">${inner}</div>`;
}
function gardenHTML(p, big) {
  let h = `<div class="garden ${big ? 'big' : 'mini'}">`;
  for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) h += cellHTML(p, r, c, big);
  return h + '</div>';
}
function trackerHTML(p) {
  const t = p.tracker;
  return `<span class="trk" title="Patterns scored: Lines, Clusters, Mirrors, Pollinator Paths">L${t.line} C${t.cluster} M${t.mirror} P${t.poll}</span>`;
}
function dieHTML(n, label, kind) { return `<div class="die ${kind}"><b>${n}</b><span>${label}</span></div>`; }
function render() {
  if (!g) return;
  const p = me(), r = g.roll;
  $('#season').textContent = `Season ${Math.min(g.season, 8)} of 8`;
  $('#dice').innerHTML = r ? dieHTML(r.c1, B.COLORS[r.c1], 'color') + dieHTML(r.c2, B.COLORS[r.c2], 'color') +
    dieHTML(r.row, 'Row', 'row') + dieHTML(r.col, 'Column', 'col') + dieHTML(r.zone, B.ZONES[r.zone], 'zone') : '';
  $('#goals').innerHTML = g.goals.length ? g.goals.map(gl => `<div class="goal"><b>${gl.name}</b><span>${B.GOALS[gl.name]}</span>
    <span class="claims">${[5, 2].map((v, k) => `<i class="${gl.claims[k] != null ? 'taken' : ''}">${v}${gl.claims[k] != null ? ' · ' + g.players[gl.claims[k]].name : ''}</i>`).join('')}</span></div>`).join('')
    : '<div class="goal"><b>First Garden</b><span>No Goals, Steal or Swap</span></div>';
  $('#mine').innerHTML = gardenHTML(p, true);
  $('#mystats').innerHTML = `<b>${p.name}</b> · ${p.score} pts · ${p.seeds} Seed${p.seeds === 1 ? '' : 's'} · ${trackerHTML(p)}`;
  $('#hand').innerHTML = p.hand.map((s, i) => `<button class="tile ${ui.sel === i ? 'sel' : ''} ${g.roll && g.phase === 'turn' && !B.colorOk(g, s) ? 'dim' : ''}" data-hand="${i}" style="--h:${HUE[s]}">${ICON[s]}<small>${s}</small></button>`).join('') || '<span class="sub">No tiles</span>';
  const first = g.variant === 'first';
  const modes = [['plant', 'Plant', 0], ['trowel', 'Trowel', 2], ['weed', 'Weed', 1], ['shovel', 'Shovel', 1]]
    .concat(first ? [] : [['steal', 'Steal', 2], ['swap', 'Swap', 3]]).concat([['pass', 'Pass', 0]]);
  $('#actions').innerHTML = modes.map(([m, l, c]) => `<button data-mode="${m}" class="${ui.mode === m ? 'on' : ''}" ${!myTurn() || (c && p.seeds < c) ? 'disabled' : ''}>${l}${c ? ` <small>${c}🌰</small>` : ''}</button>`).join('');
  $('#status').innerHTML = statusText();
  $('#rivals').innerHTML = g.players.slice(1).map(o => `<div class="rival ${g.cur === o.i && g.phase === 'turn' ? 'active' : ''} ${o.passed ? 'passed' : ''}">
    <div class="rname"><b>${o.name}</b> ${o.score} pts · ${o.seeds}🌰 · ${o.hand.length} tiles ${o.passed ? '· passed' : ''}<br>${trackerHTML(o)}</div>${gardenHTML(o, false)}</div>`).join('');
  $('#track').innerHTML = g.players.slice().sort((a, b) => b.score - a.score).map(o => `<div><span>${o.name}</span><span class="bar"><i style="width:${Math.min(100, o.score)}%"></i></span><b>${o.score}</b></div>`).join('');
  $('#log').innerHTML = g.log.slice(-9).reverse().map(s => `<div>${s}</div>`).join('');
  $('#bag').textContent = `${g.bag.length} tiles in bag · ${g.weeds} Weeds left · ${g.events.length} Water Events left`;
}
function statusText() {
  if (g.over) return 'Game over.';
  if (g.phase === 'bonus') return 'Bonus Bloom: pick a tile, then any empty cell.';
  const p = B.P(g);
  if (!myTurn()) return g.phase === 'turn' ? `${p.name} is thinking…` : '';
  const m = ui.mode;
  if (m === 'plant') return ui.sel == null ? 'Your turn. Pick a flower that matches a Color die, then a glowing cell.' : 'Tap a glowing cell to plant. Need somewhere else? Use Trowel.';
  if (m === 'trowel') return ui.sel == null ? 'Trowel (2 Seeds): pick a flower, then any empty cell.' : 'Tap any empty cell.';
  if (m === 'weed') return "Weed (1 Seed): tap a glowing empty cell in a rival's garden.";
  if (m === 'shovel') return 'Shovel (1 Seed): tap one of your Weeds, Floods or flowers to remove it.';
  if (m === 'steal') return ui.pick ? 'Now tap a glowing cell in your garden for it.' : "Steal (2 Seeds): tap a rival's flower that matches a Color die.";
  if (m === 'swap') return ui.pick ? "Now tap a rival's flower in a glowing lane." : 'Swap (3 Seeds): tap one of your flowers in the Row, Column and Zone.';
  return '';
}
window.addEventListener('load', () => { $('#setup').hidden = false; });
window.BloomUI = { get g() { return g; }, ui, startGame, render };
})();
