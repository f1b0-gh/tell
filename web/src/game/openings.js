import starts from './starts.json' with { type: 'json' };

// Checkpoints extend a reviewed start with ordinary orders. Never put a
// journal or an answer in the URL or in the client request.
function extend(parent, step) {
  return {
    ...step, inputs: { ...parent.inputs, opening: step.id },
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
