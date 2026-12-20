import starts from './starts.json' with { type: 'json' };

// Checkpoints extend a reviewed start with ordinary orders. Never put a
// journal or an answer in the URL or in the client request.
export const checkpoints = starts.featured.filter((item) => item.checkpoint).map(({ inputs, orders, checkpoint }) => ({
  id: checkpoint.id, title: checkpoint.title,
  inputs: { ...inputs, opening: checkpoint.id },
  orders: [...orders, ...checkpoint.orders],
}));
const openings = [...starts.featured, ...starts.experiments, ...checkpoints].filter((item) => item.inputs.opening);
export const openingOrders = (body) => openings.find(({ inputs }) =>
  ['opening', 'pack', 'scenario', 'seed'].every((key) => inputs[key] === body[key]))?.orders;
