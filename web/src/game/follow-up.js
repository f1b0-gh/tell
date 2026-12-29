import { exerciseAt } from './openings.js';
import { councilLabels, place, units } from './display.js';

// Use the same public neighbourhood for the proposed survey and the map outline.
export function inSight(cells, view, unit, target) {
  const at = view.units[unit].position.At;
  if (at == null) return false;
  const near = cells[at].near;
  return at === target || near.includes(target) ||
    (unit === 2 && near.some((i) => cells[i].near.includes(target)));
}

// Each suggestion points to an existing public preview. Never infer a fire from
// an old sighting, a zone alert or a missed watch.
export function followUp({ game, view, cells, actions, current, fires, flareChance }) {
  if (game.pack !== 'glen' || game.mode !== 'solo' || view.phase !== 'Playing' || view.hour < 2) return;
  const { hour, orders, briefing } = view;
  const id = (name) => cells.findIndex((c) => c.label === name);
  const name = (i) => place(game.pack, cells[i]) || cells[i].label;
  const cast = view.council && councilLabels(view.council);
  const gate = view.council && name(view.council.gate);
  const preview = (kind, accepts) => actions.find((a) => a.kind === kind && accepts(a.arg));
  const dusk = {
    title: 'Before dusk',
    text: view.council
      ? `Review ${cast.name}’s case in the Journal. End the hour to report on the fires and give your testimony.`
      : 'Check the Journal before ending the hour. The council wants a cause for each fire and a separate judgment about the arsonist. A hidden arsonist can wait all day.',
  };
  const listening = {
    title: 'The watch is listening',
    text: 'End hour for a reading. A signal suggests an attempted attack, even if a patrol deterred it. False alarms are possible. Spare orders expire.',
  };
  const exercise = exerciseAt(game);
  if (exercise && hour === view.council.deadline) {
    const village = name(exercise.protect);
    const barrier = preview('Prevent', (cell) => cell === exercise.protect);
    const runner = preview('CheckRegister', (cell) => cell === view.council.gate);
    if (game.at === exercise.at && orders === 1 && barrier && runner) return {
      target: exercise.protect, action: barrier, runner,
      title: 'One order left',
      text: `${cast.accuser} accuses ${cast.name} of arson. Protect ${village} or check her alibi at ${gate}? The courier leaves this hour.`,
      detail: `The scout found ${village} clear. A barrier halves the risk of an accidental fire there. ${cast.conflict} The register could settle their dispute. Both previews are free.`,
    };
    if (game.at === exercise.at + 1 && !orders) {
      const record = game.story.find((n) => n.id === 'register');
      const protectedVillage = view.barriers[exercise.protect];
      return {
        relief: true, target: record ? view.council.gate : exercise.protect,
        title: record ? 'Register copied' : protectedVillage ? village + ' protected' : 'Last order spent',
        text: record ? record.text + ` No order remains to protect ${village} this hour.`
          : 'The courier will leave without a copy for the council. The witnesses still disagree.',
      };
    }
  }
  if (!orders) {
    if (hour === 12) return dusk;
    const surveyed = game.events.find((e) => e.revision === game.at)?.command.Investigate;
    if (surveyed > 0) {
      const incident = view.cases[surveyed];
      const conflict = incident.weak === 'Weather' && incident.clue === 'Trace';
      return {
        target: incident.first, title: 'What can you tell the council?',
        text: view.council && surveyed === view.council.case && hour < view.council.deadline
          ? (incident.clue === 'Trace' ? 'Boot prints identify nobody. ' : 'This clue identifies nobody. ') +
            `${cast.accuser} blames ${cast.name}. End the hour to check the register at ${gate} before the courier leaves.`
          : conflict
          ? 'Weather suggested lightning. Boot prints now point to a passerby. Compare both clues in the Journal before blaming anyone. End the hour for fresh orders.'
          : 'Compare the new clue with the first impression in the Journal. A lead names possible zones, never a culprit. End the hour for fresh orders.',
      };
    }
    if (game.listening) return listening;
    return {
      title: 'Your crew is busy',
      text: 'End hour to get new orders. Each fit crew member gives you one. A fire within two steps of the post costs you one.',
    };
  }
  const record = actions.find((a) => a.kind === 'CheckRegister');
  if (record) return {
    target: record.arg, action: record, title: `Who saw ${cast.name}?`,
    text: fires().length
      ? `Fire still threatens the valley. Spend an order checking the witnesses at ${gate} or keep it for the fire. The courier leaves this hour.`
      : `${cast.conflict} Spend one order to check ${gate}’s register or keep it for the valley. The courier leaves this hour.`,
  };
  if (view.council?.finding && game.events.at(-1)?.command.CheckRegister != null) return {
    target: view.council.gate, title: gate + ' · Register copied',
    text: game.story.find((n) => n.id === 'register').text + ' Mark your sources in the Journal.',
  };
  const active = fires();
  if (active.length) {
    const target = active[0];
    const [handle, level] = view.seen[target].state.Fire;
    const sameFire = handle === 0 && target === view.cases[0].warning?.cell;
    const newCase = handle > 0 && view.cases[handle]?.spotted === hour;
    const signal = briefing?.watch.some((r) => r.hour === hour - 1 && r.heard);
    const handover = hour === 2 && name(view.cases[0].first) === 'Pine Wood' &&
      view.cases[0].handled && game.events.at(-1)?.delta.casualties === 1;
    const action = preview('Ranged', (at) => at === target) || preview('Close', ([at]) => at === target);
    return {
      target, action,
      title: newCase ? 'A separate fire at ' + name(target) : sameFire ? 'The embers reached ' + name(target) : 'Fire at ' + name(target),
      text: newCase
        ? (handover ? 'Pine Wood is contained. One crew member fell. ' : '') +
          (signal ? 'A watch signal could mean an attack. ' : '') +
          (view.council?.case === handle ? `${cast.accuser} blames ${cast.name}. Contain the fire first.` : orders > 1 ? 'Contain this fire, then investigate its cause.' : 'Use your last order to contain this fire.')
        : sameFire
        ? 'The crew linked this fire to Pine Wood. It belongs to the same case, so it adds no evidence of arson. Contain it before it spreads.'
        : `Intensity ${level}. Close removes one level and puts a responder at risk. Ranged can clear the whole fire but can miss. Compare the previews before committing.`,
    };
  }

  // A scout observes its own hex and its neighbours. A lookout sees one ring further.
  function survey(target) {
    const observe = preview('Observe', (u) => inSight(cells, view, u, target));
    if (observe) return observe;
    return preview('Deploy', ([u, to]) => u !== 2 && to === target && view.units[u].endurance >= 2);
  }

  const warning = view.cases.map((c, i) => c.warning && { ...c.warning, i })
    .filter((w) => w && w.due >= hour && !view.barriers[w.cell])
    .sort((a, b) => a.due - b.due)[0];
  if (warning) {
    const { cell: target, due, i } = warning;
    const risk = `Embers could reach ${name(target)} at the end of hour ${due}.`;
    const action = current(target) ? preview('Prevent', (at) => at === target) : survey(target);
    const needed = { Deploy: 3, Observe: 2, Prevent: 1 }[action?.kind];
    if (due === hour && needed > orders) return {
      target, title: 'Too late for this route',
      text: `${risk} This plan needs ${needed} orders. You have ${orders}. You can still watch for smoke or try an earlier decision in the Journal.`,
    };
    if (action?.kind === 'Deploy') return {
      target, action, title: name(target) + ' is out of sight',
      text: `The clock marks an old report. You need three orders before hour ${due} ends. Deploy ${units[action.arg[0]]}, observe, then build a barrier if the site is clear.`,
    };
    if (action?.kind === 'Observe') return {
      target, action, title: 'Is ' + name(target) + ' still clear?',
      text: `${units[action.arg]} is in range. Observe to get a fresh report. If the site is clear, one more order buys the barrier.`,
    };
    if (action) return {
      target, action, title: name(target) + ' is clear',
      text: `${risk} Without a barrier, the risk is ${flareChance(i)}% if the site stays clear. Build now to block the flare.`,
    };
    return { target, title: 'Ember warning', text: risk + ' Check the Journal to see what’s stopping you from building.' };
  }

  const investigate = actions.findLast((a) => a.kind === 'Investigate');
  if (investigate) {
    const incident = view.cases[investigate.arg];
    const weather = incident.weak === 'Weather';
    return {
      target: incident.first, action: investigate, title: 'What started the fire at ' + name(incident.first) + '?',
      text: (weather ? 'Weather signs point to lightning. ' : '') +
        (investigate.arg === 0 ? 'The first fire was natural or accidental. ' : 'A deliberate fire is possible. ') +
        (orders === 1 ? 'Spend your last order on another clue or use it to protect the valley.' : 'Investigate for another clue, then compare the evidence in the Journal.'),
    };
  }

  const alert = cells.findIndex((c, i) => view.reports[c.zone] && !current(i));
  if (alert >= 0) {
    const village = cells.findIndex((c) => c.settlement && c.zone === cells[alert].zone);
    return {
      target: alert, action: survey(alert), title: 'A report near ' + name(village),
      text: `The alarm only names a zone. ${cells[alert].label} has no fresh report. Use a scout to check it and its neighbours.`,
    };
  }

  if (hour === 2) {
    const fold = id('B5'), gate = id('D2'), mill = id('A4');
    const builtNow = game.events.some((e) => e.hour === hour && e.command.Prevent === mill);
    if (view.barriers[mill] && !builtNow && fold >= 0 && !current(fold)) {
      const action = survey(fold);
      if (action?.kind === 'Deploy' && orders >= 2) return {
        target: fold, action, title: 'Check on the shepherds',
        text: 'The mill’s barrier lasts all day. High Fold has no fresh report. In Crew, deploy a scout there, then spend a second order to observe.',
      };
      if (action?.kind === 'Observe') return {
        target: fold, action, title: 'What can the scout see?',
        text: 'The mill has a barrier. Your scout can now check High Fold. Use Observe for a fresh report from the scout’s hex and its neighbours.',
      };
    }
    const patrol = preview('Patrol', (zone) => zone === cells[gate]?.zone);
    if (patrol && !game.listening) return {
      target: gate, action: patrol, title: 'Listen at North Gate',
      text: 'A patrol lasts one hour. It deters attacks nearby and listens for an attempt anywhere in the valley. End hour to hear the result.',
    };
  }

  const tired = preview('Recall', (u) => view.units[u].endurance <= 2);
  if (tired) return {
    target: view.units[tired.arg].position.At, action: tired, title: 'Low endurance',
    text: `${units[tired.arg]} has little endurance left. Each hour away costs one. Recall brings the unit home next hour. Use Resupply at the post to restore endurance.`,
  };
  if (hour === 12) return dusk;
  if (game.listening) return listening;
  const last = briefing?.watch.at(-1);
  if (last?.hour === hour - 1) return {
    title: last.heard ? 'A signal on the watch' : 'A quiet watch',
    text: (last.heard ? 'A signal can be a false alarm.' : 'An arsonist could have waited.') +
      ` The chance an arsonist is here is now about ${Math.round(game.forecast.present / 100)}%. The Journal shows this separately from what caused each fire. Patrol again for a new reading.`,
  };
  return {
    title: 'No watch reading',
    text: 'Nobody was listening last hour. Patrol to gather evidence, or use End hour to let time pass. Unused orders expire.',
  };
}
