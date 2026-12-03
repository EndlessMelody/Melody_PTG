import { t } from '../lib/i18n';

document.querySelectorAll<HTMLAnchorElement>('[data-language-switch]').forEach((link) => {
  link.addEventListener('click', () => {
    const url = new URL(link.href);
    url.search = location.search;
    url.hash = location.hash;
    link.href = url.href;
    try {
      sessionStorage.setItem('melody:language-destination', url.pathname);
    } catch {
      /* Optional session storage. */
    }
    try {
      localStorage.setItem('melody:language', document.documentElement.lang === 'en' ? 'vi' : 'en');
    } catch {
      /* Storage is optional. */
    }
  });
});

// Enhance vanilla-script status labels too. Never modify form values or user input.
if (document.documentElement.lang === 'en') {
  const translateNode = (node: Node) => {
    if (node instanceof Text) {
      if (
        node.parentElement?.closest(
          'script,style,textarea,pre,code,[translate="no"],[data-react-public]',
        )
      )
        return;
      const translated = t(node.data);
      if (translated !== node.data) node.data = translated;
    } else if (node instanceof Element) {
      if (node.matches('script,style,textarea,pre,code,[translate="no"],[data-react-public]'))
        return;
      for (const name of ['aria-label', 'aria-description', 'title', 'placeholder', 'alt']) {
        const value = node.getAttribute(name);
        if (value && t(value) !== value) node.setAttribute(name, t(value));
      }
      node.childNodes.forEach(translateNode);
    }
  };
  translateNode(document.body);
  new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      if (mutation.type === 'childList') mutation.addedNodes.forEach(translateNode);
      else translateNode(mutation.target);
    }
  }).observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['aria-label', 'aria-description', 'title', 'placeholder', 'alt'],
  });
}
