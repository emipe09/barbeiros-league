/* Aba Pilotos: todos os pilotos que já correram + comparação (versus). */

import { html, raw, esc, fmtPts, initials, $, $$, cellClass } from '../util.js';
import { store, driver, team, teamColor } from '../data.js';
import { allRaces, filterRaces, driverStats, headToHead, driversIn, seriesList, track, pct, dec } from '../stats.js';

const ui = { q: '', show: 'all', sort: 'titles', pick: [] };

function scopeLabel(f) {
  const parts = [];
  if (f.champId) parts.push(store.league.championships.find(c => c.id === f.champId)?.name);
  else if (f.series) parts.push(`Liga: ${f.series}`);
  else parts.push('Todos os tempos');
  if (f.trackId) parts.push(track(f.trackId)?.gp);
  return parts.filter(Boolean).join(' · ');
}

/* ---------------- Lista ---------------- */
export function renderDrivers(main) {
  const ids = driversIn();
  const all = ids.map(id => driverStats(id));
  const active = new Set(store.league.drivers.filter(d => d.active).map(d => d.id));
  const cur = store.league.championships.find(c => c.status === 'active');
  const inCurrent = new Set(cur ? cur.standings.map(s => s.id) : []);

  const SORTS = [
    ['titles', 'Títulos'], ['wins', 'Vitórias'], ['podiums', 'Pódios'], ['points', 'Pontos'],
    ['starts', 'Corridas'], ['winPct', '% de vitórias'], ['name', 'Nome'],
  ];

  main.innerHTML = String(html`
    <section class="page-head">
      <div>
        <h1 class="page-title">Pilotos</h1>
        <p class="muted lead">${all.length} pilotos já largaram na Barbeiros. Toque num piloto para ver a carreira, ou marque dois para comparar.</p>
      </div>
      <a class="btn primary" href="#/versus">Comparar pilotos</a>
    </section>
    <div class="toolbar">
      <input type="search" id="drv-q" placeholder="Buscar piloto…" value="${ui.q}" aria-label="Buscar piloto" />
      <div class="seg" role="tablist" aria-label="Mostrar">
        <button class="seg-btn ${ui.show === 'all' ? 'on' : ''}" data-show="all">Todos</button>
        <button class="seg-btn ${ui.show === 'current' ? 'on' : ''}" data-show="current">Grid atual</button>
      </div>
      <label class="inline-field">Ordenar por
        <select id="drv-sort">${SORTS.map(([k, l]) => html`<option value="${k}" ${k === ui.sort ? 'selected' : ''}>${l}</option>`)}</select>
      </label>
    </div>
    <div id="drv-grid" class="driver-grid"></div>
    <div id="cmp-bar" class="cmp-bar" hidden></div>
  `);

  const draw = () => {
    const q = ui.q.trim().toLowerCase();
    let rows = all.filter(s => (!q || s.name.toLowerCase().includes(q)) && (ui.show === 'all' || inCurrent.has(s.id)));
    rows.sort((a, b) => ui.sort === 'name' ? a.name.localeCompare(b.name)
      : (b[ui.sort] - a[ui.sort]) || (b.wins - a.wins) || (b.points - a.points) || a.name.localeCompare(b.name));
    $('#drv-grid').innerHTML = rows.length ? rows.map(s => {
      const color = teamColor(s.lastTeamId);
      const picked = ui.pick.includes(s.id);
      const seasons = store.league.championships.filter(c => s.seasons.has(c.id));
      return `<article class="dcard ${picked ? 'picked' : ''}" style="--tc:${color}">
        <a class="dcard-main" href="#/piloto/${esc(s.id)}">
          <span class="avatar sm">${esc(initials(s.name))}</span>
          <span class="dcard-id"><b>${esc(s.name)}</b><small>${esc(team(s.lastTeamId)?.name || 'Sem equipe')}${inCurrent.has(s.id) ? '' : active.has(s.id) ? '' : ' · inativo'}</small></span>
          ${s.titles ? `<span class="crown" title="${s.titles} título(s)">${'★'.repeat(Math.min(s.titles, 5))}</span>` : ''}
        </a>
        <dl class="dcard-stats">
          <div><dt>Corridas</dt><dd>${s.starts}</dd></div>
          <div><dt>Vitórias</dt><dd>${s.wins}</dd></div>
          <div><dt>Pódios</dt><dd>${s.podiums}</dd></div>
          <div><dt>Poles</dt><dd>${s.poles}</dd></div>
          <div><dt>Pontos</dt><dd>${fmtPts(s.points)}</dd></div>
        </dl>
        <div class="dcard-foot">
          <span class="season-dots">${seasons.map(c => `<i title="${esc(c.name)}"></i>`).join('')} <small>${s.nSeasons} temp.</small></span>
          <button class="btn sm ${picked ? 'primary' : 'ghost'}" data-pick="${esc(s.id)}" aria-pressed="${picked}">${picked ? '✓ Comparando' : '+ Comparar'}</button>
        </div>
      </article>`;
    }).join('') : '<p class="muted">Nenhum piloto encontrado.</p>';
    $$('#drv-grid [data-pick]').forEach(b => b.addEventListener('click', () => {
      const id = b.dataset.pick;
      ui.pick = ui.pick.includes(id) ? ui.pick.filter(x => x !== id) : [...ui.pick, id].slice(-2);
      draw();
    }));
    const bar = $('#cmp-bar');
    bar.hidden = !ui.pick.length;
    bar.innerHTML = ui.pick.length ? `<span>${ui.pick.map(id => `<b>${esc(driver(id)?.name)}</b>`).join(' <i>vs</i> ')}${ui.pick.length < 2 ? ' <small class="muted">marque mais um</small>' : ''}</span>
      <span class="actions"><button class="btn sm ghost" id="cmp-clear">Limpar</button>
      <a class="btn sm primary ${ui.pick.length < 2 ? 'disabled' : ''}" href="#/versus/${ui.pick.map(encodeURIComponent).join('/')}">Comparar</a></span>` : '';
    $('#cmp-clear')?.addEventListener('click', () => { ui.pick = []; draw(); });
  };
  $('#drv-q').addEventListener('input', (e) => { ui.q = e.target.value; draw(); });
  $('#drv-sort').addEventListener('change', (e) => { ui.sort = e.target.value; draw(); });
  $$('[data-show]').forEach(b => b.addEventListener('click', () => {
    ui.show = b.dataset.show; $$('[data-show]').forEach(x => x.classList.toggle('on', x === b)); draw();
  }));
  draw();
}

/* ---------------- Versus ---------------- */
const vs = { mode: 'all', series: '', champId: '', trackId: '' };

export function renderVersus(main, a, b) {
  const ids = driversIn();
  const byName = ids.map(id => ({ id, name: driver(id)?.name || id })).sort((x, y) => x.name.localeCompare(y.name));
  if (!a || !ids.includes(a)) a = ui.pick[0] || topTwo()[0];
  if (!b || !ids.includes(b) || b === a) b = (ui.pick[1] && ui.pick[1] !== a) ? ui.pick[1] : topTwo().find(x => x !== a);
  const series = seriesList();
  const tracksRaced = [...new Set(allRaces().map(x => x.trackId).filter(Boolean))].map(track).filter(Boolean).sort((x, y) => x.gp.localeCompare(y.gp));

  const f = {
    series: vs.mode === 'series' ? (vs.series || series[0]?.name) : '',
    champId: vs.mode === 'season' ? (vs.champId || store.champId) : '',
    trackId: vs.trackId,
  };
  const races = filterRaces(f);
  const A = driverStats(a, races), B = driverStats(b, races);
  const H = headToHead(a, b, races);
  const ca = teamColor(A.lastTeamId || driverStats(a).lastTeamId), cb = teamColor(B.lastTeamId || driverStats(b).lastTeamId);
  const cbFix = ca.toLowerCase() === cb.toLowerCase() ? '#1f3a93' : cb;

  const opt = (sel) => byName.map(d => html`<option value="${d.id}" ${d.id === sel ? 'selected' : ''}>${d.name}</option>`);

  // Linhas da comparação: [rótulo, valorA, valorB, formato, maior é melhor?]
  const L = [
    ['Títulos', A.titles, B.titles, String, true],
    ['Corridas', A.starts, B.starts, String, true],
    ['Vitórias', A.wins, B.wins, String, true],
    ['Pódios', A.podiums, B.podiums, String, true],
    ['Poles', A.poles, B.poles, String, true],
    ['Voltas rápidas', A.fastestLaps, B.fastestLaps, String, true],
    ['Pontos', A.points, B.points, fmtPts, true],
    ['Pontos por corrida', A.ptsPerRace, B.ptsPerRace, (v) => dec(v, 2), true],
    ['% de vitórias', A.winPct, B.winPct, pct, true],
    ['% de pódios', A.podiumPct, B.podiumPct, pct, true],
    ['Top 5', A.top5, B.top5, String, true],
    ['Chegada média', A.avgFinish, B.avgFinish, (v) => dec(v), false],
    ['Grid médio', A.avgGrid, B.avgGrid, (v) => dec(v), false],
    ['Melhor resultado', A.bestFinish, B.bestFinish, (v) => v ? 'P' + v : '—', false],
    ['Posições ganhas (média)', A.avgGained, B.avgGained, (v) => v == null ? '—' : (v > 0 ? '+' : '') + dec(v), true],
    ['Hat-tricks (pole + vitória + VR)', A.hatTricks, B.hatTricks, String, true],
    ['Abandonos', A.dnfs, B.dnfs, String, false],
    ['Maior sequência de vitórias', A.winStreak.n, B.winStreak.n, String, true],
    ['Maior sequência de pódios', A.podiumStreak.n, B.podiumStreak.n, String, true],
    ['Maior sequência nos pontos', A.pointsStreak.n, B.pointsStreak.n, String, true],
  ];
  const better = (va, vb, hi) => (va == null || vb == null || va === vb) ? 0 : ((va > vb) === hi ? -1 : 1);
  const share = (x, y) => (x + y) ? Math.round((x / (x + y)) * 100) : 50;

  // Temporada a temporada (só no escopo atual)
  const seasonIds = [...new Set(races.map(x => x.c.id))];
  const perSeason = seasonIds.map(cid => {
    const rr = races.filter(x => x.c.id === cid);
    const c = rr[0].c;
    const sa = c.standings.find(s => s.id === a), sb = c.standings.find(s => s.id === b);
    const h = headToHead(a, b, rr);
    return { c, sa, sb, h, A: driverStats(a, rr), B: driverStats(b, rr) };
  }).filter(x => x.A.starts || x.B.starts);

  main.innerHTML = String(html`
    <nav class="crumbs"><a href="#/pilotos">Pilotos</a> <span aria-hidden="true">/</span> Comparar</nav>
    <h1 class="page-title">Versus</h1>

    <section class="vs-pick">
      <label class="vs-side" style="--tc:${ca}"><span class="avatar">${initials(A.name)}</span>
        <select id="vs-a" aria-label="Piloto A">${opt(a)}</select></label>
      <button class="vs-swap btn ghost" id="vs-swap" title="Inverter" aria-label="Inverter pilotos">⇄</button>
      <label class="vs-side right" style="--tc:${cbFix}"><select id="vs-b" aria-label="Piloto B">${opt(b)}</select>
        <span class="avatar">${initials(B.name)}</span></label>
    </section>

    <section class="vs-scope">
      <div class="seg" role="tablist" aria-label="Escopo">
        <button class="seg-btn ${vs.mode === 'all' ? 'on' : ''}" data-mode="all">Todos os tempos</button>
        <button class="seg-btn ${vs.mode === 'series' ? 'on' : ''}" data-mode="series">Uma liga</button>
        <button class="seg-btn ${vs.mode === 'season' ? 'on' : ''}" data-mode="season">Um campeonato</button>
      </div>
      ${vs.mode === 'series' ? html`<select id="vs-series" aria-label="Liga">${series.map(s => html`<option ${s.name === f.series ? 'selected' : ''}>${s.name}</option>`)}</select>` : ''}
      ${vs.mode === 'season' ? html`<select id="vs-champ" aria-label="Campeonato">${[...store.league.championships].reverse().map(c => html`<option value="${c.id}" ${c.id === f.champId ? 'selected' : ''}>${c.name}</option>`)}</select>` : ''}
      <select id="vs-track" aria-label="Pista"><option value="">Todas as pistas</option>${tracksRaced.map(t => html`<option value="${t.id}" ${t.id === vs.trackId ? 'selected' : ''}>${t.flag} ${t.gp}</option>`)}</select>
    </section>
    <p class="muted scope-note">${scopeLabel(f)}: ${races.length} corridas no recorte, ${H.races} com os dois no grid.</p>

    <section class="duel" style="--ca:${ca};--cb:${cbFix}">
      <div class="duel-name a"><a href="#/piloto/${a}">${A.name}</a><small>${team(A.lastTeamId)?.name || ''}</small></div>
      <div class="duel-score"><b>${H.aheadA}</b><span>×</span><b>${H.aheadB}</b><small>chegou à frente</small></div>
      <div class="duel-name b"><a href="#/piloto/${b}">${B.name}</a><small>${team(B.lastTeamId)?.name || ''}</small></div>
      ${H.races ? html`
      <div class="duel-bars">
        ${duelBar('Na corrida', H.aheadA, H.aheadB)}
        ${H.qN ? duelBar('Na classificação', H.qA, H.qB) : ''}
        ${duelBar('Pontos nas corridas em comum', H.ptsA, H.ptsB, fmtPts)}
      </div>` : html`<p class="muted duel-empty">Os dois nunca largaram juntos neste recorte.</p>`}
    </section>

    <section class="block">
      <h2>Números lado a lado</h2>
      <div class="vs-table" style="--ca:${ca};--cb:${cbFix}">
        ${L.map(([label, va, vb, fmt, hi]) => {
          const w = better(va, vb, hi);
          const na = typeof va === 'number' ? Math.abs(va) : 0, nb = typeof vb === 'number' ? Math.abs(vb) : 0;
          const sa = hi ? share(na, nb) : share(nb, na);
          return html`<div class="vs-row">
            <span class="vs-v a ${w === -1 ? 'win' : ''}">${fmt(va)}</span>
            <span class="vs-l">${label}<span class="vs-meter"><i class="a" style="width:${sa}%"></i><i class="b" style="width:${100 - sa}%"></i></span></span>
            <span class="vs-v b ${w === 1 ? 'win' : ''}">${fmt(vb)}</span></div>`;
        })}
      </div>
    </section>

    ${perSeason.length > 1 || (perSeason.length && !f.champId) ? html`<section class="block">
      <h2>Campeonato a campeonato</h2>
      <div class="table-scroll"><table class="tbl vs-seasons">
        <thead><tr><th>Campeonato</th><th class="num">${A.name}</th><th class="num">Confronto</th><th class="num">${B.name}</th></tr></thead>
        <tbody>${perSeason.map(p => html`<tr>
          <td><a href="#/temporada/${p.c.id}">${p.c.name}</a> <small class="muted">${p.c.game || ''}</small></td>
          <td class="num">${p.sa ? html`<b>${p.sa.position}º</b> · ${fmtPts(p.A.points)} pts · ${p.A.wins}V` : '—'}</td>
          <td class="num"><span class="h2h-pill ${p.h.aheadA > p.h.aheadB ? 'a' : p.h.aheadB > p.h.aheadA ? 'b' : ''}">${p.h.races ? `${p.h.aheadA} × ${p.h.aheadB}` : '—'}</span></td>
          <td class="num">${p.sb ? html`<b>${p.sb.position}º</b> · ${fmtPts(p.B.points)} pts · ${p.B.wins}V` : '—'}</td></tr>`)}</tbody>
      </table></div>
    </section>` : ''}

    ${H.rows.length ? html`<section class="block">
      <div class="block-head"><h2>Corrida a corrida</h2><p class="hint">Só as corridas com os dois no grid. Verde = chegou na frente.</p></div>
      <ol class="duel-strip">${H.rows.map(row => html`<li>
        <a href="#/corrida/${row.x.r.id}" title="${row.x.r.name} (${row.x.c.name})">
          <span class="flag">${row.x.r.flag || '🏁'}</span>
          <small class="ds-ch">${shortChamp(row.x.c)}</small>
          <b class="ds ${row.w === 'a' ? 'ahead' : ''} ${cellClass(row.ra)}">${row.ra.pos ?? row.ra.status}</b>
          <b class="ds ${row.w === 'b' ? 'ahead' : ''} ${cellClass(row.rb)}">${row.rb.pos ?? row.rb.status}</b>
          ${row.qa && row.qb ? html`<small class="ds-q">Q ${row.qa.pos}·${row.qb.pos}</small>` : html`<small class="ds-q"></small>`}
        </a></li>`)}</ol>
      <p class="hint ds-legend"><span><i class="sw" style="background:${ca}"></i>${A.name} (linha de cima)</span><span><i class="sw" style="background:${cbFix}"></i>${B.name} (linha de baixo)</span></p>
    </section>` : ''}
  `);

  const go = (na, nb) => { location.hash = `#/versus/${encodeURIComponent(na)}/${encodeURIComponent(nb)}`; };
  $('#vs-a').addEventListener('change', (e) => go(e.target.value, e.target.value === b ? a : b));
  $('#vs-b').addEventListener('change', (e) => go(e.target.value === a ? b : a, e.target.value));
  $('#vs-swap').addEventListener('click', () => go(b, a));
  $$('[data-mode]').forEach(btn => btn.addEventListener('click', () => { vs.mode = btn.dataset.mode; renderVersus(main, a, b); }));
  $('#vs-series')?.addEventListener('change', (e) => { vs.series = e.target.value; renderVersus(main, a, b); });
  $('#vs-champ')?.addEventListener('change', (e) => { vs.champId = e.target.value; renderVersus(main, a, b); });
  $('#vs-track').addEventListener('change', (e) => { vs.trackId = e.target.value; renderVersus(main, a, b); });
}

function shortChamp(c) {
  const m = /(\d+)\s*(?:-|$)/.exec(c.name.replace(/F1\s*20\d\d/i, ''));
  if (/league/i.test(c.name) && m) return 'BL' + m[1];
  return c.season || c.name.slice(0, 4);
}

function duelBar(label, x, y, fmt = String) {
  const t = x + y;
  const pa = t ? (x / t) * 100 : 50;
  return raw(`<div class="dbar"><span class="dbar-v">${esc(fmt(x))}</span><div class="dbar-track"><i class="a" style="width:${pa}%"></i><i class="b" style="width:${100 - pa}%"></i><em>${esc(label)}</em></div><span class="dbar-v">${esc(fmt(y))}</span></div>`);
}

function topTwo() {
  return store.league.history.drivers.slice(0, 2).map(d => d.driverId);
}
