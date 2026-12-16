import type { DocBlock } from '../types/knowledgeContent';
import { sanitizeHtml } from './mediaHandling';

const reference = /\{\{variable\.[\w-]+\}\}|\[\[(?:snippet|template|component|page):[\w-]+\]\]/g;

// Resolve only the selected published snapshot. Keep editor source and code examples literal.
export async function resolveBlockReferences(
  blocks: DocBlock[], productId: string,
  resolve: (content: string, product: string) => Promise<string>,
): Promise<DocBlock[]> {
  if (!productId) return blocks;
  const tokens = new Set<string>();
  const collect = (text: string) => text?.match(reference)?.forEach(token => tokens.add(token));
  for (const block of blocks) {
    switch (block.type) {
      case 'heading': case 'paragraph': case 'quote': collect(block.html || block.text); break;
      case 'list': block.items.forEach(item => collect(item.html || item.text)); break;
      case 'table': block.rows.forEach((row,i) => row.forEach((cell,j) => collect(block.htmlRows?.[i]?.[j] || cell))); break;
    }
  }
  if (!tokens.size) return blocks;
  const separator = '___' + crypto.randomUUID() + '___';
  const values = new Map<string,string>();
  try {
    const resolved = await resolve([...tokens].join(separator), productId);
    const pieces = resolved.split(separator);
    if (pieces.length !== tokens.size) throw new Error('Unexpected reference count');
    [...tokens].forEach((key,i) => values.set(key, sanitizeHtml(pieces[i])));
  } catch (error) {
    console.warn('Shared content unavailable', error);
    return blocks;
  }

  function inline(text: string, html?: string) {
    if (!(html || text).match(reference)) return html;
    const template = document.createElement('template');
    if (html) template.innerHTML = sanitizeHtml(html);
    else template.content.append(document.createTextNode(text));
    const walker = document.createTreeWalker(template.content, NodeFilter.SHOW_TEXT);
    const nodes: Node[] = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (node.parentElement?.closest('pre,code')) continue;
      const source = node.textContent || '';
      const fragment = document.createDocumentFragment();
      let offset = 0;
      for (const match of source.matchAll(reference)) {
        fragment.append(source.slice(offset,match.index));
        const value = document.createElement('template');
        value.innerHTML = values.get(match[0]) ?? match[0];
        fragment.append(value.content);
        offset = match.index! + match[0].length;
      }
      fragment.append(source.slice(offset));
      node.parentNode?.replaceChild(fragment,node);
    }
    return sanitizeHtml(template.innerHTML);
  }
  function field<T extends {text:string; html?:string}>(item:T): T {
    const html = inline(item.text,item.html);
    if (!html || html === item.html) return item;
    const doc = new DOMParser().parseFromString(html,'text/html');
    return {...item,html,text:doc.body.textContent || doc.querySelector('img')?.alt || ''};
  }
  return blocks.map(block => {
    switch (block.type) {
      case 'heading': case 'paragraph': case 'quote': return field(block);
      case 'list': return {...block,items:block.items.map(field)};
      case 'table': return {...block,htmlRows:block.rows.map((row,i) =>
        row.map((cell,j) => inline(cell,block.htmlRows?.[i]?.[j]) || ''))};
      default: return block;
    }
  });
}
