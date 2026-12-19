// Build-time only. The game and the static handbook share the same reviewed text.
import { loadSite } from '@astrokjs/okf/site';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';

// New articles also become raw downloads. Review additions explicitly.
const published = new Set([
  'guide',
  'actions/close',
  'actions/ranged',
  'actions/investigate',
  'climate',
  'watch',
  'flares',
  'practice',
]);

export async function manual() {
  const { documents, bundle } = await loadSite({ root: 'knowledge', strictLinks: true });
  if (bundle.warnings.length || bundle.assets.size) {
    throw new Error('Expected only validated Markdown in knowledge/. ' + bundle.warnings.join('\n'));
  }
  const renderer = await createMarkdownProcessor();
  const articles = {};
  for (const { id, title, description, body, url, sourceUrl, metadata } of documents) {
    if (!published.has(id)) throw new Error('Unreviewed guide article ' + id);
    if (id.startsWith('actions/') && id !== 'actions/' + metadata.command?.toLowerCase()) {
      throw new Error('Command and guide path disagree for ' + id);
    }
    const { code } = await renderer.render(body);
    articles[id] = { title, description, url, sourceUrl, html: code };
  }
  for (const id of published) {
    if (!articles[id]) throw new Error('Missing guide article ' + id);
  }
  return articles;
}
