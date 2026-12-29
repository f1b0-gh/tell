import starts from './starts.json' with { type: 'json' };
import { place } from './display.js';

// Checkpoints extend a reviewed start with ordinary orders. Never put a
// journal or an answer in the URL or in the client request.
function extend(parent, step) {
  return {
    ...step, inputs: { ...parent.inputs, seed: step.seed ?? parent.inputs.seed, opening: step.id },
    orders: [...parent.orders, ...step.orders],
  };
}

export const checkpoints = starts.featured.filter((item) => item.checkpoint)
  .map((item) => extend(item, item.checkpoint));
export const exercises = checkpoints.filter((item) => item.exercise)
  .map((item) => extend(item, item.exercise));
export const demonstration = exercises.find((item) => item.demonstrator);
export const howItWorks = {
  title: 'How Tell works',
  hash: '#how-it-works',
  detail: 'Play “' + demonstration.title + '” with explanations. Compare orders, trace the evidence and check the replay.',
};
const openings = [...starts.featured, ...starts.experiments, ...checkpoints, ...exercises].filter((item) => item.inputs.opening);
export const openingOrders = (body) => openings.find(({ inputs }) =>
  ['opening', 'pack', 'scenario', 'seed'].every((key) => inputs[key] === body[key]))?.orders;

// A branch may have returned to a much earlier hour or taken another route.
// Only offer the exercise on its actual public prefix.
export function matchingExercise(id, entries) {
  return exercises.find((item) => item.id === id && item.orders.every((command, i) =>
    JSON.stringify(command) === JSON.stringify(entries[i]?.command)));
}

export function exerciseAt(game) {
  if (!game.exercise || !game.view.council) return;
  const item = matchingExercise(game.exercise, game.events);
  if (!item || game.at < item.orders.length) return;
  const protect = game.cells.findIndex((c) => c.label === item.protect);
  if (protect < 0) return;
  return { at: item.orders.length, protect };
}

// A stale clear sighting cannot establish that the village survived.
export function villageOutcome(game) {
  const exercise = exerciseAt(game);
  if (!exercise || !game.outcome?.council) return;
  const { protect } = exercise;
  const village = place(game.pack, game.cells[protect]);
  if (game.view.seen[protect]?.state === 'Lost') return village + ' was lost.';
  if (game.outcome.score.settlements === 0) return village + ' survived.';
  return 'The fate of ' + village + ' is unknown.';
}
