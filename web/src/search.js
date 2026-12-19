import { bindIndexSearch } from '@astrokjs/worker/knowledge';
import SearchWorker from './search.worker.js?worker';

// Only reviewed public text crosses this boundary. Filter by watch capabilities in the view.
export function bindRuleSearch(input, signal, update, reset) {
  bindIndexSearch(input, {
    signal,
    spawn: () => new SearchWorker(),
    async load(signal) {
      const response = await fetch(import.meta.env.BASE_URL + 'okf/search.json', { signal });
      if (!response.ok) throw Error('Index unavailable');
      return response.text();
    },
    update,
    reset,
  });
}
