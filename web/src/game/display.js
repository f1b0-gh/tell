export const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[c],
  );
export const join = (list, fn) => list.map(fn).join('');
export const unique = (a) => [...new Set(a)];
export const pct = (n) => `${n / 100}%`;
export const packs = {
  valley: 'Val d’Arven',
  wildfire: 'Wildfire',
  network: 'Network',
  frontier: 'Frontier',
  climate: 'Climate',
  'test-basin': 'Test Basin',
};
export const modes = { solo: 'Solo', campaign: 'Campaign', coop: 'Local co-op' };
export const scenarios = {
  trail: 'Trail · Follow the clues',
  mystery: 'Mystery · Hidden opponent',
  rescue: 'Rescue · Weather and accidents',
  quiet: 'Quiet · Opening incident only',
};
export const tactics = {
  mixed: 'Mixed',
  always: 'Survey at dawn',
  'skip-dawn': 'Skip first survey',
  saved: 'Save investigation orders',
  blind: 'Clue-blind',
  response: 'Response first',
  wait: 'Wait',
};
export const roles = ['Head scout', 'Observer', 'Quartermaster', 'Investigator'];
export const units = ['Scout 0', 'Scout 1', 'Lookout'];
export const clues = { Weather: 'Weather signs', Workshop: 'Workshop activity', Trace: 'Physical trace' };
export const origins = ['Natural', 'Accidental', 'Hostile'];
export const wind = ([d, s]) => (s ? ['E', 'SE', 'SW', 'W', 'NW', 'NE'][d] + ' ' + s : 'Calm');
const glyphs = {
  fire: 'M12 2c1 6 8 8 8 14a8 8 0 0 1-16 0c0-3 2-6 4-8 0 2 1 4 2 4 0-5 0-7 2-10ZM9 20c-1-3 2-4 3-7 0 3 4 4 3 7',
  book: 'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',
  hour: 'M3 17h18M6 17a6 6 0 1 1 12 0M12 2v3M4 6l2 2m12 0 2-2M7 21h10',
  wind: 'M2 9h10a3 3 0 1 0-3-3M2 13h17a3 3 0 1 0-3-3M5 17h7a2.5 2.5 0 1 1-2.5 2.5',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  down: 'm6 9 6 6 6-6',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  reset: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5M9 12h6',
  time: 'M4 6a9 9 0 1 1-1 9M3 3v5h5m4-1v6l4 2',
  x: 'M5 5l14 14m0-14L5 19',
  ranged: 'M12 4a8 8 0 1 0 .1 0M12 1v6m0 10v6M1 12h6m10 0h6M11 12h2',
  close: 'M12 2q4 3 9 3c0 10-3 13-9 17C6 19 3 16 3 5q5 0 9-3Zm0 1v18',
  crew: 'M10 3a4 4 0 1 0 .1 0M18 21v-2a8 5 0 0 0-16 0v2m15-17a4 4 0 0 1 0 7m2 4q4 1 3 6',
  cases: 'M10 3a7 7 0 1 0 .1 0M15 15l7 7M7 10h6m-3-3v6',
  map: 'M2 6l7-3 7 3 6-3v15l-6 3-7-3-7 3ZM9 3v15m7-12v15',
  agent: 'M5 7h14a2 2 0 0 1 2 2v11H3V9a2 2 0 0 1 2-2ZM12 3v4M10 2h4M8 12v2m8-2v2M1 12v3m22 0v3',
  orders: 'm3 21 7-9m-3 4C6 6 15 3 21 3l-3 6-5 1h4Q14 17 7 16Z',
  flag: 'M5 22V3q4-2 8 0t8 0v11q-5 1-8-1t-8 0',
  back: 'M20 12H4l7-7M4 12l7 7',
};
export function icon(name, size = 19) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
}
export const apple = `<svg width="40" height="42" viewBox="0 0 40 42" aria-hidden="true">
  <path d="M20 11C12 6 4 9 5 20c1 9 8 17 15 13 7 4 14-4 15-13 1-11-7-14-15-9" fill="#aa3628"/>
  <path d="M20 11Q18 7 22 2" stroke="#483424" fill="none" stroke-width="2"/>
  <path d="M21 9Q23 3 31 5Q28 10 21 9" fill="#506c3b"/><path d="M10 17q1-5 5-4" stroke="#ffc698" stroke-width="2" fill="none"/>
  <path d="M0 22h38m-5-5 5 5-5 5M1 19l4 3-4 3" stroke="currentColor" fill="none" stroke-width="2.2"/></svg>`;
