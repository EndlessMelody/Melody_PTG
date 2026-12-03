import { parse, serialize, type DefaultTreeAdapterMap } from 'parse5';
import { localizedHref } from '../i18n';
import { translate } from '../i18n-english';
type Node = DefaultTreeAdapterMap['node'];
export function localizeHtml(html: string, overrides: Record<string, string> = {}) {
  const document = parse(html);
  function visit(node: Node, skip = false) {
    if ('tagName' in node) {
      skip ||=
        ['script', 'style', 'code', 'pre', 'textarea'].includes(node.tagName) ||
        node.attrs.some((a) => a.name === 'translate' && a.value === 'no');
      for (const attr of node.attrs) {
        if (attr.name === 'href' && !node.attrs.some((a) => a.name === 'data-language-switch'))
          attr.value = localizedHref(attr.value, 'en');
        if (
          !skip &&
          [
            'alt',
            'title',
            'placeholder',
            'aria-label',
            'aria-description',
            'data-section-label',
            'data-gallery-caption',
          ].includes(attr.name)
        )
          attr.value = translate(attr.value, 'en', overrides);
      }
    }
    if ('value' in node && node.nodeName === '#text' && !skip)
      node.value = translate(node.value, 'en', overrides);
    if ('childNodes' in node) node.childNodes.forEach((child) => visit(child, skip));
  }
  visit(document);
  return serialize(document);
}
