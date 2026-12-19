// Build-time only. Both surfaces use the same validated, canonical Markdown.
import { compileKnowledge } from '@astrokjs/okf/site';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { review } from './publication.mjs';

export async function manual(base) {
  const renderer = await createMarkdownProcessor();
  return compileKnowledge({
    root: 'knowledge',
    base,
    strictLinks: true,
    policy: review,
    render: async (source) => (await renderer.render(source)).code,
  });
}

export async function helpArticles(guide) {
  const articles = [];
  for (const [id, doc] of guide) {
    if (id === 'practice' || id === 'evidence') continue;
    const supplemental = ['watch', 'flares', 'climate'].includes(id);
    articles.push({
      topic: id,
      title: doc.title,
      url: doc.url,
      versions: doc.metadata.rules_versions,
      locale: doc.metadata.locale,
      requires: doc.metadata.requires ?? [],
      html: await doc.render({
        heading: supplemental || id === 'actions/close',
        separateLinks: true,
        ...(id === 'actions/close' ? { section: 'why-this-risk' } : {}),
      }),
    });
  }
  return articles;
}
