import { decodeHTML } from 'entities';
import { claimsEvidence } from './claims.ts';

// Articles are Markdown, which lets raw HTML through. This keeps scripts, frames
// and anything loaded from outside off the site. The build stops on the first find.
const allowed = new Set(
  'a blockquote br code del em h2 h3 h4 hr img li ol p pre strong sub sup table tbody td th thead tr ul span'.split(' '),
);
const allowedAttributes = new Set('href src alt title id class align start tabindex data-language'.split(' '));

export function checkArticle(html: string, name: string): void {
  const stop = (what: string) => {
    throw new Error(`Article "${name}" contains ${what}. Use plain Markdown, https links and pictures from this site.`);
  };
  const checkText = (value: string) => {
    if (claimsEvidence(decodeHTML(value))) throw new Error(`Article "${name}" makes a claim that needs evidence.`);
  };
  // Inline emphasis can split a word. A block boundary separates words.
  const tags = /<(\/?)([a-z!?][^\s/>]*)((?:"[^"]*"|'[^']*'|[^'">])*)>?/gi;
  checkText(html.replace(tags, (_tag, _closing, element: string) =>
    /^(a|code|del|em|span|strong|sub|sup)$/i.test(element) ? '' : ' '));
  for (const [tag, closing, element = '', rest = ''] of html.matchAll(tags)) {
    if (!allowed.has(element.toLowerCase())) stop(tag.slice(0, 60));
    if (closing) continue;
    for (const [, key = '', double, single, bare] of rest.matchAll(/([^\s=/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s]+)))?/g)) {
      const attribute = key.toLowerCase();
      const value = double ?? single ?? bare ?? '';
      if (attribute === 'alt' || attribute === 'title') checkText(value);
      if (!allowedAttributes.has(attribute)) stop(`the attribute ${key}`);
      if (attribute === 'href' && !/^(https:\/\/|mailto:|#|\/(?!\/))/.test(value)) stop(`the link ${value}`);
      if (attribute === 'src' && !/^\/(?!\/)/.test(value)) stop(`the picture ${value}`);
    }
  }
}
