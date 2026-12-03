/* Aba Pistas: catálogo de circuitos (jogos F1 22, F1 23, F1 25 e pacote 2026)
   e a história da Barbeiros em cada um. */

import { html, raw, esc, fmtPts, $, $$, plural } from '../util.js';
import { store, driver, team, teamColor } from '../data.js';
import { allRaces, trackSummary, trackOutline, trackMaps, track, dec } from '../stats.js';
import { fmtLap } from '../telemetry-charts.js';

const GAMES = ['F1 22', 'F1 23', 'F1 25', 'F1 25 · 2026'];
const ui = { game: 'raced' };

export function renderTracks(main) {
  const tracks = store.league.tracks || [];
  const races = allRaces();
  const maps = trackMaps();
  const cal = store.league.calendar || [];
  const stats = new Map(tracks.map(t => [t.id, { races: races.filter(x => x.trackId === t.id) }]));
  const scheduled = new Map();
  for (const c of store.league.championships) for (const r of c.races) if (!r.done && r.trackId && c.status !== 'finished') scheduled.set(r.trackId, { c, r });

  const FILTERS = [['raced', 'Já corridas na Barbeiros'], ['all', 'Todas'], ...GAMES.map(g => [g, g]), ['cal', 'Calendário 2027']];

  main.innerHTML = String(html`
    <section class="page-head">
      <div>
        <h1 class="page-title">Pistas</h1>
        <p class="muted lead">${tracks.length} circuitos: os que já receberam corridas da Barbeiros e os disponíveis nos jogos que a liga usa. Não existe um "F1 26": a temporada 2026 chegou como pacote do F1 25 (com o Madring).</p>
      </div>
    </section>
    <div class="chips track-filters" role="tablist" aria-label="Filtro">
      ${FILTERS.map(([k, l]) => html`<button class="chip ${ui.game === k ? 'on' : ''}" data-g="${k}">${l}</button>`)}
    </div>
    <div id="track-grid" class="track-grid"></div>
  `);

  const draw = () => {
    const calIds = new Set(cal.map(c => c.trackId));
    const list = tracks.filter(t => ui.game === 'all' || (ui.game === 'raced' ? stats.get(t.id).races.length || scheduled.has(t.id)
      : ui.game === 'cal' ? calIds.has(t.id) : t.games.includes(ui.game)));
    list.sort((a, b) => stats.get(b.id).races.length - stats.get(a.id).races.length || a.gp.localeCompare(b.gp));
    $('#track-grid').innerHTML = list.map(t => {
      const rs = stats.get(t.id).races;
      const last = rs[rs.length - 1];
      const lastWin = last?.r.results.find(x => x.pos === 1);
      const wins = {};
      rs.forEach(x => { const w = x.r.results.find(y => y.pos === 1); if (w) wins[w.driverId] = (wins[w.driverId] || 0) + 1; });
      const top = Object.entries(wins).sort((a, b) => b[1] - a[1])[0];
      const sch = scheduled.get(t.id);
      return `<a class="tcard ${rs.length ? '' : 'unraced'}" href="#/pista/${esc(t.id)}">
        <div class="tcard-map">${maps[t.id] ? trackOutline(maps[t.id], { w: 260, h: 140, width: 3 }) : `<span class="tcard-flag">${t.flag}</span>`}</div>
        <div class="tcard-body">
          <span class="tcard-title">${maps[t.id] ? `<span class="flag">${t.flag}</span>` : ''}<b>${esc(t.gp)}</b></span>
          <small class="muted">${esc(t.circuit)} · ${esc(t.city)}</small>
          <span class="tcard-facts"><span>${String(t.lengthKm).replace('.', ',')} km</span>${t.turns ? `<span>${t.turns} curvas</span>` : ''}<span>${rs.length ? plural(rs.length, 'corrida', 'corridas') : 'Inédita na liga'}</span></span>
          ${lastWin ? `<span class="tcard-win"><i style="--tc:${teamColor(lastWin.teamId)}"></i>Última: <b>${esc(lastWin.name)}</b> <small class="muted">${esc(last.c.name)}</small></span>` : ''}
          ${top && top[1] > 1 ? `<span class="tcard-win king">👑 ${esc(driver(top[0])?.name)} · ${top[1]} vitórias</span>` : ''}
          ${sch ? `<span class="tcard-next">Próxima: etapa ${sch.r.round} de ${esc(sch.c.name)}</span>` : ''}
          <span class="game-badges">${GAMES.map(g => `<i class="${t.games.includes(g) ? 'on' : ''}" title="${t.games.includes(g) ? 'Disponível' : 'Fora'} no ${g}">${g.replace('F1 25 · 2026', '2026')}</i>`).join('')}</span>
        </div></a>`;
    }).join('') || '<p class="muted">Nenhuma pista neste filtro.</p>';
  };
  $$('[data-g]').forEach(b => b.addEventListener('click', () => {
    ui.game = b.dataset.g; $$('[data-g]').forEach(x => x.classList.toggle('on', x === b)); draw();
  }));
  draw();
}

const RANK_COLS = [
  ['wins', 'V'], ['podiums', 'Pód'], ['poles', 'Pol'], ['fastestLaps', 'VR'], ['starts', 'Corr.'], ['points', 'Pts'], ['avgFinish', 'Média'], ['bestFinish', 'Melhor'],
];

export function renderTrack(main, id) {
  const t = track(id);
  if (!t) { main.innerHTML = '<section class="empty"><h1>Pista não encontrada</h1><p><a href="#/pistas">Ver todas as pistas</a></p></section>'; return; }
  const S = trackSummary(id);
  const rs = S.races;
  const winners = new Set(rs.map(x => x.r.results.find(y => y.pos === 1)?.driverId).filter(Boolean));
  const leader = (k) => [...S.drivers].filter(d => d[k] > 0).sort((a, b) => b[k] - a[k] || a.avgFinish - b.avgFinish)[0];
  const lw = leader('wins'), lp = leader('poles'), lfl = leader('fastestLaps'), lpod = leader('podiums');
  const tie = (d, k) => { const n = d ? S.drivers.filter(x => x.id !== d.id && x[k] === d[k]).length : 0; return n ? ` · empatado com mais ${n}` : ''; };
  const upcoming = store.league.championships.flatMap(c => c.races.filter(r => r.trackId === id && !r.done).map(r => ({ c, r })));
  const avgField = rs.length ? rs.reduce((n, x) => n + x.r.results.length, 0) / rs.length : 0;
  const dnfs = rs.reduce((n, x) => n + x.r.results.filter(y => y.status === 'DNF').length, 0);

  const recRow = (label, rec, val) => rec ? html`<tr>
      <th scope="row">${label}</th>
      <td><span class="team-dot" style="--tc:${teamColor(rec.teamId)}"></span><a href="#/piloto/${rec.driverId}">${driver(rec.driverId)?.name || '?'}</a></td>
      <td class="num rec-time">${val}</td>
      <td><a href="#/corrida/${rec.x.r.id}">${rec.x.c.name}</a> <small class="muted">${rec.x.c.game || ''}</small></td></tr>` : '';
  const LR = S.lapRecords;
  const hasTimes = LR.quali.length || LR.race.length || LR.speed.length;

  main.innerHTML = String(html`
    <nav class="crumbs"><a href="#/pistas">Pistas</a> <span aria-hidden="true">/</span> ${t.city}</nav>
    <section class="track-hero">
      <div class="track-hero-text">
        <span class="race-flag">${t.flag}</span>
        <div>
          <h1 class="page-title">${t.gp}</h1>
          <p class="muted">${t.circuit}, ${t.city} (${t.country})</p>
          <p class="game-badges big">${GAMES.map(g => html`<i class="${t.games.includes(g) ? 'on' : ''}">${g}</i>`)}</p>
          ${t.variant ? html`<p class="small-note muted">${t.variant}.</p>` : ''}
        </div>
      </div>
      <div class="track-hero-map">${S.map ? raw(trackOutline(S.map, { w: 420, h: 260, width: 5 })) : html`<p class="muted map-missing">O desenho do traçado aparece quando houver telemetria importada desta pista.</p>`}</div>
    </section>

    <section class="tiles">
      ${[['Extensão (km)', String(t.lengthKm).replace('.', ',')], ['Curvas', t.turns ?? '—'], ['Voltas no GP real', t.laps ?? '—'], ['Primeiro GP de F1', t.firstGp ?? '—'], ['Tipo', t.type]].map(([l, v]) => html`<div class="tile"><span class="tile-v ${String(v).length > 8 ? 'sm' : ''}">${v}</span><span class="tile-l">${l}</span></div>`)}
    </section>

    ${rs.length ? html`
    <section class="block">
      <h2>A Barbeiros em ${t.city}</h2>
      <div class="kpis">
        ${kpi(rs.length, plural(rs.length, 'corrida disputada', 'corridas disputadas').replace(/^\d+ /, ''))}
        ${kpi(winners.size, winners.size === 1 ? 'vencedor diferente' : 'vencedores diferentes')}
        ${lw ? kpiDriver('Maior vencedor', lw, plural(lw.wins, 'vitória', 'vitórias') + tie(lw, 'wins')) : ''}
        ${lp ? kpiDriver('Rei da pole', lp, plural(lp.poles, 'pole', 'poles') + tie(lp, 'poles')) : ''}
        ${lfl ? kpiDriver('Mais voltas rápidas', lfl, plural(lfl.fastestLaps, 'volta rápida', 'voltas rápidas') + tie(lfl, 'fastestLaps')) : ''}
        ${lpod ? kpiDriver('Mais pódios', lpod, plural(lpod.podiums, 'pódio', 'pódios') + tie(lpod, 'podiums')) : ''}
        ${kpi(dec(avgField, 1), 'pilotos por corrida (média)')}
        ${kpi(dnfs, 'abandonos no total')}
      </div>
    </section>

    <section class="block">
      <div class="block-head"><h2>Recordes no nosso banco de dados</h2><p class="hint">Tempos vêm da telemetria (Pits n' Giggles) e das classificações com tempo cadastrado. Jogos diferentes têm carros diferentes, por isso o jogo aparece ao lado.</p></div>
      ${hasTimes ? html`<div class="table-scroll"><table class="tbl rec-tbl">
        <thead><tr><th>Recorde</th><th>Piloto</th><th class="num">Marca</th><th>Onde</th></tr></thead>
        <tbody>
          ${recRow('Volta mais rápida em classificação', LR.quali[0], LR.quali[0] && fmtLap(LR.quali[0].ms))}
          ${recRow('Volta mais rápida em corrida', LR.race[0], LR.race[0] && fmtLap(LR.race[0].ms))}
          ${recRow('Velocidade máxima', LR.speed[0], LR.speed[0] && LR.speed[0].kmh + ' km/h')}
          ${recRow('Melhor setor 1', LR.s1[0], LR.s1[0] && (LR.s1[0].ms / 1000).toFixed(3) + 's')}
          ${recRow('Melhor setor 2', LR.s2[0], LR.s2[0] && (LR.s2[0].ms / 1000).toFixed(3) + 's')}
          ${recRow('Melhor setor 3', LR.s3[0], LR.s3[0] && (LR.s3[0].ms / 1000).toFixed(3) + 's')}
          ${LR.s1[0] && LR.s2[0] && LR.s3[0] ? html`<tr class="ideal"><th scope="row">Volta ideal (soma dos melhores setores)</th><td colspan="2" class="num rec-time">${fmtLap(LR.s1[0].ms + LR.s2[0].ms + LR.s3[0].ms)}</td><td class="muted">combinação de pilotos</td></tr>` : ''}
        </tbody></table></div>
        ${LR.race.length > 1 ? html`<h3 class="sub">Melhores voltas de corrida</h3>${raw(lapBoard(uniqueBy(LR.race), (r) => fmtLap(r.ms), (r, best) => r.ms === best.ms ? '' : '+' + ((r.ms - best.ms) / 1000).toFixed(3)))}` : ''}
        ${LR.speed.length > 1 ? html`<h3 class="sub">Velocidade máxima por piloto</h3>${raw(speedBoard(uniqueBy(LR.speed)))}` : ''}`
      : html`<p class="muted empty small">Ainda não há tempos registrados nesta pista. Eles aparecem quando a telemetria da corrida é importada ou quando a classificação é lançada com tempo.</p>`}
    </section>

    <section class="block">
      <div class="block-head"><h2>Ranking da pista</h2><p class="hint">Clique no título de uma coluna para ordenar.</p></div>
      <div id="track-rank"></div>
    </section>

    ${S.teamWins.length ? html`<section class="block">
      <h2>Vitórias por equipe</h2>
      <div class="hbars">${S.teamWins.map(tw => html`<div class="hbar"><span class="hbar-l"><span class="team-dot" style="--tc:${tw.color}"></span>${tw.name}</span>
        <span class="hbar-t"><i style="width:${(tw.wins / S.teamWins[0].wins) * 100}%;--tc:${tw.color}"></i></span><b>${tw.wins}</b></div>`)}</div>
    </section>` : ''}

    <section class="block">
      <h2>Todas as corridas aqui</h2>
      <ol class="race-list hist-list">${[...rs].reverse().map(x => {
        const by = (p) => x.r.results.find(y => y.pos === p);
        const pole = x.r.results.find(y => y.pole); const fl = x.r.results.find(y => y.fl);
        const tel = store.league.telemetryStats?.[x.r.id]?.race;
        const bl = tel ? [...tel.cars].filter(c => c.bestLapMs).sort((p, q) => p.bestLapMs - q.bestLapMs)[0] : null;
        return html`<li class="race-row"><a href="#/corrida/${x.r.id}">
          <span class="hl-season"><b>${x.c.name}</b><small>Etapa ${x.r.round} · ${x.c.game || ''}</small></span>
          <span class="hl-podium">${[1, 2, 3].map(p => { const d = by(p); return d ? html`<span class="hp p${p}" style="--tc:${teamColor(d.teamId)}"><i>${p}</i>${d.name}</span>` : ''; })}</span>
          <span class="hl-extra">${pole ? html`<small><i class="mk pole"></i> ${pole.name}</small>` : ''}${fl ? html`<small><i class="mk fl"></i> ${fl.name}</small>` : ''}${bl ? html`<small>⏱ ${fmtLap(bl.bestLapMs)}</small>` : ''}${tel?.weather ? html`<small>${weatherPt(tel.weather)}</small>` : ''}</span>
        </a></li>`;
      })}</ol>
    </section>` : html`<section class="empty small"><p>A Barbeiros ainda não correu em ${t.city}.</p></section>`}

    ${upcoming.length ? html`<section class="block"><h2>Próximas corridas aqui</h2>
      <ul class="plain">${upcoming.map(u => html`<li><a href="#/corrida/${u.r.id}">${u.c.name}, etapa ${u.r.round}</a></li>`)}</ul></section>` : ''}
  `);

  if (rs.length) {
    let key = 'wins';
    const asc = (k) => k === 'avgFinish' || k === 'bestFinish';
    const draw = () => {
      const rows = [...S.drivers].sort((a, b) => {
        const va = a[key] ?? (asc(key) ? 99 : -1), vb = b[key] ?? (asc(key) ? 99 : -1);
        return (asc(key) ? va - vb : vb - va) || b.wins - a.wins || b.podiums - a.podiums || a.name.localeCompare(b.name);
      });
      $('#track-rank').innerHTML = `<div class="table-scroll"><table class="tbl sortable">
        <thead><tr><th class="pos">#</th><th>Piloto</th>${RANK_COLS.map(([k, l]) => `<th class="num"><button data-k="${k}" class="${k === key ? 'on' : ''}">${l}</button></th>`).join('')}</tr></thead>
        <tbody>${rows.map((d, i) => `<tr><td class="pos">${i + 1}</td><td><span class="team-dot" style="--tc:${teamColor(d.lastTeamId)}"></span><a href="#/piloto/${esc(d.id)}">${esc(d.name)}</a></td>
          ${RANK_COLS.map(([k]) => `<td class="num ${k === key ? 'sorted' : ''}">${k === 'avgFinish' ? dec(d[k]) : k === 'bestFinish' ? (d[k] ? 'P' + d[k] : '—') : k === 'points' ? fmtPts(d[k]) : d[k]}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      $$('#track-rank th button').forEach(b => b.addEventListener('click', () => { key = b.dataset.k; draw(); }));
    };
    draw();
  }
}

function kpi(v, l) { return html`<div class="kpi"><b>${v}</b><span>${l}</span></div>`; }
function kpiDriver(l, d, v) {
  return html`<a class="kpi drv" href="#/piloto/${d.id}" style="--tc:${teamColor(d.lastTeamId)}"><small>${l}</small><b>${d.name}</b><span>${v}</span></a>`;
}
function uniqueBy(list) {
  const seen = new Set();
  return list.filter(r => { if (seen.has(r.driverId)) return false; seen.add(r.driverId); return true; });
}
function lapBoard(list, fmt, gap) {
  const best = list[0];
  return `<ol class="lap-board">${list.slice(0, 10).map((r, i) => `<li><span class="lb-p">${i + 1}</span><span class="team-dot" style="--tc:${teamColor(r.teamId)}"></span><a href="#/piloto/${esc(r.driverId)}">${esc(driver(r.driverId)?.name || '?')}</a><b>${fmt(r)}</b><small class="muted">${gap(r, best)}</small><small class="muted">${esc(r.x.c.name)}</small></li>`).join('')}</ol>`;
}
function speedBoard(list) {
  const max = list[0].kmh, min = Math.min(...list.map(r => r.kmh)) - 5;
  return `<div class="hbars">${list.slice(0, 12).map(r => `<div class="hbar"><span class="hbar-l"><span class="team-dot" style="--tc:${teamColor(r.teamId)}"></span>${esc(driver(r.driverId)?.name || '?')}</span>
    <span class="hbar-t"><i style="width:${((r.kmh - min) / (max - min || 1)) * 100}%;--tc:${teamColor(r.teamId)}"></i></span><b>${r.kmh} km/h</b></div>`).join('')}</div>`;
}
function weatherPt(w) {
  return ({ Clear: '☀️ Céu limpo', 'Light Cloud': '🌤 Poucas nuvens', Overcast: '☁️ Nublado', 'Light Rain': '🌦 Chuva fraca', 'Heavy Rain': '🌧 Chuva forte', Storm: '⛈ Tempestade' })[w] || w;
}
