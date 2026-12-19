import { place, readSign } from './display.js';
import { synopsis } from './scenario.js';

// Describe the two opening jobs from the displayed prefix. Current barriers
// and patrols cannot tell us which jobs the player paid for in hour one.
export function openingTradeoff({ pack, view, cells, events, at }) {
  if (pack !== 'glen' || at < 4 || view.scenario !== 'Trail') return;
  const [response, survey, first, second] = events;
  const mill = view.cases[0]?.warning?.cell;
  const gate = cells.find((c) => c.label === 'D2');
  if (cells[mill]?.label !== 'A4' || !response?.command.Close || survey?.command.Investigate !== 0 ||
      survey.delta.orders_left !== 2 || second?.hour !== 1 || second.revision > at) return;
  const jobs = [first.command, second.command];
  const barrier = jobs.some((c) => c.Prevent === mill);
  const patrol = jobs.some((c) => c.Patrol === gate.zone);
  const scout = jobs.some((c) => cells[c.Deploy?.[1]]?.label === 'B5');
  if ([barrier, patrol, scout].filter(Boolean).length !== 2) return;
  if (!barrier)
    return 'You patrolled North Gate and sent a scout to High Fold. A barrier at Millford cost one order while the report was fresh. Waiting until hour two means three orders if the site is clear. Deploy, observe, then build.';
  if (!patrol)
    return 'You protected Millford and sent a scout to High Fold. That left no order for a patrol at North Gate. An unwatched hour gives no evidence about an attempted attack.';
  return 'You protected Millford and patrolled North Gate. That left no order for a scout at High Fold. The patrol could detect an attempted attack, but only a local report could tell you whether the shepherds were safe.';
}

// The opening has exactly two possible causes. Show the host's public estimate,
// rounded for this lesson. The presence of an opponent is a separate question.
function report(game, incident) {
  const [natural, , hostile] = game.forecast.origins[0];
  if (hostile || game.forecast.mismatches.includes(0)) return;
  const chance = Math.round(natural / 100);
  const changedMind = incident.weak === 'Trace' && incident.clue === 'Weather' && natural > 5000;
  return {
    heading: incident.clue ? 'Investigation' : 'First impression',
    text: changedMind
      ? 'Weather signs are three times as common in natural fires as in accidents. That outweighs the trace.'
      : readSign(incident.clue || incident.weak, true),
    estimate: `Estimate · ${chance}% natural · ${100 - chance}% accidental`,
  };
}

// A short walk through one reviewed opening. Only expose actions from the public menu.
// Returning nothing hands the same room to the full watch, including after a rules change.
export function firstWatch({ game, view, cells, actions, order, label, flareChance }) {
  if (game.pack !== 'glen' || game.mode !== 'solo' || view.phase !== 'Playing') return;
  const incident = view.cases[0];
  if (!incident || view.briefing?.intensity !== 1) return;
  const site = incident.first;
  if (label(site) !== 'D3' || label(view.post) !== 'C3' || view.hour !== 1) return;
  if (game.at === 0) {
    const chapter = synopsis(game.pack, view.scenario);
    const routes = [view.post, cells.findIndex((c) => c.label === 'E2')].map((id) =>
      actions.find((a) => a.kind === 'Close' && a.arg[0] === site && a.arg[1] === 0 && a.arg[2] === id),
    );
    if (!routes.every(Boolean)) return;
    const action = routes.includes(order) ? order : undefined;
    return {
      step: 1, title: 'The bell at Pine End', target: site, routes,
      note: action ? {
        heading: 'Your duty at dusk',
        text: 'Tell the council what started each fire and whether an arsonist was here. Gessler wants a name. You need evidence.',
      } : {
        heading: 'Dawn · ' + chapter.title,
        text: chapter.story,
      },
      text: action
        ? 'Wind blows toward Pine End (E2). The watchtower (C3) is out of its path. Send your crew or switch routes.'
        : 'You lead the valley watch. Protect five villages until dusk. Pine Wood (D3) is burning. Pick a route below, then send your crew.',
      action,
    };
  }
  if (!incident.handled) return;
  const note = report(game, incident);
  if (!note?.text) return;
  const action = actions.find((a) => a.command.Investigate === 0);
  if (action) return {
    step: 2, title: 'The fire is out', target: site, action, note,
    text: 'The first fire is never deliberate. Investigate Pine Wood for clues that could distinguish lightning from an accidental spark.',
  };
  if (!incident.warning) return;
  // The lesson offers three actual one-order commands. Costs, availability,
  // position and protection come from the room, including after a branch.
  const { cell, due } = incident.warning;
  const patrol = cells.findIndex((c) => c.label === 'D2');
  const scout = cells.findIndex((c) => c.label === 'B5');
  if (patrol < 0 || scout < 0 || label(cell) !== 'A4') return;
  const zone = cells[patrol].zone;
  const village = (id) => place(game.pack, cells[id]) + ' · ' + label(id);
  const tasks = [
    {
      id: cell, title: village(cell), benefit: 'Build a barrier by the mill',
      missed: 'Millford has no barrier', done: view.barriers[cell],
      consequence: `Embers could still ignite the mill at the end of hour ${due}. By then your report will be old. Protecting Millford next hour will take three orders instead of one.`,
      action: actions.find((a) => a.command.Prevent === cell),
    },
    {
      id: patrol, title: village(patrol), benefit: 'Patrol to deter arson',
      missed: 'North Gate has no patrol', done: view.watched[zone],
      consequence: 'The mill has a barrier and a scout is at High Fold. Nobody is patrolling the pass to deter an arsonist this hour.',
      action: actions.find((a) => a.command.Patrol === zone),
    },
    {
      id: scout, title: village(scout), benefit: 'Send a scout to the pastures',
      missed: 'High Fold has no scout', done: view.units[0].position.At === scout,
      consequence: 'The mill has a barrier and a patrol guards North Gate. If smoke rises near the shepherds, you may hear about it late.',
      action: actions.find((a) => a.command.Deploy?.[0] === 0 && a.command.Deploy[1] === scout),
    },
  ];
  const pending = tasks.filter((task) => !task.done);
  if (pending.length !== view.orders + 1) return;
  if (view.orders) {
    if (!pending.every((task) => task.action)) return;
    return {
      step: 3, tasks, target: cell, note,
      title: view.orders === 2 ? 'Choose two of three' : 'One order left',
      text: view.barriers[cell]
        ? 'The mill is protected. You can patrol the pass or send a scout, but you can’t do both this hour.'
        : `Embers could reach Millford at the end of hour ${due}. If it’s still clear and has no barrier, there’s a ${flareChance(0)}% chance of fire.`,
    };
  }
  return {
    step: 4, title: pending[0].missed, target: pending[0].id, tasks,
    note: {
      heading: 'Your report so far · Pine Wood (D3)',
      text: 'An arsonist could still be in the valley. The clues can tell you how a fire started. They can’t tell you who sides with Tell.',
      estimate: note.estimate,
    },
    text: pending[0].consequence,
    retry: game.events.find((event) => event.command.Investigate === 0)?.revision,
  };
}
