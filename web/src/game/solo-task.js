export const soloTask = {
  name: 'tell.solo',
  input: (raw) => typeof raw === 'string' && raw.length <= 16384,
  output: (reply) =>
    reply?.status === 'accepted'
      ? Array.isArray(reply.value?.seats) && !('room' in reply.value)
      : ['rejected', 'conflict'].includes(reply?.status) && typeof reply.message === 'string',
};
