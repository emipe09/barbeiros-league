'use strict';

/* =====================================================================
   Catálogo de pistas: todas as que apareceram na Barbeiros ou existem
   nos jogos usados pela liga (F1 22, F1 23, F1 25 e o pacote
   "Temporada 2026" do F1 25 — a EA não lançou um F1 26 separado).

   lengthKm/turns/laps = dados oficiais do traçado de GP (aproximados).
   games: em quais jogos a pista está disponível.
   aliases: textos que identificam a pista no nome/circuito/país da
            corrida cadastrada ou no nome da pista na telemetria.
   A ordem importa: aliases mais específicos (Madri, Miami, Las Vegas,
   Ímola) vêm antes dos genéricos (Espanha, Estados Unidos, Itália).
===================================================================== */

const G22 = 'F1 22', G23 = 'F1 23', G25 = 'F1 25', G26 = 'F1 25 · 2026';
const ALL = [G22, G23, G25, G26];

const TRACKS = [
  { id: 'madrid', gp: 'GP de Espanha (Madri)', circuit: 'Madring', city: 'Madri', country: 'Espanha', flag: '🇪🇸', lengthKm: 5.4, turns: null, laps: null, firstGp: 2026, type: 'Misto (rua + autódromo)', games: [G26], aliases: ['madring', 'madri', 'madrid'] },
  { id: 'imola', gp: 'GP da Emília-Romanha', circuit: 'Autodromo Enzo e Dino Ferrari', city: 'Ímola', country: 'Itália', flag: '🇮🇹', lengthKm: 4.909, turns: 19, laps: 63, firstGp: 1980, type: 'Autódromo', games: [G22, G23, G25], aliases: ['imola', 'emilia', 'romanha', 'romagna'] },
  { id: 'miami', gp: 'GP de Miami', circuit: 'Miami International Autodrome', city: 'Miami', country: 'Estados Unidos', flag: '🇺🇸', lengthKm: 5.412, turns: 19, laps: 57, firstGp: 2022, type: 'Rua (temporário)', games: ALL, aliases: ['miami'] },
  { id: 'las-vegas', gp: 'GP de Las Vegas', circuit: 'Las Vegas Strip Circuit', city: 'Las Vegas', country: 'Estados Unidos', flag: '🇺🇸', lengthKm: 6.201, turns: 17, laps: 50, firstGp: 2023, type: 'Rua', games: [G23, G25, G26], aliases: ['las vegas', 'vegas'] },
  { id: 'bahrain', gp: 'GP do Bahrein', circuit: 'Bahrain International Circuit', city: 'Sakhir', country: 'Bahrein', flag: '🇧🇭', lengthKm: 5.412, turns: 15, laps: 57, firstGp: 2004, type: 'Autódromo', games: ALL, aliases: ['bahrain', 'bahrein', 'sakhir'] },
  { id: 'saudi-arabia', gp: 'GP da Arábia Saudita', circuit: 'Jeddah Corniche Circuit', city: 'Jidá', country: 'Arábia Saudita', flag: '🇸🇦', lengthKm: 6.174, turns: 27, laps: 50, firstGp: 2021, type: 'Rua', games: ALL, aliases: ['jeddah', 'jida', 'saudita', 'saudi'] },
  { id: 'australia', gp: 'GP da Austrália', circuit: 'Albert Park', city: 'Melbourne', country: 'Austrália', flag: '🇦🇺', lengthKm: 5.278, turns: 14, laps: 58, firstGp: 1996, type: 'Rua (parque)', games: ALL, aliases: ['albert park', 'melbourne', 'australia'] },
  { id: 'japan', gp: 'GP do Japão', circuit: 'Suzuka', city: 'Suzuka', country: 'Japão', flag: '🇯🇵', lengthKm: 5.807, turns: 18, laps: 53, firstGp: 1987, type: 'Autódromo', games: ALL, aliases: ['suzuka', 'japao', 'japan'] },
  { id: 'china', gp: 'GP da China', circuit: 'Shanghai International Circuit', city: 'Xangai', country: 'China', flag: '🇨🇳', lengthKm: 5.451, turns: 16, laps: 56, firstGp: 2004, type: 'Autódromo', games: ALL, aliases: ['shanghai', 'xangai', 'china'] },
  { id: 'monaco', gp: 'GP de Mônaco', circuit: 'Circuit de Monaco', city: 'Monte Carlo', country: 'Mônaco', flag: '🇲🇨', lengthKm: 3.337, turns: 19, laps: 78, firstGp: 1950, type: 'Rua', games: ALL, aliases: ['monaco', 'monte carlo'] },
  { id: 'barcelona', gp: 'GP da Espanha (Barcelona)', circuit: 'Circuit de Barcelona-Catalunya', city: 'Montmeló', country: 'Espanha', flag: '🇪🇸', lengthKm: 4.657, turns: 14, laps: 66, firstGp: 1991, type: 'Autódromo', games: ALL, aliases: ['barcelona', 'catalunya', 'catalunha', 'montmelo', 'espanha', 'spain'] },
  { id: 'canada', gp: 'GP do Canadá', circuit: 'Circuit Gilles Villeneuve', city: 'Montreal', country: 'Canadá', flag: '🇨🇦', lengthKm: 4.361, turns: 14, laps: 70, firstGp: 1978, type: 'Semipermanente', games: ALL, aliases: ['villeneuve', 'montreal', 'canada'] },
  { id: 'austria', gp: 'GP da Áustria', circuit: 'Red Bull Ring', city: 'Spielberg', country: 'Áustria', flag: '🇦🇹', lengthKm: 4.318, turns: 10, laps: 71, firstGp: 1970, type: 'Autódromo', games: ALL, variant: 'Traçado invertido no F1 25', aliases: ['red bull ring', 'spielberg', 'austria'] },
  { id: 'great-britain', gp: 'GP da Grã-Bretanha', circuit: 'Silverstone', city: 'Silverstone', country: 'Grã-Bretanha', flag: '🇬🇧', lengthKm: 5.891, turns: 18, laps: 52, firstGp: 1950, type: 'Autódromo', games: ALL, variant: 'Traçado invertido no F1 25', aliases: ['silverstone', 'gra-bretanha', 'gra bretanha', 'britain', 'inglaterra'] },
  { id: 'france', gp: 'GP da França', circuit: 'Circuit Paul Ricard', city: 'Le Castellet', country: 'França', flag: '🇫🇷', lengthKm: 5.842, turns: 15, laps: 53, firstGp: 1971, type: 'Autódromo', games: [G22, G23], aliases: ['paul ricard', 'castellet', 'franca', 'france'] },
  { id: 'hungary', gp: 'GP da Hungria', circuit: 'Hungaroring', city: 'Mogyoród', country: 'Hungria', flag: '🇭🇺', lengthKm: 4.381, turns: 14, laps: 70, firstGp: 1986, type: 'Autódromo', games: ALL, aliases: ['hungaroring', 'hungria', 'hungary'] },
  { id: 'belgium', gp: 'GP da Bélgica', circuit: 'Spa-Francorchamps', city: 'Stavelot', country: 'Bélgica', flag: '🇧🇪', lengthKm: 7.004, turns: 19, laps: 44, firstGp: 1950, type: 'Autódromo', games: ALL, aliases: ['spa', 'francorchamps', 'belgica', 'belgium'] },
  { id: 'netherlands', gp: 'GP da Holanda', circuit: 'Zandvoort', city: 'Zandvoort', country: 'Holanda', flag: '🇳🇱', lengthKm: 4.259, turns: 14, laps: 72, firstGp: 1952, type: 'Autódromo', games: ALL, variant: 'Traçado invertido no F1 25', aliases: ['zandvoort', 'holanda', 'paises baixos', 'netherlands'] },
  { id: 'monza', gp: 'GP da Itália', circuit: 'Autodromo Nazionale Monza', city: 'Monza', country: 'Itália', flag: '🇮🇹', lengthKm: 5.793, turns: 11, laps: 53, firstGp: 1950, type: 'Autódromo', games: ALL, aliases: ['monza', 'italia', 'italy'] },
  { id: 'azerbaijan', gp: 'GP do Azerbaijão', circuit: 'Baku City Circuit', city: 'Baku', country: 'Azerbaijão', flag: '🇦🇿', lengthKm: 6.003, turns: 20, laps: 51, firstGp: 2016, type: 'Rua', games: ALL, aliases: ['baku', 'azerbaijao', 'azerbaijan'] },
  { id: 'singapore', gp: 'GP de Singapura', circuit: 'Marina Bay Street Circuit', city: 'Singapura', country: 'Singapura', flag: '🇸🇬', lengthKm: 4.94, turns: 19, laps: 62, firstGp: 2008, type: 'Rua (noturna)', games: ALL, aliases: ['marina bay', 'singapura', 'singapore'] },
  { id: 'cota', gp: 'GP dos Estados Unidos', circuit: 'Circuit of the Americas', city: 'Austin', country: 'Estados Unidos', flag: '🇺🇸', lengthKm: 5.513, turns: 20, laps: 56, firstGp: 2012, type: 'Autódromo', games: ALL, aliases: ['americas', 'austin', 'cota', 'texas', 'estados unidos', 'united states', 'eua'] },
  { id: 'mexico', gp: 'GP da Cidade do México', circuit: 'Autódromo Hermanos Rodríguez', city: 'Cidade do México', country: 'México', flag: '🇲🇽', lengthKm: 4.304, turns: 17, laps: 71, firstGp: 1963, type: 'Autódromo', games: ALL, aliases: ['hermanos', 'mexico'] },
  { id: 'interlagos', gp: 'GP de São Paulo', circuit: 'Interlagos (José Carlos Pace)', city: 'São Paulo', country: 'Brasil', flag: '🇧🇷', lengthKm: 4.309, turns: 15, laps: 71, firstGp: 1973, type: 'Autódromo', games: ALL, aliases: ['interlagos', 'sao paulo', 'brasil', 'brazil'] },
  { id: 'qatar', gp: 'GP do Catar', circuit: 'Lusail International Circuit', city: 'Lusail', country: 'Catar', flag: '🇶🇦', lengthKm: 5.419, turns: 16, laps: 57, firstGp: 2021, type: 'Autódromo', games: [G23, G25, G26], aliases: ['lusail', 'losail', 'catar', 'qatar'] },
  { id: 'abu-dhabi', gp: 'GP de Abu Dhabi', circuit: 'Yas Marina', city: 'Abu Dhabi', country: 'Emirados Árabes Unidos', flag: '🇦🇪', lengthKm: 5.281, turns: 16, laps: 58, firstGp: 2009, type: 'Autódromo', games: ALL, aliases: ['yas marina', 'abu dhabi', 'abu dabi'] },
  { id: 'portimao', gp: 'GP de Portugal', circuit: 'Autódromo Internacional do Algarve', city: 'Portimão', country: 'Portugal', flag: '🇵🇹', lengthKm: 4.653, turns: 15, laps: 66, firstGp: 2020, type: 'Autódromo', games: [G22, G23], aliases: ['portimao', 'algarve', 'portugal'] },
  { id: 'istanbul', gp: 'GP da Turquia', circuit: 'Istanbul Park', city: 'Istambul', country: 'Turquia', flag: '🇹🇷', lengthKm: 5.338, turns: 14, laps: 58, firstGp: 2005, type: 'Autódromo', games: [], aliases: ['istanbul', 'istambul', 'turquia', 'turkey'] },
];

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Descobre a pista de uma corrida cadastrada (ou de um nome vindo da telemetria). */
function matchTrack(...texts) {
  const hay = ' ' + norm(texts.filter(Boolean).join(' | ')).replace(/[^a-z0-9|]+/g, ' ') + ' ';
  for (const t of TRACKS) {
    if (t.aliases.some(a => hay.includes(' ' + norm(a).replace(/[^a-z0-9]+/g, ' ') + ' ') || (a.length > 5 && hay.includes(norm(a))))) return t.id;
  }
  return null;
}

/** Jogo usado numa temporada: meta "game:<id>" > "F1 2x" no nome > F1 25. */
function gameOfChampionship(c, getMeta) {
  const m = getMeta ? getMeta('game:' + c.id, '') : '';
  if (m) return m;
  const r = /F1\s*(?:20)?(2\d)\b/i.exec(c.name || '');
  if (r) return 'F1 ' + r[1];
  return G25;
}

const TRACK_CATALOG = TRACKS.map(({ aliases, ...t }) => t);
module.exports = { TRACKS, TRACK_CATALOG, matchTrack, gameOfChampionship, GAMES: [G22, G23, G25, G26] };
