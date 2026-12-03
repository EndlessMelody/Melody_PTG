// Keep an embedded draft read-only, including navigation within the frame.
if (/^\/admin\/preview(?:\/|$)/.test(location.pathname)) {
  document.addEventListener(
    'click',
    (event) => {
      const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href]');
      if (!link) return;
      event.preventDefault();
      const url = new URL(link.href);
      if (url.origin === location.origin && url.hash) {
        document
          .getElementById(decodeURIComponent(url.hash.slice(1)))
          ?.scrollIntoView({ behavior: 'instant' });
      }
    },
    true,
  );
  document.addEventListener('submit', (event) => event.preventDefault(), true);
}
