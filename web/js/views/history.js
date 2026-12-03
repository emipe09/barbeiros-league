/* Hall da fama: campeões, recordes, rankings, mapa de vitórias e tabelas de todos os tempos. */

import { html, raw, fmtPts, $, $$, esc, initials, plural } from '../util.js';
import { store, driver, teamColor } from '../data.js';
import { allRaces, driverStats, driversIn, pct, dec } from '../stats.js';

const MIN = 5; // corridas mínimas para recordes de média/percentual

const RANKS = [
  ['titles', 'Títulos', String],
  ['wins', 'Vitórias', String],
  ['podiums', 'Pódios', String],
  ['poles', 'Poles', String],
  ['fastestLaps', 'Voltas rápidas', String],
  ['points', 'Pontos', fmtPts],
  ['starts', 'Corridas', String],
  ['winPct', '% vitórias', pct, true],
  ['podiumPct', '% pódios', pct, true],
  ['ptsPerRace', 'Pts/corrida', (v) => dec(v, 2), true],
  ['avgFinish', 'Chegada média', (v) => dec(v), true, true],
  ['hatTricks', 'Hat-tricks', String],
  ['dnfs', 'Abandonos', String],
];

const COLS = [
  ['titles', 'Títulos'], ['points', 'Pts'], ['wins', 'V'], ['podiums', 'Pód'], ['poles', 'Pol'], ['fastestLaps', 'VR'],
  ['starts', 'Corr.'], ['winPct', '%V'], ['podiumPct', '%Pód'], ['ptsPerRace', 'Pts/C'], ['avgFinish', 'Média'], ['dnfs', 'Aband.'], ['nSeasons', 'Temp.'],
];

export function renderHistory(main) {
  const h = store.league.history;
  const races = allRaces();
  const all = driversIn(races).map(id => driverStats(id, races));
  const champs = store.league.championships;
  const finished = champs.filter(c => c.status === 'finished');
  const eligible = all.filter(d => d.starts >= MIN);

  const best = (list, k, asc = false) => [...list].filter(d => d[k] != null && (asc || d[k] > 0)).sort((a, b) => asc ? a[k] - b[k] : b[k] - a[k])[0];
  const by = (list, f) => [...list].sort((a, b) => f(b) - f(a))[0];

  // Recordes de temporada
  const seasonRows = champs.map(c => {
    const done = c.races.filter(r => r.done);
    const winners = new Set(done.map(r => r.results.find(x => x.pos === 1)?.driverId).filter(Boolean));
    const [p1, p2] = c.standings;
    const mostWins = [...c.standings].sort((a, b) => b.wins - a.wins)[0];
    const mostPoles = [...c.standings].sort((a, b) => b.poles - a.poles)[0];
    const dnf = done.reduce((n, r) => n + r.results.filter(x => x.status === 'DNF').length, 0);
    const field = done.length ? done.reduce((n, r) => n + r.results.length, 0) / done.length : 0;
    return { c, done: done.length, winners: winners.size, p1, p2, margin: p1 && p2 ? p1.points - p2.points : null, mostWins, mostPoles, dnf, field };
  });
  const fin = seasonRows.filter(s => s.c.status === 'finished' && s.p1);
  const seasonPts = by(fin, s => s.p1.points);
  const seasonWins = (() => { let b = null; for (const s of seasonRows) for (const d of s.c.standings) if (!b || d.wins > b.d.wins) b = { d, c: s.c }; return b; })();
  const bigMargin = by(fin.filter(s => s.margin != null), s => s.margin);
  const tight = [...fin].filter(s => s.margin != null).sort((a, b) => a.margin - b.margin)[0];
  const comeback = by(all.filter(d => d.bestComeback && d.bestComeback.n > 0), d => d.bestComeback.n);

  const rec = (label, d, value, note) => d ? { label, id: d.id ?? d.driverId, name: d.name, value, note } : null;
  // Recorde dividido: mostra quem empata no valor
  const recTop = (label, list, k, fmt = String, note = '', asc = false) => {
    const d = best(list, k, asc);
    if (!d) return null;
    const ties = list.filter(x => x.id !== d.id && x[k] === d[k]).map(x => x.name);
    const tieNote = ties.length ? `empatado com ${ties.slice(0, 3).join(', ')}${ties.length > 3 ? ` e mais ${ties.length - 3}` : ''}` : '';
    return rec(label, d, fmt(d[k]), [note, tieNote].filter(Boolean).join(' · '));
  };
  const records = [
    recTop('Mais títulos', all, 'titles'),
    recTop('Mais vitórias', all, 'wins'),
    recTop('Mais pódios', all, 'podiums'),
    recTop('Mais poles', all, 'poles'),
    recTop('Mais voltas rápidas', all, 'fastestLaps'),
    recTop('Mais pontos na carreira', all, 'points', fmtPts),
    recTop('Mais corridas', all, 'starts'),
    recTop('Mais hat-tricks', all, 'hatTricks', String, 'pole + vitória + volta rápida'),
    recTop('Maior % de vitórias', eligible, 'winPct', pct, `mín. ${MIN} corridas`),
    recTop('Melhor chegada média', eligible, 'avgFinish', (v) => dec(v), `mín. ${MIN} corridas`, true),
    (() => { const d = by(all, x => x.winStreak.n); return d?.winStreak.n > 1 ? rec('Maior sequência de vitórias', d, d.winStreak.n, streakNote(d.winStreak)) : null; })(),
    (() => { const d = by(all, x => x.podiumStreak.n); return d?.podiumStreak.n > 1 ? rec('Maior sequência de pódios', d, d.podiumStreak.n, streakNote(d.podiumStreak)) : null; })(),
    (() => { const d = by(all, x => x.pointsStreak.n); return d?.pointsStreak.n > 1 ? rec('Maior sequência nos pontos', d, d.pointsStreak.n, streakNote(d.pointsStreak)) : null; })(),
    seasonPts ? rec('Mais pontos numa temporada', seasonPts.p1, fmtPts(seasonPts.p1.points), seasonPts.c.name) : null,
    seasonWins ? rec('Mais vitórias numa temporada', seasonWins.d, seasonWins.d.wins, seasonWins.c.name) : null,
    bigMargin ? rec('Título com maior vantagem', bigMargin.p1, '+' + fmtPts(bigMargin.margin), `${bigMargin.c.name}, sobre ${bigMargin.p2.name}`) : null,
    tight ? rec('Título mais apertado', tight.p1, '+' + fmtPts(tight.margin), `${tight.c.name}, sobre ${tight.p2.name}`) : null,
    comeback ? rec('Maior recuperação', comeback, '+' + comeback.bestComeback.n, `P${comeback.bestComeback.from} → P${comeback.bestComeback.to}, ${comeback.bestComeback.race.r.name} (${comeback.bestComeback.race.c.name})`) : null,
  ].filter(Boolean);
  const barbeiro = best(all, 'dnfs');

  const totals = {
    seasons: champs.length, races: races.length, drivers: all.length,
    winners: all.filter(d => d.wins).length,
    tracks: new Set(races.map(x => x.trackId).filter(Boolean)).size,
    dnfs: all.reduce((n, d) => n + d.dnfs, 0),
    teams: h.teams.length,
  };

  main.innerHTML = String(html`
    <section class="hall-hero">
      <p class="hero-kicker">Barbeiros League</p>
      <h1 class="hero-name">Hall da fama</h1>
      <div class="kpis hall-kpis">
        ${[[totals.seasons, 'temporadas'], [totals.races, 'corridas'], [totals.drivers, 'pilotos'], [totals.winners, 'vencedores diferentes'], [totals.tracks, 'pistas'], [totals.teams, 'equipes'], [totals.dnfs, 'abandonos']].map(([v, l]) => html`<div class="kpi"><b>${v}</b><span>${l}</span></div>`)}
      </div>
    </section>

    <section class="block">
      <h2>Galeria de campeões</h2>
      ${h.champions.length ? html`<ol class="champions">${h.champions.map(ch => {
        const c = champs.find(x => x.id === ch.championshipId);
        const sr = seasonRows.find(s => s.c.id === ch.championshipId);
        const podium = c ? c.standings.slice(0, 3) : [];
        return html`<li><a class="champ-card" href="#/temporada/${ch.championshipId}" style="--tc:${ch.driver?.teamColor || '#888'}">
          <span class="champ-season">${ch.name}${c?.game ? html` · ${c.game}` : ''}</span>
          <span class="champ-main"><span class="avatar">${initials(ch.driver?.name)}</span>
            <span><span class="champ-driver">${ch.driver?.name || '—'}</span>
            <span class="champ-detail">${ch.driver ? `${fmtPts(ch.driver.points)} pts · ${plural(ch.driver.wins, 'vitória', 'vitórias')}` : ''}${sr?.margin != null ? ` · +${fmtPts(sr.margin)} sobre o vice` : ''}</span></span></span>
          <ol class="champ-podium">${podium.map(s => html`<li style="--tc:${s.teamColor}"><i>${s.position}</i><span>${s.name}</span><b>${fmtPts(s.points)}</b></li>`)}</ol>
          ${ch.team ? html`<span class="champ-team"><span class="team-dot" style="--tc:${ch.team.color}"></span>Construtores: <b>${ch.team.name}</b> (${fmtPts(ch.team.points)} pts)</span>` : ''}
          <span class="champ-foot">${plural(ch.races, 'etapa', 'etapas')}${sr ? ` · ${plural(sr.winners, 'vencedor', 'vencedores')} diferentes` : ''}</span>
        </a></li>`;
      })}</ol>` : html`<p class="muted">Nenhuma temporada finalizada ainda.</p>`}
    </section>

    <section class="block">
      <h2>Recordes</h2>
      <div class="records">${records.map((r, i) => html`<a class="record ${i < 2 ? 'big' : ''}" href="#/piloto/${r.id}" style="--tc:${teamColor(driverStats(r.id, races).lastTeamId)}">
        <span class="rec-l">${r.label}</span>
        <span class="rec-v">${r.value}</span>
        <span class="rec-who">${r.name}</span>
        ${r.note ? html`<span class="rec-note">${r.note}</span>` : ''}</a>`)}
        ${barbeiro ? html`<a class="record barber" href="#/piloto/${barbeiro.id}">
          <span class="rec-l">Troféu Barbeiro 💈</span><span class="rec-v">${barbeiro.dnfs}</span>
          <span class="rec-who">${barbeiro.name}</span><span class="rec-note">mais abandonos na história</span></a>` : ''}
      </div>
    </section>

    <section class="block">
      <div class="block-head"><h2>Rankings de todos os tempos</h2>
        <p class="hint">Percentuais e médias só contam pilotos com ${MIN}+ corridas.</p></div>
      <div class="chips" id="rank-tabs" role="tablist">${RANKS.map(([k, l], i) => html`<button class="chip ${i === 1 ? 'on' : ''}" data-k="${k}" role="tab">${l}</button>`)}</div>
      <div id="rank-bars" class="hbars big"></div>
    </section>

    <section class="block">
      <div class="block-head"><h2>Mapa de vitórias</h2><p class="hint">Vitórias de cada piloto por temporada (número pequeno = pódios). Mostra quem já venceu ou tem 3+ pódios.</p></div>
      ${raw(winMap(all, champs))}
    </section>

    <section class="block">
      <h2>Temporadas em números</h2>
      <div class="table-scroll"><table class="tbl">
        <thead><tr><th>Temporada</th><th>Jogo</th><th class="num">Etapas</th><th>Campeão / líder</th><th class="num">Vantagem</th><th class="num">Vencedores</th><th>Mais vitórias</th><th>Mais poles</th><th class="num">Grid médio</th><th class="num">Abandonos</th></tr></thead>
        <tbody>${[...seasonRows].reverse().map(s => html`<tr>
          <td><a href="#/temporada/${s.c.id}">${s.c.name}</a>${s.c.status !== 'finished' ? html` <small class="live">em andamento</small>` : ''}</td>
          <td><small>${s.c.game || ''}</small></td>
          <td class="num">${s.done}/${s.c.races.length}</td>
          <td>${s.p1 ? html`<span class="team-dot" style="--tc:${s.p1.teamColor}"></span><a href="#/piloto/${s.p1.id}">${s.p1.name}</a>` : '—'}</td>
          <td class="num">${s.margin != null ? '+' + fmtPts(s.margin) : '—'}</td>
          <td class="num">${s.winners}</td>
          <td>${s.mostWins?.wins ? html`${s.mostWins.name} <small class="muted">(${s.mostWins.wins})</small>` : '—'}</td>
          <td>${s.mostPoles?.poles ? html`${s.mostPoles.name} <small class="muted">(${s.mostPoles.poles})</small>` : '—'}</td>
          <td class="num">${dec(s.field)}</td>
          <td class="num">${s.dnf}</td></tr>`)}</tbody>
      </table></div>
    </section>

    <section class="block">
      <div class="block-head"><h2>Pilotos de todos os tempos</h2><p class="hint">Clique no título de uma coluna para ordenar. <a href="#/pilotos">Ver fichas e comparar →</a></p></div>
      <div id="alltime"></div>
    </section>

    <section class="block">
      <h2>Equipes de todos os tempos</h2>
      <div class="team-cards">${h.teams.filter(t => t.points > 0 || t.titles).map(t => html`<div class="team-card" style="--tc:${t.color}">
        <span class="tc-name">${t.name}</span>
        ${t.titles ? html`<span class="tc-titles">${'★'.repeat(t.titles)} ${plural(t.titles, 'título', 'títulos')}</span>` : ''}
        <dl><div><dt>Pontos</dt><dd>${fmtPts(t.points)}</dd></div><div><dt>Vitórias</dt><dd>${t.wins}</dd></div><div><dt>Pódios</dt><dd>${t.podiums}</dd></div><div><dt>Poles</dt><dd>${t.poles}</dd></div><div><dt>Temp.</dt><dd>${t.seasons}</dd></div></dl>
        <span class="bar"><i style="width:${(t.points / (h.teams[0] ? Math.max(...h.teams.map(x => x.points)) : 1)) * 100}%;background:${t.color}"></i></span>
      </div>`)}</div>
    </section>
  `);

  // Rankings com barras
  const drawRank = (k) => {
    const [, label, fmt, rate, asc] = RANKS.find(r => r[0] === k);
    const pool = rate ? eligible : all;
    const rows = pool.filter(d => d[k] != null && (asc || d[k] > 0)).sort((a, b) => asc ? a[k] - b[k] : b[k] - a[k]).slice(0, 12);
    const max = rows.length ? Math.max(...rows.map(d => d[k])) : 1;
    const min = asc && rows.length ? Math.min(...rows.map(d => d[k])) : 0;
    $('#rank-bars').innerHTML = rows.length ? rows.map((d, i) => {
      const w = asc ? (min / d[k]) * 100 : (d[k] / max) * 100;
      return `<a class="hbar" href="#/piloto/${esc(d.id)}"><span class="hbar-p">${i + 1}</span><span class="hbar-l"><span class="team-dot" style="--tc:${teamColor(d.lastTeamId)}"></span>${esc(d.name)}</span>
        <span class="hbar-t"><i style="width:${Math.max(2, w)}%;--tc:${teamColor(d.lastTeamId)}"></i></span><b>${esc(fmt(d[k]))}</b></a>`;
    }).join('') : `<p class="muted">Ninguém pontua em ${esc(label.toLowerCase())} ainda.</p>`;
  };
  $$('#rank-tabs .chip').forEach(b => b.addEventListener('click', () => {
    $$('#rank-tabs .chip').forEach(x => x.classList.toggle('on', x === b)); drawRank(b.dataset.k);
  }));
  drawRank('wins');

  // Tabela geral
  let sortKey = 'titles';
  const asc = (k) => k === 'avgFinish';
  const fmtCol = (k, v) => k === 'titles' ? (v || '') : k === 'winPct' || k === 'podiumPct' ? pct(v) : k === 'ptsPerRace' ? dec(v, 2) : k === 'avgFinish' ? dec(v) : fmtPts(v);
  const draw = () => {
    const rows = [...all].sort((a, b) => {
      const va = a[sortKey] ?? 99, vb = b[sortKey] ?? 99;
      return (asc(sortKey) ? va - vb : vb - va) || (b.titles - a.titles) || (b.points - a.points) || a.name.localeCompare(b.name);
    });
    $('#alltime').innerHTML = `<div class="table-scroll"><table class="tbl sortable alltime">
      <thead><tr><th class="pos">#</th><th>Piloto</th>${COLS.map(([k, l]) => `<th class="num"><button data-k="${k}" class="${k === sortKey ? 'on' : ''}" aria-sort="${k === sortKey ? (asc(k) ? 'ascending' : 'descending') : 'none'}">${l}</button></th>`).join('')}</tr></thead>
      <tbody>${rows.map((d, i) => `<tr><td class="pos">${i + 1}</td><td><span class="team-dot" style="--tc:${teamColor(d.lastTeamId)}"></span><a href="#/piloto/${esc(d.id)}">${esc(d.name)}</a></td>
        ${COLS.map(([k]) => `<td class="num ${k === sortKey ? 'sorted' : ''}">${fmtCol(k, d[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    $$('#alltime th button').forEach(b => b.addEventListener('click', () => { sortKey = b.dataset.k; draw(); }));
  };
  draw();
}

function streakNote(s) {
  if (!s.from) return '';
  const a = s.from, b = s.to;
  return a.c.id === b.c.id ? `${a.c.name}, etapas ${a.r.round}–${b.r.round}` : `de ${a.r.name} (${a.c.name}) a ${b.r.name} (${b.c.name})`;
}

function winMap(all, champs) {
  const rows = all.filter(d => d.wins > 0 || d.podiums >= 3).sort((a, b) => b.wins - a.wins || b.podiums - a.podiums);
  if (!rows.length) return '<p class="muted">Sem pódios ainda.</p>';
  const cell = (d, c) => {
    const s = c.standings.find(x => x.id === d.id);
    if (!s) return '<td class="wm none"></td>';
    const lvl = Math.min(4, s.wins);
    const champ = c.status === 'finished' && c.standings[0]?.id === d.id;
    return `<td class="wm l${lvl} ${champ ? 'champ' : ''}" title="${esc(d.name)} em ${esc(c.name)}: ${s.wins} vitórias, ${s.podiums} pódios${champ ? ' (campeão)' : ''}"><b>${s.wins || ''}</b><small>${s.podiums || ''}</small></td>`;
  };
  return `<div class="table-scroll"><table class="tbl winmap">
    <thead><tr><th>Piloto</th>${champs.map(c => `<th class="num" title="${esc(c.name)}">${esc(c.name.replace(/\s*-\s*F1.*$/, '').replace('Barbeiros League', 'BL').replace('Campeonato F1', 'Camp.'))}</th>`).join('')}<th class="num">Total</th></tr></thead>
    <tbody>${rows.map(d => `<tr><td><a href="#/piloto/${esc(d.id)}">${esc(d.name)}</a></td>${champs.map(c => cell(d, c)).join('')}<td class="num"><b>${d.wins}</b> <small class="muted">/ ${d.podiums}</small></td></tr>`).join('')}</tbody>
  </table></div><p class="hint small-note">★ borda dourada = campeão da temporada.</p>`;
}
