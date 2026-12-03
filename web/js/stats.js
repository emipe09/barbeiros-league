/* Motor de estatísticas do site: tudo calculado a partir de league.json.
   Usado pelas abas Pilotos (comparação/versus), Pistas e Hall da fama. */

import { store, driver } from './data.js';

const NF_KEY = { DNF: 900, DSQ: 950, DNS: 990 };
/** Chave para comparar chegadas (menor = melhor). */
export const finishKey = (x) => (x == null ? 9999 : x.pos != null ? x.pos : (NF_KEY[x.status] ?? 990));

/** "Barbeiros League 2" -> "Barbeiros League"; "Campeonato F1 2022" -> "Campeonato F1". */
export function seriesOf(c) {
  const n = String(c.name || '').replace(/\s*-\s*F1\s*\d+.*$/i, '').trim();
  return n.replace(/\s+\d+\s*$/, '').trim() || n;
}
export function seriesList() {
  const seen = new Map();
  for (const c of store.league.championships) {
    const s = seriesOf(c);
    if (!seen.has(s)) seen.set(s, []);
    seen.get(s).push(c);
  }
  return [...seen.entries()].map(([name, champs]) => ({ name, champs }));
}

const trackById = () => new Map((store.league.tracks || []).map(t => [t.id, t]));
export const track = (id) => trackById().get(id) || null;

let _cache = null;
/** Todas as corridas com resultado, em ordem cronológica (temporada, etapa). */
export function allRaces() {
  if (_cache && _cache.league === store.league) return _cache.list;
  const list = [];
  store.league.championships.forEach((c, ci) => {
    for (const r of c.races) {
      if (!r.done) continue;
      const by = new Map(r.results.map(x => [x.driverId, x]));
      const q = new Map((r.quali || []).map(x => [x.driverId, x]));
      list.push({ c, r, ci, trackId: r.trackId, game: c.game, series: seriesOf(c), by, q });
    }
  });
  list.forEach((x, i) => { x.idx = i; });
  _cache = { league: store.league, list };
  return list;
}

/** Filtro de escopo: { champId, series, trackId } (todos opcionais). */
export function filterRaces(f = {}) {
  return allRaces().filter(x =>
    (!f.champId || x.c.id === f.champId) &&
    (!f.series || x.series === f.series) &&
    (!f.trackId || x.trackId === f.trackId));
}

function streak(list, ok) {
  let best = 0, cur = 0, bestEnd = -1;
  list.forEach((x, i) => { if (ok(x)) { cur++; if (cur > best) { best = cur; bestEnd = i; } } else cur = 0; });
  return { n: best, from: best ? list[bestEnd - best + 1] : null, to: best ? list[bestEnd] : null };
}

/** Estatísticas completas de um piloto num conjunto de corridas. */
export function driverStats(id, races = allRaces()) {
  const mine = races.filter(x => x.by.has(id)).map(x => ({ ...x, res: x.by.get(id), ql: x.q.get(id) }));
  const s = {
    id, name: driver(id)?.name || '?', starts: mine.length, wins: 0, podiums: 0, top5: 0, top10: 0, pointsFinishes: 0,
    poles: 0, fastestLaps: 0, hatTricks: 0, dnfs: 0, dsq: 0, dns: 0, finishes: 0, points: 0, sumPos: 0,
    bestFinish: null, worstFinish: null, qCount: 0, qSum: 0, bestGrid: null, qPoles: 0, gained: 0, gainedN: 0,
    bestComeback: null, sprintWins: 0, seasons: new Set(), teams: new Map(), tracks: new Map(), races: mine,
  };
  for (const x of mine) {
    const r = x.res;
    s.seasons.add(x.c.id);
    if (r.teamId) s.teams.set(r.teamId, (s.teams.get(r.teamId) || 0) + 1);
    s.points += r.pts || 0;
    if (r.pos != null) {
      s.finishes++; s.sumPos += r.pos;
      if (r.pos === 1) s.wins++;
      if (r.pos <= 3) s.podiums++;
      if (r.pos <= 5) s.top5++;
      if (r.pos <= 10) s.top10++;
      if (s.bestFinish == null || r.pos < s.bestFinish) s.bestFinish = r.pos;
      if (s.worstFinish == null || r.pos > s.worstFinish) s.worstFinish = r.pos;
    } else if (r.status === 'DNF') s.dnfs++;
    else if (r.status === 'DSQ') s.dsq++;
    else if (r.status === 'DNS') s.dns++;
    if (r.pts > 0) s.pointsFinishes++;
    if (r.pole) s.poles++;
    if (r.fl) s.fastestLaps++;
    if (r.pole && r.fl && r.pos === 1) s.hatTricks++;
    if (r.sprintPos === 1) s.sprintWins++;
    if (x.ql) {
      s.qCount++; s.qSum += x.ql.pos;
      if (s.bestGrid == null || x.ql.pos < s.bestGrid) s.bestGrid = x.ql.pos;
      if (x.ql.pos === 1) s.qPoles++;
      if (r.pos != null) {
        const g = x.ql.pos - r.pos;
        s.gained += g; s.gainedN++;
        if (!s.bestComeback || g > s.bestComeback.n) s.bestComeback = { n: g, from: x.ql.pos, to: r.pos, race: x };
      }
    }
    if (x.trackId) {
      const t = s.tracks.get(x.trackId) || { trackId: x.trackId, starts: 0, wins: 0, podiums: 0, sumPos: 0, finishes: 0, points: 0, best: null };
      t.starts++; t.points += r.pts || 0;
      if (r.pos != null) { t.finishes++; t.sumPos += r.pos; if (t.best == null || r.pos < t.best) t.best = r.pos; }
      if (r.pos === 1) t.wins++;
      if (r.pos != null && r.pos <= 3) t.podiums++;
      s.tracks.set(x.trackId, t);
    }
  }
  s.avgFinish = s.finishes ? s.sumPos / s.finishes : null;
  s.avgGrid = s.qCount ? s.qSum / s.qCount : null;
  s.avgGained = s.gainedN ? s.gained / s.gainedN : null;
  s.winPct = s.starts ? s.wins / s.starts : 0;
  s.podiumPct = s.starts ? s.podiums / s.starts : 0;
  s.pointsPct = s.starts ? s.pointsFinishes / s.starts : 0;
  s.ptsPerRace = s.starts ? s.points / s.starts : 0;
  s.finishPct = s.starts ? s.finishes / s.starts : 0;
  s.winStreak = streak(mine, x => x.res.pos === 1);
  s.podiumStreak = streak(mine, x => x.res.pos != null && x.res.pos <= 3);
  s.pointsStreak = streak(mine, x => x.res.pts > 0);
  s.finishStreak = streak(mine, x => x.res.pos != null);
  s.nSeasons = s.seasons.size;
  // Títulos dentro do escopo (só temporadas finalizadas cobertas pelas corridas)
  const champIds = new Set(races.map(x => x.c.id));
  s.titles = store.league.history.champions.filter(ch => ch.driver?.id === id && champIds.has(ch.championshipId)).length;
  const lastRace = mine[mine.length - 1];
  s.lastTeamId = lastRace?.res.teamId || driver(id)?.defaultTeamId || null;
  return s;
}

/** Confronto direto entre A e B nas corridas em que os dois largaram. */
export function headToHead(a, b, races = allRaces()) {
  const rows = [];
  const h = { a, b, races: 0, aheadA: 0, aheadB: 0, qA: 0, qB: 0, qN: 0, ptsA: 0, ptsB: 0, bothFinished: 0, rows };
  for (const x of races) {
    const ra = x.by.get(a), rb = x.by.get(b);
    if (!ra || !rb) continue;
    h.races++;
    const ka = finishKey(ra), kb = finishKey(rb);
    const w = ka < kb ? 'a' : kb < ka ? 'b' : null;
    if (w === 'a') h.aheadA++; else if (w === 'b') h.aheadB++;
    h.ptsA += ra.pts || 0; h.ptsB += rb.pts || 0;
    if (ra.pos != null && rb.pos != null) h.bothFinished++;
    const qa = x.q.get(a), qb = x.q.get(b);
    let qw = null;
    if (qa && qb) { h.qN++; if (qa.pos < qb.pos) { h.qA++; qw = 'a'; } else if (qb.pos < qa.pos) { h.qB++; qw = 'b'; } }
    rows.push({ x, ra, rb, w, qa, qb, qw });
  }
  return h;
}

/** Retrospecto de um piloto contra todos os outros. */
export function rivalsOf(id, races = allRaces()) {
  const others = new Set();
  races.forEach(x => { if (x.by.has(id)) x.by.forEach((_, k) => { if (k !== id) others.add(k); }); });
  return [...others].map(o => ({ id: o, name: driver(o)?.name || '?', ...headToHead(id, o, races) }))
    .filter(r => r.races > 0)
    .sort((p, q) => q.races - p.races || (q.aheadA - q.aheadB) - (p.aheadA - p.aheadB));
}

/** Todos os pilotos que já largaram (no escopo). */
export function driversIn(races = allRaces()) {
  const ids = new Set();
  races.forEach(x => x.by.forEach((_, k) => ids.add(k)));
  return [...ids];
}

/** Resumo de uma pista: corridas, vencedores, recordes de tempo. */
export function trackSummary(trackId) {
  const races = allRaces().filter(x => x.trackId === trackId);
  const allStages = store.league.championships.flatMap(c => c.races.filter(r => r.trackId === trackId).map(r => ({ c, r })));
  const tel = store.league.telemetryStats || {};
  const drivers = driversIn(races).map(id => driverStats(id, races));
  const lapRecords = { quali: [], race: [], speed: [], s1: [], s2: [], s3: [] };
  let map = null;
  for (const x of races) {
    // tempos de quali cadastrados (manual ou telemetria)
    for (const q of x.r.quali || []) if (q.ms) lapRecords.quali.push({ driverId: q.driverId, teamId: q.teamId, ms: q.ms, x });
    const t = tel[x.r.id];
    if (!t) continue;
    for (const kind of ['race', 'quali']) {
      const s = t[kind];
      if (!s) continue;
      if (!map && s.map) map = s.map;
      for (const car of s.cars) {
        if (kind === 'race' && car.bestLapMs) lapRecords.race.push({ driverId: car.driverId, teamId: car.teamId, ms: car.bestLapMs, lap: car.bestLapNum, x });
        if (kind === 'quali' && car.bestLapMs && !(x.r.quali || []).some(q => q.driverId === car.driverId && q.ms)) lapRecords.quali.push({ driverId: car.driverId, teamId: car.teamId, ms: car.bestLapMs, x });
        if (car.topSpeed) lapRecords.speed.push({ driverId: car.driverId, teamId: car.teamId, kmh: car.topSpeed, kind, x });
        for (const k of ['s1', 's2', 's3']) if (car[k]) lapRecords[k].push({ driverId: car.driverId, teamId: car.teamId, ms: car[k], kind, x });
      }
    }
  }
  for (const k of ['quali', 'race', 's1', 's2', 's3']) lapRecords[k].sort((p, q) => p.ms - q.ms);
  lapRecords.speed.sort((p, q) => q.kmh - p.kmh);
  const teamWins = new Map();
  for (const x of races) {
    const w = x.r.results.find(r => r.pos === 1);
    if (!w) continue;
    const t = store.league.teams.find(tt => tt.id === w.teamId);
    const key = (t?.name || '?').toLowerCase();
    const cur = teamWins.get(key) || { name: t?.name || '?', color: t?.color || '#888', wins: 0 };
    cur.wins++; teamWins.set(key, cur);
  }
  return { trackId, races, stages: allStages, drivers, lapRecords, map, teamWins: [...teamWins.values()].sort((a, b) => b.wins - a.wins) };
}

export const pct = (v) => `${Math.round(v * 100)}%`;
export const dec = (v, d = 1) => (v == null ? '—' : v.toFixed(d).replace('.', ','));

/** Desenho da pista (SVG) a partir do mapa da telemetria. */
export function trackOutline(map, { w = 320, h = 200, stroke = 'currentColor', width = 4, pad = 10, start = true } = {}) {
  if (!map || !map.x?.length) return '';
  const xs = map.x, zs = map.z;
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const sc = Math.min((w - pad * 2) / (maxX - minX || 1), (h - pad * 2) / (maxZ - minZ || 1));
  const ox = (w - (maxX - minX) * sc) / 2, oz = (h - (maxZ - minZ) * sc) / 2;
  const pts = xs.map((x, i) => `${(ox + (x - minX) * sc).toFixed(1)},${(oz + (zs[i] - minZ) * sc).toFixed(1)}`);
  const [sx, sy] = pts[0].split(',');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" class="track-svg" aria-hidden="true">
    <polygon points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${width + 5}" stroke-linejoin="round" opacity=".14"/>
    <polygon points="${pts.join(' ')}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round"/>
    ${start ? `<circle cx="${sx}" cy="${sy}" r="${width + 2}" fill="var(--red)" stroke="var(--surface)" stroke-width="2"/>` : ''}</svg>`;
}

/** Mapa de cada pista que tem telemetria. */
export function trackMaps() {
  const out = {};
  const tel = store.league.telemetryStats || {};
  for (const x of allRaces()) {
    const t = tel[x.r.id];
    const m = t && (t.race?.map || t.quali?.map);
    if (m && x.trackId && !out[x.trackId]) out[x.trackId] = m;
  }
  return out;
}
