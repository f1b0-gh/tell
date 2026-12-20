import { clues, esc, hasTrace, join, pct, place, siteName, units } from './display.js';
import { inSight } from './follow-up.js';

// Public topography. The seven terrain stamps stay visible through the fog.
// Sighting rings, units and incidents are drawn over them in a separate layer.
const hex = 'M0 -24 20.785 -12V12L0 24 -20.785 12V-12Z';
const pos = ({ q, r }) => [+(24 * Math.sqrt(3) * (q + r / 2)).toFixed(2), 36 * r];
// Keep the same aspect as the zoom surface while fitting the actual hexagon.
export const boardAspect = 564 / 504;
export function boardBox(cells) {
  const height = 36 * (1 + Math.max(...cells.map((c) => c.r)));
  const width = height * boardAspect;
  return [-width, -height, width * 2, height * 2].join(' ');
}
export function magnifiedCell(cell) {
  const [x,y]=pos(cell);
  return [x-27,y-27,54,54].join(' ');
}
const stamps = [
  '<use href="#fir" transform="translate(-8 3) scale(.71)"/><use href="#fir" transform="translate(7 -2) scale(.8)"/><use href="#fir" y="2"/>',
  '<path d="M-14 3q5-4 9-1t10-1q4-3 10-1M-8 9q5-3 10-1t9-1m-13-8-3-7m4 6 2-9m0 8 4-4"/>',
  '<path d="m-14-2 12-7 15 7-11 9zM-9 0 2-7M-5 2 6-5M-1 4l11-7M-14 3 2 11l11-8"/>',
  '<path stroke-width="2" d="M-16 7Q-5-3 0-2T16-8M-16 12Q-5 2 0 3T16-3"/><path d="m-8-5-3-4m3 4v-7m12 22 4-2"/>',
  '<use href="#town"/>',
  '<path d="M-16 8 -6-7l4 4 5-9 13 20ZM-9 8-2-3m4-8L5 3l7 5M-5-4l-3 9" fill="currentColor" fill-opacity=".12"/>',
  '<path d="M-16 8-7-8l5 8 6-13L16 8H5L0 12Z" fill="#fffffc" fill-opacity=".42"/><path d="M-7 6-2 0m3-5 2 2 2-4 3 3m-18 1 4 2m10-11L5 4l5 3"/>',
];
const network = [
  '<ellipse cy="-6" rx="11" ry="5"/><path d="M-11-6V6a11 5 0 0 0 22 0V-6M-11 0a11 5 0 0 0 22 0"/>',
  '<path d="M-12-5h8V5h-8zM-1-5h6V5h-6zM9-5h4V5H9z"/>',
  '<rect x="-12" y="-10" width="24" height="20" rx="2"/><path d="M-12-4h24M-5-4v14M-12 3h24M1-4v14"/>',
  '<path d="M-13 9V2h26v7ZM-9 2V-8M9 2V-8M5 6h3M-8 6h9M-4-7q4-5 8 0m-6 3q2-3 4 0"/>',
  '<path d="M-13 11V-9L0-13 13-9v20H6V-3H-6v14ZM-8 2H8m-4-4 4 4-4 4"/>',
  '<path d="M-12 10V-6h24v16ZM-14-6v-5h28v5ZM-4-1h8"/>',
  '<circle r="12"/><path d="m-8 8 16-16"/>',
];
const defs = `<defs>
  <g id="fir" stroke-width="1" stroke="var(--pine)"><path d="M0-12-5-3h2l-5 9H8L3-3h2Z" fill="var(--pine)"/><path d="M0 5v5" stroke-width="2"/><path d="M-2-4l2-4m-3 9 2-2" stroke="var(--forest)"/></g>
  <g id="town" stroke="#573a24" stroke-linejoin="round" stroke-width="1.4">
    <path d="M-13 9V-3h9v12m2-4V-7H9V5" fill="#fff1ce"/><path d="M-16-3l7-7 7 7ZM-5-6l8-8 9 8Z" fill="#9d3923"/>
    <path d="M-4 10V1h16v9Z" fill="#ffe4ba"/><path d="M-6 2l6-7h9l5 7Z" fill="#b44926"/>
    <path d="M-9 8V3M2 9V6m6 1V5M2-4v1" stroke-width="3"/>
  </g>
  <g id="tower" stroke="#3b291e" stroke-width="1.3" stroke-linejoin="round">
    <path d="M0-10v-10l11 3L0-14M-12 8h24l-3-15H-9z" fill="#f3d09a"/>
    <path d="M-12-7v-7h5v3h4v-3h6v3h4v-3h5v7Z" fill="#f3d09a"/>
    <path d="M-3 8V4a3 3 0 0 1 6 0v4m-8-10v-2m10 2v-2" fill="#3b291e"/>
  </g>
  <g id="flame"><path d="M1-13C3-6 10-5 10 2A10 10 0 0 1-10 2Q-10-4-6-7L-4-2Q0-5 1-13" fill="#ffb436" stroke="#852106" stroke-width="1.2"/><path d="M1-4Q10 10 0 10Q-9 10 1-4" fill="#fff5c3"/></g>
  <pattern id="patrolled" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <path d="M1 0v6" stroke="var(--ink)" stroke-width="2" opacity=".55"/></pattern>
  ${join(
    stamps,
    (
      s,
      n,
    ) => `<g id="stamp${n}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.4">${s}</g>
    <g id="node${n}" fill="none" stroke="#283c66" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6">${network[n]}</g>`,
  )}
</defs>`;

// Route leaders through the four empty corners of the 19-hex map. Keep them
// outside board-art so the mobile magnifier only shows the selected tile.
const villages = {
  D2: [-88, -88, 'M-88 -77 V-102 H-10 L21 -84 V-57'],
  E2: [88, -88, 'M88 -77 V-52 L78 -44'],
  A4: [-88, 88, 'M-88 77 V52 L-78 44'],
  B5: [88, 88, 'M88 98 V103 H0 V92'],
};
const pinActions = {
  Deploy: 'Send scout', Observe: 'Observe', Prevent: 'Build barrier', Patrol: 'Patrol',
  CheckRegister: 'Register', Recall: 'Recall', Ranged: 'Ranged', Close: 'Close', Investigate: 'Investigate',
};

// A pair of boot soles with separate heels. Keep the shape readable without colour.
const sole = 'M-3.1 1C-5-5-3-8 .4-8Q4-8 3.2-3L2.4 1Z M-2.8 2.6H2.5V5Q0 7-2.8 5Z';
const prints = `<g fill="#402a14">
  <path transform="translate(-4 2) rotate(-17)" d="${sole}"/>
  <path transform="translate(4 -2) rotate(17) scale(-1 1)" d="${sole}"/>
</g>`;

function caseMarks({ game, view, cells, focusCell }, lesson) {
  // Cases can share a site. Keep one link to the journal and preserve an
  // earlier trace even after an investigation has supplied another sign.
  const sites = new Map();
  for (const incident of view.cases) {
    const { first, weak, clue } = incident;
    if ((!weak && !clue) || view.seen[first]?.state.Fire) continue;
    if (!sites.has(first) || hasTrace(incident)) sites.set(first, incident);
  }
  return join([...sites], ([first, incident]) => {
    const cell = cells[first];
    const [x, y] = pos(cell);
    const trace = hasTrace(incident);
    const sign = trace ? 'Human trace' : clues[incident.clue || incident.weak];
    const label = esc(sign + ' · ' + siteName(game.pack, cell));
    const attrs = `data-do="forecast" data-id="${view.cases.indexOf(incident)}" role="button" tabindex="0" aria-label="Open journal · ${label}"`;
    if (lesson && trace) {
      // The north-east corner is free after the opening route choice.
      const callout = cell.label === 'D3' && lesson.step > 1
        ? `<path class="trace-leader" d="M19 -11 L48 -28 V-74"/>
           <g transform="translate(48 -87)" class="trace-label">
             <rect x="-30" y="-13" width="60" height="26" rx="4"/>
             <text y="-1.5">Human trace</text><text y="8">${esc(place(game.pack, cell))}</text>
           </g>` : '';
      return `<g class="case-mark human-trace" transform="translate(${x} ${y})" ${attrs}>
        <title>${label}</title>${callout}
        <path class="trace-hex" d="${hex}" transform="scale(.94)"/>
        <g transform="translate(0 -5) scale(1.35)">${prints}</g>
        <text class="trace-site" y="15">${esc(cell.label)}</text>
      </g>`;
    }
    // Keep the coordinate below the tower or village readable.
    const occupied = first === view.post || cell.settlement;
    const offset = occupied ? -3 : first === focusCell || lesson?.target === first ? 13 : 7;
    return `<g transform="translate(${x + (occupied ? 11 : 0)} ${y + offset})" class="case-mark${trace ? ' human-trace' : ''}" ${attrs}>
      <title>${label}</title>
      <circle r="${trace ? 10 : 8}" fill="${trace ? '#ffda78' : '#fffbf1'}" stroke="#674619"/>
      ${trace ? prints : '<circle cx="-1" cy="-1" r="3.3" fill="none" stroke="#674619" stroke-width="1.5"/><path d="M1 1l4 4" stroke="#674619" stroke-width="2"/>'}
    </g>`;
  });
}

function glenOverlay({ game, view, cells, current, alertAt, follow, focusCell }, lesson) {
  const alert = view.cases[0]?.warning;
  const mill = alert && cells[alert.cell].label === 'A4' && alertAt(alert.cell);
  const trail = mill && cells[view.cases[0].first].label === 'D3'
    ? '<path class="embers" d="M29 12 Q4 45 -44 30" aria-hidden="true"/>' : '';
  const cases = caseMarks({ game, view, cells, focusCell }, lesson);
  return trail + cases + join(cells, (c, i) => {
    const pin = villages[c.label];
    if (!pin) return '';
    const task = lesson?.tasks?.find((t) => t.id === i);
    if (lesson && !task && !(lesson.step === 1 && c.label === 'E2')) return '';
    const [x, y, d] = pin;
    const next = follow?.target === i && follow.action;
    const gate = view.council?.gate === i && !view.council.finding && view.phase === 'Playing';
    const available = gate && view.hour === view.council.deadline && view.orders > 0;
    const scout = view.units.findIndex((u) => u.position.At === i);
    const status = [];
    if (current(i) && view.seen[i].state.Fire) status.push('Fire');
    else if (current(i) && view.seen[i].state === 'Lost') status.push('Lost');
    else if (mill && i === alert.cell) status.push(mill.chance + '% risk');
    else if (view.barriers[i]) status.push('Barrier');
    if (view.watched[c.zone]) status.push('Patrol');
    if (scout >= 0) status.push(units[scout]);
    const reading = status[0] || (current(i) ? 'Clear' : view.seen[i] ? 'Last seen H' + view.seen[i].hour : 'Unseen');
    const caption = available ? 'Register →' : gate && view.hour < view.council.deadline ? 'Log · hour ' + view.council.deadline
      : next ? pinActions[next.kind] + ' →' : lesson?.step === 1 ? 'Downwind'
      : task && !task.done && c.label !== 'A4' ? (c.label === 'B5' ? 'No scout' : 'No patrol') : reading;
    const label = place(game.pack, c);
    const attrs = available ? `role="button" tabindex="0" data-do="register" data-id="${i}" aria-label="Preview gate register at North Gate · 1 order"`
      : lesson ? 'aria-hidden="true"' :
      `role="button" tabindex="0" data-do="${next ? 'map-follow' : 'locate'}" data-id="${i}"
       aria-label="${esc(next ? 'Preview ' + pinActions[next.kind] + ' at ' + label : 'Find ' + label + ' · ' + caption)}"`;
    return `<path class="leader${available || next ? ' suggested' : ''}" d="${d}" aria-hidden="true"/>
      <g class="village-pin${available || next ? ' suggested' : task?.done ? ' covered' : ''}" transform="translate(${x} ${y})" ${attrs}>
        <rect class="pin-hit" x="-31" y="-17" width="62" height="34" fill="transparent"/>
        <rect class="pin-face" x="-30" y="-11" width="60" height="22" rx="4"/>
        <text y="-1.1">${esc(label)}</text><text class="pin-status" y="7.5">${esc(caption)}</text>
      </g>`;
  });
}

// All geometry and sightings come from the public projection for this revision.
export function boardSvg({
  game,
  view,
  cells,
  order,
  layer,
  aids,
  current,
  focusCell,
  description,
  zoneName,
  alertAt,
  alertDue,
  follow,
}, lesson) {
  const suggestion = follow?.action;
  function terrain(i) {
    const c = cells[i],
      [x, y] = pos(c);
    const t = c.terrainId;
    const watching = order?.kind === 'Patrol' && order.arg === c.zone;
    const forecast = layer === 'risk' && aids;
    const overlay = forecast ? game.forecast.zone[c.zone] / 1000 : 0;
    const coverage = suggestion?.kind === 'Patrol' ? c.zone === suggestion.arg :
      suggestion?.kind === 'Observe' && inSight(cells, view, suggestion.arg, i);
    return `<g transform="translate(${x} ${y})">
      <path d="${hex}" class="tile t${t}"/>
      <use href="#${game.pack === 'network' ? 'node' : 'stamp'}${t}" opacity="${c.settlement ? 1 : 0.79}" transform="scale(${((i % 3) - 1) * 0.08 + 1} 1)" />
      ${forecast ? `<path d="${hex}" fill="#b52412" opacity="${Math.min(0.84, overlay)}"/>` : ''}
      ${view.watched[c.zone] || watching ? `<path d="${hex}" fill="url(#patrolled)"/>` : ''}
      ${current(i) ? `<path d="${hex}" class="seen"/>` : ''}
      ${coverage ? `<path d="${hex}" class="proposed"/>` : ''}
    </g>`;
  }
  function link(c, j) {
    const [x, y] = pos(c),
      [ex, ey] = pos(cells[j]);
    const path = `M${x} ${y}Q${Math.min(x, ex)} ${Math.min(y, ey)} ${ex} ${ey}`;
    return `<path d="${path}" class="pass"/><path d="${path}" class="pass line"/>
      <circle cx="${x}" cy="${y}" r="3" class="knot"/><circle cx="${ex}" cy="${ey}" r="3" class="knot"/>`;
  }
  function badge(text, y, width = 24, style = '') {
    return `<g transform="translate(0 ${y})" class="badge ${style}">
      <rect x="${-width / 2}" y="-7" width="${width}" height="14" rx="4"/>
      <text y="3.6">${text}</text></g>`;
  }
  function marker(i) {
    const c = cells[i],
      [x, y] = pos(c);
    const seen = view.seen[i],
      fire = seen?.state.Fire;
    const old = seen && !current(i),
      lost = seen?.state === 'Lost';
    const occupants = units.flatMap((_, n) => (view.units[n].position.At === i ? ['01L'[n]] : []));
    const route = lesson?.routes?.some((choice) => choice.arg[2] === i);
    const task = lesson?.tasks?.find((task) => task.id === i);
    const selected = (lesson ? lesson.target : focusCell) === i;
    const staged = order?.kind === 'Close' && order.arg[2] === i;
    const target = ['Deploy', 'Move'].includes(order?.kind) && order.arg[1] === i;
    const z = layer === 'zones';
    const base = i === view.post;
    const code = lesson ? route || task || selected : layer === 'labels' || selected || c.settlement || base;
    const attrs = lesson
      ? 'aria-hidden="true"' + (route ? ` data-do="map-route" data-id="${i}"` : '')
      : `role="button" aria-label="${esc(description(i))}" aria-pressed="${selected}"
       tabindex="${selected ? '0' : '-1'}" data-do="cell" data-id="${i}"`;
    const style = (route ? (staged ? 'staged' : 'route') : selected ? 'selected' : '') +
      ((suggestion && follow.target === i) || follow?.runner?.arg === i ? ' suggested' : '');
    return `<g class="site ${style}" transform="translate(${x} ${y})" id="cell-${i}" ${attrs}>
      <title>${esc(description(i))}</title>
      ${base ? '<circle r="19" fill="#fff3db"/><use href="#tower"/>' : ''}
      ${lost ? `<path d="${hex}" fill="#382a23"/><path d="m-7-7 14 14m0-14-14 14" stroke="#f8eaca" stroke-width="3"/>` : ''}
      ${view.barriers[i] ? `<path d="${hex}" transform="scale(.82)" stroke="#213e69" stroke-dasharray="4 2" stroke-width="2.8" fill="none"/>` : ''}
      ${
        fire
          ? `<circle r="20" fill="${old ? '#5d5350' : '#be3217'}"/><use href="#flame" x="-4" y="-3"/>
        <text x="10" y="2" font-size="13" fill="white">${fire[1]}</text>`
          : ''
      }
      ${code && !z ? badge(c.label, fire || base ? 13 : c.settlement ? 14 : 0, 25, selected ? 'active' : '') : ''}
      ${old && !lesson && !occupants.length ? badge('◷' + seen.hour, -12, 24, 'muted') : ''}
      ${z ? badge(zoneName(c.zone), 0, 24, 'z' + c.zone) : ''}
      ${layer === 'risk' && aids && c.settlement ? badge(pct(game.forecast.zone[c.zone]), 0, 44) : ''}
      ${occupants.length ? badge(occupants.join(' '), -14, 30, 'unit') : ''}
      ${!lesson && alertDue(i) ? badge('!' + alertDue(i), occupants.length || old ? 1 : -13, 24, 'active') : ''}
      ${!lesson && (staged || target) ? badge(staged ? 'FROM' : 'TO', 0, 38, 'unit') : ''}
      <path d="${hex}" class="target"/>
    </g>`;
  }

  return (
    defs +
    '<g id="board-art">' +
    join(cells, (_, i) => terrain(i)) +
    join(cells, (c, i) => join(c.links, (j) => (i < j ? link(c, j) : ''))) +
    join(cells, (_, i) => (i !== focusCell ? marker(i) : '')) +
    marker(focusCell) +
    '</g>' +
    (game.pack === 'glen' && layer === 'terrain'
      ? glenOverlay({ game, view, cells, current, alertAt, follow, focusCell }, lesson) : '')
  );
}
