import { knowledgeHandler } from '@astrokjs/worker/knowledge';

const lookup = knowledgeHandler();
self.onmessage = async ({ data }) => self.postMessage(await lookup(data));
