/* Aba Telemetria: lista de corridas e a página de cada sessão
   (voltas, comparação de voltas, carro, eventos e estatísticas). */

import { html, raw, esc, $, $$, toast } from '../util.js';
import { store, driver, teamColor, findRace } from '../data.js';
import { lineChart, tracePanels, trackMap, dominanceMap, fmtLap, fmtSec } from '../telemetry-charts.js';

const KIND_LABEL = { race: 'Corrida', quali: 'Classificação', sprint: 'Sprint' };
const COMPOUND = { Soft: ['#e10600', '#fff'], Medium: ['#f2c200', '#1d2129'], Hard: ['#e6e8ec', '#1d2129'], Inter: ['#2fa84f', '#fff'], Wet: ['#2b6fd6', '#fff'] };
const compLetter = (c) => ({ Soft: 'S', Medium: 'M', Hard: 'H', Inter: 'I', Wet: 'W' }[c] || '?');
const cache = new Map();

function getJson(url) {
  if (!cache.has(url)) {
    cache.set(url, fetch(url).then(r => {
      if (!r.ok) throw new Error('Não encontrei os dados de telemetria desta corrida.');
      return r.json();
    }).catch(e => { cache.delete(url); throw e; }));
  }
  return cache.get(url);
}
const ver = (T, kind) => encodeURIComponent((T[kind] && T[kind].importedAt) || '1');
const fileUrl = (raceId, T, name, kind) => `data/telemetria/${raceId}/${name}.json?v=${ver(T, kind)}`;

/* ---------- cores e nomes ---------- */
function lighten(hex, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return hex || '#8a8f98';
  const n = parseInt(m[1], 16);
  const ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v + (255 - v) * k));
  return '#' + ch.map(v => v.toString(16).padStart(2, '0')).join('');
}
const nameOf = (c) => (c.driverId && driver(c.driverId)?.name) || c.name || `Carro ${c.idx}`;
/** Cada equipe tem uma cor; o segundo carro da mesma equipe ganha tom mais claro e linha tracejada. */
function carStyles(cars) {
  const seen = new Map(); const out = new Map();
  for (const c of cars) {
    const tk = c.teamId || c.gameTeam || 'x'; const k = seen.get(tk) || 0; seen.set(tk, k + 1);
    const base = c.teamId ? teamColor(c.teamId) : '#8a8f98';
    out.set(c.idx, k === 0 ? { color: base, dashed: false } : { color: lighten(base, 0.38), dashed: true });
  }
  return out;
}
const ptDur = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const f1 = (v, d = 1) => (v == null ? '—' : v.toFixed(d).replace('.', ','));
const signed = (ms) => `${ms >= 0 ? '+' : '−'}${fmtSec(Math.abs(ms))}`;

/* ---------- lista ---------- */
export function renderTelemetryIndex(main) {
  const T = store.league.telemetry || {};
  const items = [];
  for (const c of [...store.league.championships].reverse()) {
    for (const r of c.races) if (T[r.id]) items.push({ c, r, t: T[r.id] });
  }
  main.innerHTML = String(html`
    <section class="block">
      <div class="block-head"><h1 class="page-title">Telemetria</h1></div>
      <p class="muted">Voltas, setores, pneus, ritmo e comparação de voltas direto da telemetria do jogo (Pits n' Giggles).</p>
      ${items.length ? html`<ol class="race-list">${items.map(({ c, r, t }) => html`<li class="race-row done"><a href="#/telemetria/${r.id}">
        <span class="rr-round">${r.round}</span><span class="rr-flag">${r.flag || '🏁'}</span>
        <span class="rr-name"><b>${r.name}</b><small>${c.name}${r.circuit ? ' | ' + r.circuit : ''}</small></span>
        <span class="rr-result">${['quali', 'race', 'sprint'].filter(k => t[k]).map(k => html`<span class="chip on">${KIND_LABEL[k]}</span> `)}</span></a></li>`)}</ol>`
        : html`<section class="empty small"><p>Ainda não há telemetria importada.</p><p class="muted">No computador do campeonato: <code>npm run telemetria -- --todas "pasta csv_output"</code> e depois "Publicar no site".</p></section>`}
    </section>`);
}

/* ---------- página da sessão ---------- */
export async function renderTelemetry(main, raceId, kindParam) {
  const found = findRace(raceId);
  const T = (store.league.telemetry || {})[raceId];
  if (!found || !T) { main.innerHTML = '<section class="empty"><h1>Sem telemetria para esta corrida</h1><p><a href="#/telemetria">Ver corridas com telemetria</a></p></section>'; return; }
  const kinds = ['race', 'quali', 'sprint'].filter(k => T[k]);
  const kind = kinds.includes(kindParam) ? kindParam : kinds[0];
  const { champ: c, race: r } = found;
  main.innerHTML = '<div class="loading" aria-live="polite">Carregando telemetria…</div>';
  let meta;
  try { meta = await getJson(fileUrl(raceId, T, kind, kind)); } catch (e) { main.innerHTML = `<section class="empty"><h1>Não deu para carregar</h1><p>${esc(e.message)}</p></section>`; return; }

  const styles = carStyles(meta.cars);
  const sorted = [...meta.cars].sort((a, b) => (a.finalPos ?? 99) - (b.finalPos ?? 99) || a.idx - b.idx);
  const withLaps = sorted.filter(x => x.laps.length);
  const S = { tab: 'voltas', cmp: null, sel: new Set(sorted.map(x => x.idx)), A: null, B: null, lapA: null, lapB: null, metric: 'wear', evf: new Set(['OVTK', 'PENA', 'COLL', 'FTLP', 'SCAR']) };
  const bestOverall = Math.min(...meta.cars.map(x => x.bestLapMs || Infinity));
  const best = (x) => x.laps.filter(l => l.valid).reduce((m, l) => (!m || l.ms < m.ms ? l : m), null);
  const TABS = [['voltas', 'Visão geral'], ['comparar', 'Comparar pilotos e voltas'], ['carro', 'Carro'], ['eventos', 'Eventos'], ['pilotos', 'Estatísticas']];
  const weatherPt = { Clear: 'Céu limpo', 'Light Cloud': 'Poucas nuvens', Overcast: 'Nublado', 'Light Rain': 'Chuva fraca', 'Heavy Rain': 'Chuva forte', Storm: 'Tempestade' }[meta.weather] || meta.weather;

  main.innerHTML = String(html`
    <nav class="crumbs"><a href="#/telemetria">Telemetria</a> <span aria-hidden="true">/</span> <a href="#/corrida/${r.id}">${r.name}</a></nav>
    <section class="race-hero">
      <span class="race-flag">${r.flag || '🏁'}</span>
      <div><h1 class="page-title">${r.name}: ${KIND_LABEL[kind]}</h1>
        <p class="muted">${meta.track.name} | ${meta.totalLaps > 1 ? meta.totalLaps + ' voltas | ' : ''}${weatherPt}, pista ${meta.trackTemp}°C, ar ${meta.airTemp}°C | ${c.name}</p></div>
    </section>
    ${kinds.length > 1 ? html`<div class="chips" aria-label="Sessão">${kinds.map(k => html`<a class="chip ${k === kind ? 'on' : ''}" href="#/telemetria/${r.id}/${k}">${KIND_LABEL[k]}</a>`)}</div>` : ''}
    <nav class="admin-tabs tel-tabs" id="tel-tabs" aria-label="Seções da telemetria">${TABS.map(([k, l]) => html`<a href="#" data-tab="${k}" class="${k === S.tab ? 'on' : ''}">${l}</a>`)}</nav>
    <div id="tel-body"></div>`);

  const body = $('#tel-body');
  const chipsHtml = (cars, selSet) => html`<div class="chips" id="car-chips">${cars.map(x => html`<button type="button" class="chip ${selSet.has(x.idx) ? 'on' : ''}" data-idx="${x.idx}" style="--tc:${styles.get(x.idx).color}"><i class="sw ${styles.get(x.idx).dashed ? 'dash' : ''}"></i>${nameOf(x)}</button>`)}
    <button type="button" class="chip ghost" data-all="1">Todos</button><button type="button" class="chip ghost" data-none="1">Nenhum</button></div>`;
  const wireChips = (cars, redraw) => {
    $$('#car-chips [data-idx]').forEach(b => b.addEventListener('click', () => { const i = +b.dataset.idx; if (S.sel.has(i)) S.sel.delete(i); else S.sel.add(i); redraw(); }));
    $('#car-chips [data-all]').addEventListener('click', () => { cars.forEach(x => S.sel.add(x.idx)); redraw(); });
    $('#car-chips [data-none]').addEventListener('click', () => { S.sel.clear(); redraw(); });
  };
  const syncChips = () => $$('#car-chips [data-idx]').forEach(b => b.classList.toggle('on', S.sel.has(+b.dataset.idx)));

  /* ===== Voltas ===== */
  function tabVoltas() {
    const isRace = kind !== 'quali';
    const rowsHtml = sorted.map(x => {
      const gap = x.bestLapMs && bestOverall < Infinity ? x.bestLapMs - bestOverall : null;
      const delta = isRace && x.grid && x.finalPos ? x.grid - x.finalPos : null;
      return html`<tr>
        <td class="pos">${x.finalPos ?? '—'}</td>
        <td><span class="team-dot" style="--tc:${styles.get(x.idx).color}"></span>${x.driverId ? html`<a href="#/piloto/${x.driverId}">${nameOf(x)}</a>` : nameOf(x)}${x.unclassified ? html` <small class="muted" title="O jogo não classificou este carro; vale a posição da última volta">*</small>` : ''}</td>
        ${isRace ? html`<td class="num">${x.grid || '—'}${delta ? html` <small class="${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '▲' + delta : '▼' + -delta}</small>` : ''}</td>` : ''}
        <td class="num ${x.bestLapMs === bestOverall ? 'purple' : ''}">${fmtLap(x.bestLapMs)}${x.bestLapNum ? html` <small class="muted">V${x.bestLapNum}</small>` : ''}</td>
        <td class="num">${gap ? '+' + fmtSec(gap) : ''}</td>
        <td class="num">${x.topSpeed || '—'}</td>
        ${isRace ? html`<td class="num">${x.pitStops ?? '—'}</td><td>${(x.stints || []).map(s => html`<span class="cmp" style="--cb:${(COMPOUND[s.compound] || [])[0] || '#999'};--cf:${(COMPOUND[s.compound] || [])[1] || '#fff'}" title="${s.compound}, voltas ${s.from} a ${s.to}">${compLetter(s.compound)}</span>`)}</td>` : ''}
      </tr>`;
    });
    const secBest = (laps, n) => Math.min(...laps.filter(l => l.valid && l['s' + n] > 0).map(l => l['s' + n]), Infinity);
    const bs = [1, 2, 3].map(n => Math.min(...withLaps.map(x => secBest(x.laps, n))));
    body.innerHTML = String(html`
      <section class="block"><h2>${isRace ? 'Classificação e ritmo' : 'Resultado da classificação'}</h2>
        <div class="table-scroll"><table class="tbl">
          <thead><tr><th class="pos">Pos</th><th>Piloto</th>${isRace ? html`<th class="num">Grid</th>` : ''}<th class="num">Melhor volta</th><th class="num">Gap</th><th class="num">V. máx</th>${isRace ? html`<th class="num">Paradas</th><th>Pneus</th>` : ''}</tr></thead>
          <tbody>${rowsHtml}</tbody></table></div>
        <p class="muted small-note">Roxo = melhor da sessão. ${isRace ? 'No grid, ▲ = posições ganhas e ▼ = posições perdidas em relação à largada.' : ''}</p>
      </section>
      <section class="block"><h2>Tempos volta a volta</h2>${chipsHtml(withLaps, S.sel)}<div id="ch-laps" class="chart"></div>
        <p class="muted small-note">Voltas muito lentas (entrada e saída dos boxes, incidentes) saem do gráfico e aparecem como triângulos no topo. Para ver todas as voltas de um piloto ou comparar até 4 lado a lado, <a href="#" id="go-cmp">abra Comparar pilotos e voltas</a>.</p></section>
      ${isRace ? html`<section class="block"><h2>Posição volta a volta</h2><div id="ch-pos" class="chart"></div></section>
      <section class="block"><h2>Estratégia de pneus</h2><div id="stints"></div></section>` : ''}
      <section class="block"><h2>Melhores setores</h2><div class="table-scroll"><table class="tbl"><thead><tr><th>Piloto</th><th class="num">Setor 1</th><th class="num">Setor 2</th><th class="num">Setor 3</th><th class="num">Volta ideal</th></tr></thead>
        <tbody>${withLaps.map(x => {
          const sb = [1, 2, 3].map(n => secBest(x.laps, n));
          const ideal = sb.every(Number.isFinite) ? sb[0] + sb[1] + sb[2] : null;
          return html`<tr><td><span class="team-dot" style="--tc:${styles.get(x.idx).color}"></span>${nameOf(x)}</td>${sb.map((v, i) => html`<td class="num ${v === bs[i] ? 'purple' : ''}">${Number.isFinite(v) ? fmtSec(v) : '—'}</td>`)}<td class="num">${ideal ? fmtLap(ideal) : '—'}</td></tr>`;
        })}</tbody></table></div></section>`);
    wireChips(withLaps, drawVoltas);
    $('#go-cmp').addEventListener('click', (e) => { e.preventDefault(); S.tab = 'comparar'; show(); });
    drawVoltas();
    if (isRace) drawStints();
  }
  function drawVoltas() {
    syncChips();
    const cars = withLaps.filter(x => S.sel.has(x.idx));
    const maxN = Math.max(1, ...withLaps.flatMap(x => x.laps.map(l => l.n)));
    const labels = Array.from({ length: maxN }, (_, i) => i + 1);
    const bestAll = Math.min(...cars.flatMap(x => x.laps.filter(l => l.valid).map(l => l.ms)), Infinity);
    const cap = Number.isFinite(bestAll) ? bestAll * (kind === 'quali' ? 1.25 : 1.07) : undefined;
    lineChart($('#ch-laps'), {
      labels, height: 320, yMin: Number.isFinite(bestAll) ? bestAll * 0.995 : undefined, yMax: cap, clip: true, tipAsc: true,
      yFmt: (v) => fmtLap(Math.round(v)), aria: 'Tempo de cada volta',
      series: cars.map(x => ({ name: nameOf(x), ...styles.get(x.idx), values: labels.map(n => { const l = x.laps.find(z => z.n === n); return l ? l.ms : null; }) })),
    });
    if (kind !== 'quali' && $('#ch-pos')) {
      lineChart($('#ch-pos'), {
        labels, height: 320, invert: true, yMin: 1, yMax: sorted.length, yFmt: (v) => 'P' + Math.round(v), aria: 'Posição de cada piloto volta a volta',
        series: cars.map(x => ({ name: nameOf(x), ...styles.get(x.idx), values: labels.map(n => { const l = x.laps.find(z => z.n === n); return l && l.pos ? l.pos : null; }) })),
      });
    }
  }
  function drawStints() {
    const total = Math.max(1, ...withLaps.map(x => Math.max(...x.laps.map(l => l.n))));
    $('#stints').innerHTML = withLaps.map(x => `<div class="stint-row"><span class="stint-name">${esc(nameOf(x))}</span><div class="stint-bar">${(x.stints || []).map(s => {
      const [bg, fg] = COMPOUND[s.compound] || ['#999', '#fff'];
      return `<span class="stint" style="flex:${s.to - s.from + 1};background:${bg};color:${fg}" title="${esc(s.compound)}: voltas ${s.from} a ${s.to}">${compLetter(s.compound)} <small>${s.from}-${s.to}</small></span>`;
    }).join('')}</div></div>`).join('') + `<p class="muted small-note">Largura proporcional às voltas (${total} no total). S = macio, M = médio, H = duro, I = intermediário, W = chuva.</p>`;
  }

  /* ===== Comparar: ritmo de até 4 pilotos e telemetria de até 4 voltas ===== */
  const SLOT = ['#e8402f', '#2f6fe8', '#e8a317', '#14a38b'];
  const LETTER = ['A', 'B', 'C', 'D'];
  const traceCars = withLaps.filter(x => x.laps.some(l => l.trace));
  const carOf = (i) => meta.cars.find(x => x.idx === i);
  const bestTraceLap = (x) => { const ls = x.laps.filter(l => l.trace && l.valid); return (ls.length ? ls : x.laps.filter(l => l.trace)).reduce((m, l) => (!m || l.ms < m.ms ? l : m), null); };
  /** Voltas "limpas": válidas, sem box, fora a 1ª (na corrida) e até 107% da melhor. */
  const cleanLaps = (x) => { const b = best(x); return x.laps.filter(l => l.valid && !l.pit && (kind === 'quali' || l.n > 1) && b && l.ms <= b.ms * 1.07); };
  const pace = (x) => {
    const cl = cleanLaps(x); const mean = avg(cl.map(l => l.ms));
    const sd = cl.length > 2 ? Math.sqrt(avg(cl.map(l => (l.ms - mean) ** 2))) : null;
    return { b: best(x), mean, sd, n: cl.length, pits: x.laps.filter(l => l.pit).map(l => l.n) };
  };
  if (!S.cmp) {
    const first = withLaps.slice(0, 2).map(x => x.idx);
    S.cmp = { mode: 'ritmo', drivers: first, laps: [], sectors: false };
  }
  const C = S.cmp;
  const ensureLaps = () => {
    if (C.laps.length) return;
    C.laps = C.drivers.map(carOf).filter(x => x && traceCars.includes(x)).map(x => ({ idx: x.idx, n: bestTraceLap(x).n })).slice(0, 4);
    if (!C.laps.length && traceCars[0]) C.laps = [{ idx: traceCars[0].idx, n: bestTraceLap(traceCars[0]).n }];
  };
  const hasTrace = (idx, n) => !!carOf(idx)?.laps.find(l => l.n === n && l.trace);
  const lapKey = (o) => `${o.idx}:${o.n}`;
  const lapSlot = (idx, n) => C.laps.findIndex(o => o.idx === idx && o.n === n);

  function tabComparar() {
    body.innerHTML = String(html`
      <section class="block cmp-intro">
        <div class="seg cmp-mode" role="tablist" aria-label="Tipo de comparação">
          <button class="seg-btn ${C.mode === 'ritmo' ? 'on' : ''}" data-cm="ritmo" role="tab">1. Ritmo volta a volta</button>
          <button class="seg-btn ${C.mode === 'tele' ? 'on' : ''}" data-cm="tele" role="tab" ${traceCars.length ? '' : 'disabled'}>2. Telemetria das voltas${C.laps.length ? ` (${C.laps.length})` : ''}</button>
        </div>
        <p class="muted small-note">${C.mode === 'ritmo'
          ? 'Escolha 1 piloto para ver todas as voltas dele, ou até 4 para comparar lado a lado. Toque num tempo da tabela para levar aquela volta para a telemetria.'
          : 'Compare até 4 voltas (de pilotos diferentes ou do mesmo piloto) metro a metro: velocidade, acelerador, freio, marcha e diferença de tempo.'}</p>
      </section>
      <div id="cmp-body"></div>`);
    $$('[data-cm]').forEach(b => b.addEventListener('click', () => { C.mode = b.dataset.cm; if (C.mode === 'tele') ensureLaps(); tabComparar(); }));
    if (C.mode === 'ritmo') drawRitmo(); else drawTele();
  }

  /* ---------- 1. Ritmo ---------- */
  function drawRitmo() {
    const host = $('#cmp-body');
    const sel = C.drivers.map(carOf).filter(Boolean);
    const color = (x) => SLOT[C.drivers.indexOf(x.idx)];
    const P = new Map(sel.map(x => [x.idx, pace(x)]));
    const maxN = Math.max(1, ...withLaps.flatMap(x => x.laps.map(l => l.n)));
    const labels = Array.from({ length: maxN }, (_, i) => i + 1);
    const lapAt = (x, n) => x.laps.find(l => l.n === n);
    const single = sel.length === 1;
    const ref = sel[0];
    const bestSel = Math.min(...sel.map(x => P.get(x.idx).b?.ms ?? Infinity));
    const bestOf = (k, lo = true) => { const v = sel.map(x => k(x)).filter(z => z != null && Number.isFinite(z)); return v.length ? (lo ? Math.min(...v) : Math.max(...v)) : null; };
    const bMean = bestOf(x => P.get(x.idx).mean), bSd = bestOf(x => P.get(x.idx).sd), bTop = bestOf(x => x.topSpeed, false);

    host.innerHTML = String(html`
      <section class="block">
        <div class="block-head"><h2>Pilotos</h2><p class="hint">${sel.length}/4 selecionados ${sel.length ? html`<button class="btn sm ghost" id="drv-clear">Limpar</button>` : ''}</p></div>
        <div class="slot-chips">${withLaps.map(x => {
          const k = C.drivers.indexOf(x.idx);
          return html`<button type="button" class="slot-chip ${k >= 0 ? 'on' : ''}" data-d="${x.idx}" style="--sc:${k >= 0 ? SLOT[k] : 'transparent'};--tc:${styles.get(x.idx).color}" aria-pressed="${k >= 0}">
            <span class="slot-l">${k >= 0 ? LETTER[k] : '+'}</span><span class="slot-n">${x.finalPos ? html`<small>P${x.finalPos}</small> ` : ''}${nameOf(x)}</span></button>`;
        })}</div>
      </section>
      ${sel.length ? html`
      <section class="pace-cards">${sel.map(x => {
        const p = P.get(x.idx);
        return html`<article class="pace-card" style="--sc:${color(x)}">
          <header><span class="slot-l">${LETTER[C.drivers.indexOf(x.idx)]}</span><b>${nameOf(x)}</b><small class="muted">${x.finalPos ? `P${x.finalPos}` : ''}${kind !== 'quali' && x.grid ? ` · largou P${x.grid}` : ''}</small></header>
          <dl>
            <div><dt>Melhor volta</dt><dd class="${p.b && p.b.ms === bestSel ? 'purple' : ''}">${fmtLap(p.b?.ms)}<small>${p.b ? ` V${p.b.n}` : ''}</small></dd></div>
            ${kind !== 'quali' ? html`<div><dt>Ritmo médio</dt><dd class="${sel.length > 1 && p.mean === bMean ? 'up' : ''}">${p.mean ? fmtLap(Math.round(p.mean)) : '—'}<small>${p.n} voltas limpas</small></dd></div>
            <div><dt>Constância</dt><dd class="${sel.length > 1 && p.sd === bSd ? 'up' : ''}">${p.sd != null ? '±' + f1(p.sd / 1000, 2) + 's' : '—'}</dd></div>` : ''}
            <div><dt>V. máx</dt><dd class="${sel.length > 1 && x.topSpeed === bTop ? 'up' : ''}">${x.topSpeed || '—'}<small> km/h</small></dd></div>
            ${kind !== 'quali' ? html`<div class="wide"><dt>Pneus e paradas</dt><dd class="stints-mini">${(x.stints || []).map(s => html`<span class="cmp" style="--cb:${(COMPOUND[s.compound] || [])[0] || '#999'};--cf:${(COMPOUND[s.compound] || [])[1] || '#fff'}" title="${s.compound}: voltas ${s.from} a ${s.to}">${compLetter(s.compound)} ${s.from}–${s.to}</span>`)}</dd></div>` : ''}
          </dl>
        </article>`;
      })}</section>

      <section class="block">
        <div class="block-head"><h2>Tempo de cada volta</h2>${single ? html`<p class="hint">Bolinhas na cor do pneu (vermelho macio, amarelo médio, branco duro). Linha tracejada = parada nos boxes.</p>` : ''}</div>
        <div id="ch-pace" class="chart"></div>
      </section>
      ${!single && kind !== 'quali' ? html`<section class="block">
        <div class="block-head"><h2>Diferença acumulada para ${nameOf(ref)}</h2><p class="hint">Quanto tempo cada um estava atrás (abaixo) ou à frente (acima) de ${nameOf(ref)} ao fim de cada volta. Linha subindo = ganhando tempo.</p></div>
        <div id="ch-gap" class="chart"></div>
      </section>` : ''}

      <section class="block">
        <div class="block-head"><h2>Volta a volta</h2>
          <p class="hint">${single ? html`<label class="check"><input type="checkbox" id="sec-tg" ${C.sectors ? 'checked' : ''}/> Mostrar setores e carro</label>` : html`<label class="check"><input type="checkbox" id="sec-tg" ${C.sectors ? 'checked' : ''}/> Mostrar setores</label>`}
          <span class="legend-inline"><span class="lg"><i class="lt-dot purple-bg"></i>melhor da comparação</span><span class="lg"><i class="lt-dot green-bg"></i>melhor do piloto</span><span class="lg"><i class="lt-dot pit-bg"></i>boxes</span></span></p></div>
        <div id="lap-sel-bar"></div>
        <div class="table-scroll lap-scroll" id="lap-table"></div>
      </section>` : html`<section class="empty small"><p>Escolha pelo menos um piloto acima.</p></section>`}
    `);

    $$('[data-d]').forEach(b => b.addEventListener('click', () => {
      const i = +b.dataset.d;
      if (C.drivers.includes(i)) C.drivers = C.drivers.filter(z => z !== i);
      else if (C.drivers.length >= 4) { toast('Dá para comparar até 4 pilotos. Tire um antes de adicionar outro.', 'err'); return; }
      else C.drivers = [...C.drivers, i];
      drawRitmo();
    }));
    $('#drv-clear')?.addEventListener('click', () => { C.drivers = []; drawRitmo(); });
    if (!sel.length) return;
    $('#sec-tg').addEventListener('change', (e) => { C.sectors = e.target.checked; drawLapTable(); });

    // Gráfico de tempos
    const allMs = sel.flatMap(x => x.laps.filter(l => l.valid && !l.pit).map(l => l.ms));
    const lo = allMs.length ? Math.min(...allMs) : undefined;
    const cap = lo ? lo * (kind === 'quali' ? 1.25 : 1.07) : undefined;
    const pitMarks = single ? P.get(sel[0].idx).pits.filter((n, i, a) => a.indexOf(n - 1) < 0).map(n => ({ i: n - 1, label: 'box' })) : [];
    lineChart($('#ch-pace'), {
      labels, height: single ? 300 : 320, yMin: lo ? lo * 0.995 : undefined, yMax: cap, clip: true, tipAsc: true, marks: pitMarks,
      yFmt: (v) => fmtLap(Math.round(v)), aria: 'Tempo de cada volta',
      tipExtra: (s, i) => { const x = s._car; const l = x && lapAt(x, i + 1); return l ? `<div class="tip-sub">${l.compound ? esc(l.compound) + ' ' + (l.age ?? '') + 'v' : ''}${l.pos ? ' · P' + l.pos : ''}${l.pit ? ' · box' : ''}${l.valid ? '' : ' · inválida'}</div>` : ''; },
      series: sel.map(x => ({
        name: nameOf(x), color: color(x), _car: x,
        values: labels.map(n => lapAt(x, n)?.ms ?? null),
        dots: single ? labels.map(n => { const l = lapAt(x, n); return l ? ((COMPOUND[l.compound] || [])[0] || '#999') : null; }) : null,
      })),
    });

    // Diferença acumulada
    if (!single && kind !== 'quali' && $('#ch-gap')) {
      const cum = (x) => { let t = 0; return labels.map(n => { const l = lapAt(x, n); if (!l) return null; t += l.ms; return t; }); };
      const cr = cum(ref);
      lineChart($('#ch-gap'), {
        labels, height: 260, zeroLine: true, yFmt: (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v / 1000).toFixed(1) + 's',
        aria: 'Diferença acumulada de tempo',
        series: sel.map(x => { const c = cum(x); return { name: nameOf(x), color: color(x), values: c.map((v, i) => (v == null || cr[i] == null ? null : cr[i] - v)) }; }),
      });
    }
    drawLapTable();
  }

  function drawLapTable() {
    const sel = C.drivers.map(carOf).filter(Boolean);
    const color = (x) => SLOT[C.drivers.indexOf(x.idx)];
    const single = sel.length === 1;
    const maxN = Math.max(1, ...sel.flatMap(x => x.laps.map(l => l.n)));
    const P = new Map(sel.map(x => [x.idx, pace(x)]));
    const okMs = (l) => l && l.valid && l.ms > 0;
    const bestAll = Math.min(...sel.flatMap(x => x.laps.filter(okMs).map(l => l.ms)), Infinity);
    const secBest = (n, x) => Math.min(...(x ? [x] : sel).flatMap(c => c.laps.filter(l => l.valid && l['s' + n] > 0).map(l => l['s' + n])), Infinity);
    const SB = [1, 2, 3].map(n => secBest(n));
    const ref = sel[0];

    // barra com as voltas escolhidas para a telemetria
    $('#lap-sel-bar').innerHTML = C.laps.length ? `<div class="lap-sel">
      <span class="muted">Para a telemetria:</span>${C.laps.map((o, k) => `<span class="lap-pill" style="--sc:${SLOT[k]}"><b>${LETTER[k]}</b>${esc(nameOf(carOf(o.idx)))} V${o.n}<button data-rm="${k}" aria-label="Tirar">×</button></span>`).join('')}
      <button class="btn sm primary" id="go-tele">Comparar na telemetria →</button></div>`
      : `<p class="muted small-note lap-sel">Toque num tempo para mandar a volta para a telemetria (até 4).</p>`;
    $$('#lap-sel-bar [data-rm]').forEach(b => b.addEventListener('click', () => { C.laps.splice(+b.dataset.rm, 1); drawLapTable(); }));
    $('#go-tele')?.addEventListener('click', () => { C.mode = 'tele'; tabComparar(); window.scrollTo({ top: $('#tel-tabs').offsetTop - 70, behavior: 'smooth' }); });

    const cls = (x, l) => {
      if (!l) return 'lt-none';
      const c = [];
      if (l.pit) c.push('lt-pit');
      if (!l.valid) c.push('lt-inv');
      if (okMs(l) && l.ms === bestAll && sel.length > 1) c.push('lt-best');
      else if (okMs(l) && P.get(x.idx).b && l.ms === P.get(x.idx).b.ms) c.push('lt-pb');
      return c.join(' ');
    };
    const pick = (x, l) => {
      if (!l) return '';
      const k = lapSlot(x.idx, l.n);
      const can = hasTrace(x.idx, l.n);
      return `${can ? `data-pick="${x.idx}:${l.n}"` : ''} ${k >= 0 ? `style="--sc:${SLOT[k]}" data-slot="${LETTER[k]}"` : ''} class="lt ${cls(x, l)} ${k >= 0 ? 'picked' : ''} ${can ? 'can' : ''}"`;
    };
    const secCells = (x, l) => [1, 2, 3].map(n => {
      const v = l && l['s' + n];
      const c = v && l.valid ? (v === SB[n - 1] && sel.length > 1 ? 'purple' : v === secBest(n, x) ? 'up' : '') : '';
      return `<td class="num sec ${c}">${v ? fmtSec(v) : ''}</td>`;
    }).join('');

    let head, rows, foot;
    if (single) {
      const x = sel[0]; const p = P.get(x.idx);
      const ext = C.sectors;
      // Carros com telemetria "restrita" no jogo mandam desgaste/combustível/ERS zerados
      const carData = x.laps.some(l => (l.fuel || 0) > 0 || (l.wear || []).some(v => v > 0));
      const cd = (v) => (carData ? v : '<span class="muted" title="Telemetria do carro restrita no jogo">—</span>');
      head = `<tr><th class="lap-n">Volta</th><th class="num">Tempo</th><th class="num">Δ melhor</th>${ext ? '<th class="num">S1</th><th class="num">S2</th><th class="num">S3</th>' : ''}<th class="num">Pos</th><th>Pneu</th>${ext ? '<th class="num">V. máx</th><th class="num">Desgaste</th><th class="num">Comb.</th><th class="num">ERS</th>' : ''}</tr>`;
      rows = x.laps.map(l => {
        const d = okMs(l) && p.b ? l.ms - p.b.ms : null;
        const [bg, fg] = COMPOUND[l.compound] || ['#999', '#fff'];
        return `<tr><th class="lap-n">${l.n}</th>
          <td ${pick(x, l)}><span>${fmtLap(l.ms)}</span></td>
          <td class="num">${d == null ? (l.valid ? '' : '<small class="muted">inválida</small>') : d === 0 ? '<span class="purple">melhor</span>' : '+' + fmtSec(d)}</td>
          ${ext ? secCells(x, l) : ''}
          <td class="num">${l.pos ? 'P' + l.pos : ''}</td>
          <td>${l.compound ? `<span class="cmp" style="--cb:${bg};--cf:${fg}">${compLetter(l.compound)}</span> <small class="muted">${l.age ?? ''}v</small>` : ''}${l.pit ? ' <small class="pit-tag">box</small>' : ''}</td>
          ${ext ? `<td class="num">${l.vmax ?? ''}</td><td class="num">${cd(l.wear ? Math.round(avg(l.wear)) + '%' : '')}</td><td class="num">${cd(l.fuel != null ? f1(l.fuel) + ' kg' : '')}</td><td class="num">${cd(l.ers != null ? Math.round(l.ers) + '%' : '')}</td>` : ''}</tr>`;
      }).join('');
      if (ext && !carData) rows += `<tr><td colspan="13" class="muted small-note">Desgaste, combustível e bateria não aparecem: este piloto estava com a telemetria do carro restrita no jogo (Configurações → Telemetria → Pública).</td></tr>`;
      foot = kind !== 'quali' ? `<tr><th class="lap-n">Média</th><td class="num"><b>${p.mean ? fmtLap(Math.round(p.mean)) : '—'}</b></td><td class="num" colspan="2"><small class="muted">${p.n} voltas limpas${p.sd != null ? ' · ±' + f1(p.sd / 1000, 2) + 's' : ''}</small></td></tr>` : '';
    } else {
      const ext = C.sectors;
      head = `<tr><th class="lap-n" rowspan="${ext ? 2 : 1}">Volta</th>${sel.map(x => `<th class="drv-h" colspan="${ext ? 4 : 1}" style="--sc:${color(x)}"><span class="slot-l">${LETTER[C.drivers.indexOf(x.idx)]}</span>${esc(nameOf(x))}</th>`).join('')}</tr>
        ${ext ? `<tr>${sel.map(() => '<th class="num">Tempo</th><th class="num">S1</th><th class="num">S2</th><th class="num">S3</th>').join('')}</tr>` : ''}`;
      rows = Array.from({ length: maxN }, (_, i) => i + 1).map(n => {
        const ls = sel.map(x => x.laps.find(l => l.n === n));
        const rowBest = Math.min(...ls.filter(okMs).map(l => l.ms), Infinity);
        const rl = ls[0];
        return `<tr><th class="lap-n">${n}</th>${sel.map((x, j) => {
          const l = ls[j];
          if (!l) return `<td class="lt lt-none">—</td>${ext ? '<td></td><td></td><td></td>' : ''}`;
          const d = j > 0 && okMs(l) && okMs(rl) ? l.ms - rl.ms : null;
          const [bg, fg] = COMPOUND[l.compound] || ['#999', '#fff'];
          return `<td ${pick(x, l)}><span class="${okMs(l) && l.ms === rowBest ? 'row-best' : ''}">${fmtLap(l.ms)}</span>
            <small class="lt-meta">${l.pos ? 'P' + l.pos : ''}${l.compound ? ` <i class="cmp-dot" style="background:${bg};border-color:${fg === '#fff' ? bg : '#999'}" title="${esc(l.compound)}"></i>` : ''}${l.pit ? ' box' : ''}${d != null ? ` <b class="${d > 0 ? 'down' : 'up'}">${signed(d)}</b>` : ''}</small></td>${ext ? secCells(x, l) : ''}`;
        }).join('')}</tr>`;
      }).join('');
      const stat = (f) => sel.map(x => `<td class="num" ${ext ? 'colspan="4"' : ''}>${f(x)}</td>`).join('');
      foot = `<tr><th class="lap-n">Melhor</th>${stat(x => { const b = P.get(x.idx).b; return b ? `<b class="${b.ms === bestAll ? 'purple' : ''}">${fmtLap(b.ms)}</b> <small class="muted">V${b.n}</small>` : '—'; })}</tr>
        ${kind !== 'quali' ? `<tr><th class="lap-n">Média</th>${stat(x => { const p = P.get(x.idx); return p.mean ? `<b>${fmtLap(Math.round(p.mean))}</b>${x !== ref && P.get(ref.idx).mean ? ` <small class="${p.mean > P.get(ref.idx).mean ? 'down' : 'up'}">${signed(p.mean - P.get(ref.idx).mean)}</small>` : ''}` : '—'; })}</tr>
        <tr><th class="lap-n">Constância</th>${stat(x => { const p = P.get(x.idx); return p.sd != null ? '±' + f1(p.sd / 1000, 2) + 's' : '—'; })}</tr>` : ''}`;
    }
    $('#lap-table').innerHTML = `<table class="tbl lap-tbl ${single ? 'single' : 'multi'}"><thead>${head}</thead><tbody>${rows}</tbody>${foot ? `<tfoot>${foot}</tfoot>` : ''}</table>`;
    $$('#lap-table [data-pick]').forEach(td => td.addEventListener('click', () => {
      const [i, n] = td.dataset.pick.split(':').map(Number);
      const k = lapSlot(i, n);
      if (k >= 0) C.laps.splice(k, 1);
      else if (C.laps.length >= 4) { toast('Já são 4 voltas na telemetria. Tire uma (×) para adicionar outra.', 'err'); return; }
      else C.laps.push({ idx: i, n });
      drawLapTable();
      const t = $$('[data-cm="tele"]')[0]; if (t) t.textContent = `2. Telemetria das voltas${C.laps.length ? ` (${C.laps.length})` : ''}`;
    }));
  }

  /* ---------- 2. Telemetria das voltas ---------- */
  function drawTele() {
    const host = $('#cmp-body');
    if (!traceCars.length) { host.innerHTML = '<section class="block"><p class="muted">Esta sessão não tem traços de telemetria por volta.</p></section>'; return; }
    ensureLaps();
    C.laps = C.laps.filter(o => hasTrace(o.idx, o.n));
    const carOpts = (sel) => traceCars.map(x => `<option value="${x.idx}" ${x.idx === sel ? 'selected' : ''}>${esc(nameOf(x))}</option>`).join('');
    const lapOpts = (idx, sel) => carOf(idx).laps.filter(l => l.trace).map(l => {
      const b = bestTraceLap(carOf(idx));
      return `<option value="${l.n}" ${l.n === sel ? 'selected' : ''}>V${l.n} · ${fmtLap(l.ms)}${l.n === b?.n ? ' ★' : ''}${l.valid ? '' : ' (inválida)'}${l.pit ? ' (box)' : ''}</option>`;
    }).join('');
    host.innerHTML = String(html`
      <section class="block">
        <div class="lap-slots">${C.laps.map((o, k) => html`<div class="lap-slot" style="--sc:${SLOT[k]}">
          <span class="slot-l">${LETTER[k]}</span>
          <select data-car="${k}" aria-label="Piloto ${LETTER[k]}">${raw(carOpts(o.idx))}</select>
          <select data-lap="${k}" aria-label="Volta ${LETTER[k]}">${raw(lapOpts(o.idx, o.n))}</select>
          ${C.laps.length > 1 ? html`<button class="btn sm ghost" data-rm="${k}" aria-label="Tirar volta ${LETTER[k]}">×</button>` : ''}
        </div>`)}
        ${C.laps.length < 4 ? html`<button class="btn sm" id="add-lap">+ Adicionar volta</button>` : ''}
        </div>
        <p class="hint quick">Atalhos:
          <button class="btn sm ghost" id="q-best">Melhores voltas dos pilotos escolhidos no Ritmo</button>
          ${C.laps[0] ? html`<button class="btn sm ghost" id="q-self">Melhor × pior volta limpa de ${nameOf(carOf(C.laps[0].idx))}</button>` : ''}
        </p>
      </section>
      <div id="tele-out"><div class="loading">Carregando voltas…</div></div>`);
    $$('[data-car]').forEach(s => s.addEventListener('change', (e) => { const k = +s.dataset.car; const x = carOf(+e.target.value); C.laps[k] = { idx: x.idx, n: bestTraceLap(x).n }; drawTele(); }));
    $$('[data-lap]').forEach(s => s.addEventListener('change', (e) => { C.laps[+s.dataset.lap].n = +e.target.value; drawTele(); }));
    $$('[data-rm]').forEach(b => b.addEventListener('click', () => { C.laps.splice(+b.dataset.rm, 1); drawTele(); }));
    $('#add-lap')?.addEventListener('click', () => {
      const used = new Set(C.laps.map(o => o.idx));
      const x = traceCars.find(c => !used.has(c.idx)) || traceCars[0];
      C.laps.push({ idx: x.idx, n: bestTraceLap(x).n }); drawTele();
    });
    $('#q-best').addEventListener('click', () => { C.laps = []; ensureLaps(); drawTele(); });
    $('#q-self')?.addEventListener('click', () => {
      const x = carOf(C.laps[0].idx);
      const cl = cleanLaps(x).filter(l => l.trace).sort((a, b) => a.ms - b.ms);
      if (cl.length < 2) { toast('Este piloto não tem duas voltas limpas com telemetria.', 'err'); return; }
      C.laps = [{ idx: x.idx, n: cl[0].n }, { idx: x.idx, n: cl[cl.length - 1].n }]; drawTele();
    });
    drawTeleCharts();
  }

  async function drawTeleCharts() {
    const out = $('#tele-out'); if (!out) return;
    const laps = C.laps.slice();
    let traces;
    try { traces = await Promise.all(laps.map(o => getJson(fileUrl(raceId, T, `${kind}-${o.idx}`, kind)))); } catch (e) { out.innerHTML = `<p class="warn err">${esc(e.message)}</p>`; return; }
    if (!$('#tele-out') || laps.map(lapKey).join() !== C.laps.map(lapKey).join()) return;
    const L = laps.map((o, k) => {
      const car = carOf(o.idx); const info = car.laps.find(l => l.n === o.n); const tr = traces[k].laps[o.n];
      return { o, k, car, info, tr, color: SLOT[k], name: `${LETTER[k]} · ${nameOf(car)} V${o.n}` };
    }).filter(z => z.tr && z.info);
    if (!L.length) { out.innerHTML = '<p class="muted">Volta sem traço.</p>'; return; }
    const A = L[0];
    const fastest = L.reduce((m, z) => (z.info.ms < m.info.ms ? z : m), L[0]);
    const row = (label, f, fmt = (v) => v ?? '—', delta) => html`<tr><th scope="row">${label}</th>${L.map(z => {
      const v = f(z); const d = delta && z !== A && v != null && f(A) != null ? delta(v - f(A)) : '';
      return html`<td class="num">${fmt(v)}${d ? html` <small class="muted">${d}</small>` : ''}</td>`;
    })}</tr>`;
    out.innerHTML = String(html`
      <div class="cmp-top">
        <div class="cmp-table"><table class="tbl tele-tbl">
          <thead><tr><th></th>${L.map(z => html`<th class="num drv-h" style="--sc:${z.color}"><span class="slot-l">${LETTER[z.k]}</span>${nameOf(z.car)}<small>Volta ${z.o.n}</small></th>`)}</tr></thead>
          <tbody>
            <tr class="big"><th scope="row">Tempo</th>${L.map(z => html`<td class="num"><b class="${z === fastest && L.length > 1 ? 'purple' : ''}">${fmtLap(z.info.ms)}</b>${z !== A ? html`<small class="${z.info.ms > A.info.ms ? 'down' : 'up'}">${signed(z.info.ms - A.info.ms)}</small>` : ''}</td>`)}</tr>
            ${[1, 2, 3].map(n => { const m = Math.min(...L.map(z => z.info['s' + n] || Infinity)); return html`<tr><th scope="row">Setor ${n}</th>${L.map(z => html`<td class="num ${z.info['s' + n] === m && L.length > 1 ? 'purple' : ''}">${fmtSec(z.info['s' + n])}${z !== A ? html` <small class="muted">${signed(z.info['s' + n] - A.info['s' + n])}</small>` : ''}</td>`)}</tr>`; })}
            ${row('V. máx', z => z.info.vmax, (v) => v != null ? v + ' km/h' : '—')}
            ${row('Acelerador a fundo', z => z.info.full, (v) => v != null ? v + '%' : '—')}
            ${row('Freando', z => z.info.brk, (v) => v != null ? v + '%' : '—')}
            ${row('Pneu', z => z.info.compound ? `${z.info.compound} (${z.info.age ?? '?'}v)` : null)}
            ${kind !== 'quali' ? row('Posição', z => z.info.pos ? 'P' + z.info.pos : null) : ''}
          </tbody></table>
          <p class="muted small-note">Diferenças em relação à volta A. Roxo = mais rápida.</p>
        </div>
        <div class="dom-box">
          <div class="seg" id="map-mode"><button class="seg-btn on" data-mm="dom">Quem é mais rápido</button><button class="seg-btn" data-mm="speed">Velocidade de A</button></div>
          <div class="cmp-map" id="cmp-map"></div>
          <div class="dom-legend" id="dom-legend"></div>
        </div>
      </div>
      <div id="cmp-charts" class="chart"></div>
      <p class="muted small-note">Passe o mouse (ou o dedo) nos gráficos para ver o ponto no mapa. No delta, abaixo de zero = mais rápido que A naquele ponto da volta.</p>`);

    let map;
    const drawMap = (mode) => {
      if (mode === 'speed') {
        map = trackMap($('#cmp-map'), { xs: meta.track.x, zs: meta.track.z, speeds: A.tr.v, label: A.name });
        $('#dom-legend').innerHTML = '';
      } else {
        map = dominanceMap($('#cmp-map'), { xs: meta.track.x, zs: meta.track.z, laps: L.map(z => ({ name: z.name, color: z.color, ms: z.tr.ms })) });
        $('#dom-legend').innerHTML = L.map((z, j) => `<span><i style="background:${z.color}"></i>${esc(z.name)} <b>${map.wins[j]}</b></span>`).join('') + '<small class="muted">mini-setores vencidos (de 24)</small>';
      }
    };
    drawMap('dom');
    $$('#map-mode [data-mm]').forEach(b => b.addEventListener('click', () => { $$('#map-mode [data-mm]').forEach(z => z.classList.toggle('on', z === b)); drawMap(b.dataset.mm); }));

    const ser = (key) => L.map(z => ({ name: z.name, color: z.color, values: z.tr[key] }));
    const panels = [
      { title: 'Velocidade', unit: 'km/h', height: 160, series: ser('v'), fmt: (v) => Math.round(v) },
      { title: 'Acelerador', unit: '%', height: 64, min: 0, max: 100, ticks: [0, 100], series: ser('th'), fmt: (v) => Math.round(v) },
      { title: 'Freio', unit: '%', height: 64, min: 0, max: 100, ticks: [0, 100], series: ser('br'), fmt: (v) => Math.round(v) },
      { title: 'Marcha', height: 70, min: 1, max: 8, ticks: [2, 4, 6, 8], series: ser('g'), fmt: (v) => Math.round(v) },
    ];
    if (L.length > 1) {
      const deltas = L.slice(1).map(z => ({ name: `${z.name} − A`, color: z.color, values: z.tr.ms.map((v, i) => (v - A.tr.ms[i]) / 1000) }));
      const dm = Math.max(0.2, ...deltas.flatMap(d => d.values.filter(Number.isFinite).map(Math.abs)));
      panels.push({ title: `Delta para ${A.name}`, unit: 's', height: 110, min: -dm, max: dm, zero: 0, ticks: [-dm, 0, dm].map(v => Math.round(v * 100) / 100), series: deltas, fmt: (v) => (v > 0 ? '+' : '') + v.toFixed(3) });
    }
    tracePanels($('#cmp-charts'), { length: meta.track.length, onCursor: (i) => map && map.setCursor(i), panels });
  }
  const drawComparar = () => { if (C.mode === 'ritmo') drawRitmo(); else drawTeleCharts(); };


  /* ===== Carro ===== */
  const METRICS = {
    wear: ['Desgaste dos pneus', (l) => (l.wear ? avg(l.wear) : null), (v) => `${Math.round(v)}%`],
    fuel: ['Combustível', (l) => l.fuel, (v) => `${(Math.round(v * 10) / 10).toFixed(1)} kg`],
    ers: ['Bateria (ERS)', (l) => l.ers, (v) => `${Math.round(v)}%`],
    tyret: ['Temp. dos pneus', (l) => (l.tyreT ? avg(l.tyreT) : null), (v) => `${Math.round(v)}°C`],
    vmax: ['Velocidade máx.', (l) => l.vmax, (v) => `${Math.round(v)}`],
    full: ['Acelerador a fundo', (l) => l.full, (v) => `${Math.round(v)}%`],
  };
  function tabCarro() {
    body.innerHTML = String(html`
      <section class="block"><h2>Carro e pneus</h2>
        <div class="chips" id="metrics">${Object.entries(METRICS).map(([k, m]) => html`<button type="button" class="chip ${k === S.metric ? 'on' : ''}" data-m="${k}">${m[0]}</button>`)}</div>
        ${chipsHtml(withLaps, S.sel)}<div id="ch-car" class="chart"></div>
        <p class="muted small-note">Desgaste e temperatura são a média das quatro rodas. Combustível e bateria são lidos no fim de cada volta.</p></section>
      ${kind === 'race' ? html`<section class="block"><h2>Desgaste final por pneu</h2><div class="table-scroll"><table class="tbl"><thead><tr><th>Piloto</th><th class="num">Diant. esq.</th><th class="num">Diant. dir.</th><th class="num">Tras. esq.</th><th class="num">Tras. dir.</th><th class="num">Dano máx.</th></tr></thead>
        <tbody>${withLaps.map(x => { const l = [...x.laps].reverse().find(z => z.wear); return html`<tr><td><span class="team-dot" style="--tc:${styles.get(x.idx).color}"></span>${nameOf(x)}</td>${l ? [2, 3, 0, 1].map(i => html`<td class="num">${Math.round(l.wear[i])}%</td>`) : html`<td colspan="4"></td>`}<td class="num">${Math.round(Math.max(0, ...x.laps.map(z => z.dmg || 0)))}%</td></tr>`; })}</tbody></table></div></section>` : ''}`);
    $$('#metrics [data-m]').forEach(b => b.addEventListener('click', () => { S.metric = b.dataset.m; $$('#metrics [data-m]').forEach(z => z.classList.toggle('on', z === b)); drawCarro(); }));
    wireChips(withLaps, drawCarro);
    drawCarro();
  }
  function drawCarro() {
    syncChips();
    const [title, get, fmt] = METRICS[S.metric];
    const cars = withLaps.filter(x => S.sel.has(x.idx));
    const maxN = Math.max(1, ...withLaps.flatMap(x => x.laps.map(l => l.n)));
    const labels = Array.from({ length: maxN }, (_, i) => i + 1);
    lineChart($('#ch-car'), {
      labels, height: 320, yFmt: fmt, aria: title,
      series: cars.map(x => ({ name: nameOf(x), ...styles.get(x.idx), values: labels.map(n => { const l = x.laps.find(z => z.n === n); const v = l ? get(l) : null; return v == null || !Number.isFinite(v) ? null : v; }) })),
    });
  }

  /* ===== Eventos ===== */
  const carByIdx = new Map(meta.cars.map(x => [x.idx, x]));
  const cn = (i) => (carByIdx.get(i) ? nameOf(carByIdx.get(i)) : `Carro ${i}`);
  const PEN = { Warning: 'Aviso', 'Drive Through': 'Drive-through', 'Stop Go': 'Stop-and-go', 'Time Penalty': 'Acréscimo de tempo', 'Grid Penalty': 'Perda de posições no grid', Disqualified: 'Desclassificação' };
  const WHY = [[/corner cutting/i, 'cortou a curva'], [/collision/i, 'colisão'], [/speeding/i, 'excesso de velocidade nos boxes'], [/wrong way/i, 'sentido contrário'], [/pit lane/i, 'infração nos boxes'], [/track limits|ran wide/i, 'limites da pista'], [/safety car/i, 'safety car'], [/blocking/i, 'bloqueio']];
  const why = (s) => { const f = WHY.find(([re]) => re.test(s || '')); return f ? f[1] : String(s || '').toLowerCase(); };
  const EV = {
    OVTK: ['Ultrapassagens', '↗', (e) => `${cn(e.cars[0])} ultrapassou ${cn(e.cars[1])}`],
    PENA: ['Punições', '⚠', (e) => `${cn(e.cars[0])}: ${PEN[e.kind] || e.kind}${e.why ? ' (' + why(e.why) + ')' : ''}${e.sec ? ' +' + e.sec + 's' : ''}`],
    COLL: ['Colisões', '✖', (e) => `Contato entre ${cn(e.cars[0])} e ${cn(e.cars[1])}${e.sev ? ' (' + ({ LOW: 'leve', MEDIUM: 'médio', HIGH: 'forte' }[e.sev] || String(e.sev).toLowerCase()) + ')' : ''}`],
    FTLP: ['Voltas mais rápidas', '⏱', (e) => `${cn(e.cars[0])} fez a volta mais rápida: ${fmtLap(e.ms)}`],
    SCAR: ['Safety car', '!', (e) => `Safety car: ${String(e.what || e.kind || '').toLowerCase().replace(/_/g, ' ')}`],
    RCWN: ['Vencedor', '🏆', (e) => `${cn(e.cars[0])} venceu`],
    CHQF: ['Bandeira', '🏁', () => 'Bandeira quadriculada'],
  };
  function tabEventos() {
    const evs = meta.events;
    const ov = new Map();
    const bump = (i, k) => { const v = ov.get(i) || [0, 0]; v[k]++; ov.set(i, v); };
    for (const e of evs.filter(z => z.code === 'OVTK')) { bump(e.cars[0], 0); bump(e.cars[1], 1); }
    body.innerHTML = String(html`
      ${ov.size ? html`<section class="block"><h2>Ultrapassagens</h2><div class="table-scroll"><table class="tbl"><thead><tr><th>Piloto</th><th class="num">Feitas</th><th class="num">Sofridas</th><th class="num">Saldo</th></tr></thead>
        <tbody>${[...ov.entries()].sort((a, b) => (b[1][0] - b[1][1]) - (a[1][0] - a[1][1])).map(([i, v]) => html`<tr><td><span class="team-dot" style="--tc:${(styles.get(i) || {}).color || '#8a8f98'}"></span>${cn(i)}</td><td class="num">${v[0]}</td><td class="num">${v[1]}</td><td class="num"><b>${v[0] - v[1] > 0 ? '+' : ''}${v[0] - v[1]}</b></td></tr>`)}</tbody></table></div>
        <p class="muted small-note">Contagem do jogo: inclui trocas de posição na pista, não só disputas diretas.</p></section>` : ''}
      <section class="block"><h2>Linha do tempo</h2>
        <div class="chips" id="evf">${Object.entries(EV).filter(([k]) => !['RCWN', 'CHQF'].includes(k) && evs.some(e => e.code === k)).map(([k, v]) => html`<button type="button" class="chip ${S.evf.has(k) ? 'on' : ''}" data-k="${k}">${v[1]} ${v[0]}</button>`)}</div>
        <ol class="events" id="ev-list"></ol></section>`);
    const draw = () => {
      const rows = evs.filter(e => S.evf.has(e.code) || ['RCWN', 'CHQF'].includes(e.code));
      $('#ev-list').innerHTML = rows.length ? rows.map(e => `<li class="ev ev-${e.code}"><span class="ev-t">${e.lap ? 'V' + e.lap : ''}<small>${ptDur(e.t)}</small></span><span class="ev-i" aria-hidden="true">${EV[e.code][1]}</span><span>${esc(EV[e.code][2](e))}</span></li>`).join('') : '<li class="muted">Nenhum evento com esses filtros.</li>';
    };
    $$('#evf [data-k]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.k; if (S.evf.has(k)) S.evf.delete(k); else S.evf.add(k); b.classList.toggle('on'); draw(); }));
    draw();
  }

  /* ===== Estatísticas ===== */
  function tabPilotos() {
    const ov = new Map();
    const bump = (i, k) => { const v = ov.get(i) || [0, 0]; v[k]++; ov.set(i, v); };
    for (const e of meta.events.filter(z => z.code === 'OVTK')) { bump(e.cars[0], 0); bump(e.cars[1], 1); }
    const rows = withLaps.map(x => {
      const b = best(x);
      const clean = x.laps.filter(l => l.valid && !l.pit && l.n > 1 && b && l.ms <= b.ms * 1.07);
      const mean = avg(clean.map(l => l.ms));
      const sd = clean.length > 2 ? Math.sqrt(avg(clean.map(l => (l.ms - mean) ** 2))) : null;
      const sum = (k) => avg(x.laps.filter(l => l[k] != null).map(l => l[k]));
      return { x, mean, sd, full: sum('full'), brk: sum('brk'), o: ov.get(x.idx) || [0, 0] };
    });
    const minMean = Math.min(...rows.map(rw => rw.mean || Infinity));
    body.innerHTML = String(html`
      <section class="block"><h2>Estatísticas dos pilotos</h2>
        <div class="table-scroll"><table class="tbl"><thead><tr><th>Piloto</th><th class="num">Melhor volta</th><th class="num">Ritmo médio</th><th class="num" title="Desvio padrão das voltas limpas: quanto menor, mais constante">Constância (±s)</th><th class="num">V. máx</th><th class="num">Acel. pleno</th><th class="num">Freando</th>${kind === 'race' ? html`<th class="num">Ultrap. +/−</th><th class="num">Punição</th>` : ''}</tr></thead>
        <tbody>${rows.map(rw => html`<tr><td><span class="team-dot" style="--tc:${styles.get(rw.x.idx).color}"></span>${nameOf(rw.x)}</td>
          <td class="num ${rw.x.bestLapMs === bestOverall ? 'purple' : ''}">${fmtLap(rw.x.bestLapMs)}</td>
          <td class="num ${rw.mean === minMean ? 'purple' : ''}">${rw.mean ? fmtLap(Math.round(rw.mean)) : '—'}${rw.mean && rw.mean !== minMean ? html` <small class="muted">+${((rw.mean - minMean) / 1000).toFixed(2)}</small>` : ''}</td>
          <td class="num">${rw.sd != null ? f1(rw.sd / 1000, 2) : '—'}</td><td class="num">${rw.x.topSpeed || '—'}</td>
          <td class="num">${rw.full != null ? Math.round(rw.full) + '%' : '—'}</td><td class="num">${rw.brk != null ? Math.round(rw.brk) + '%' : '—'}</td>
          ${kind === 'race' ? html`<td class="num">${rw.o[0]} / ${rw.o[1]}</td><td class="num">${rw.x.penaltySec ? '+' + rw.x.penaltySec + 's' : ''}</td>` : ''}</tr>`)}</tbody></table></div>
        <p class="muted small-note">Ritmo médio e constância usam só voltas válidas, sem box, fora a volta 1 e até 107% da melhor.</p></section>`);
  }

  /* ===== Navegação interna ===== */
  const show = () => {
    $$('#tel-tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === S.tab));
    ({ voltas: tabVoltas, comparar: tabComparar, carro: tabCarro, eventos: tabEventos, pilotos: tabPilotos }[S.tab])();
  };
  $$('#tel-tabs a').forEach(a => a.addEventListener('click', (e) => { e.preventDefault(); S.tab = a.dataset.tab; show(); }));
  let rz;
  const onResize = () => {
    clearTimeout(rz);
    rz = setTimeout(() => {
      if (!$('#tel-body')) { window.removeEventListener('resize', onResize); return; }
      if (S.tab === 'voltas') drawVoltas(); else if (S.tab === 'comparar') drawComparar(); else if (S.tab === 'carro') drawCarro();
    }, 200);
  };
  window.addEventListener('resize', onResize);
  show();
}
