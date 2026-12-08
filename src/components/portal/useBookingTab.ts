import { useEffect, useState } from 'react';
const valid = [
  'overview',
  'photos',
  'messages',
  'more',
  'payments',
  'prepare',
  'delivery',
  'activity',
  'retouch',
  'cull',
];
export function useBookingTab(admin = false) {
  const [tab, set] = useState('overview');
  useEffect(() => {
    const read = () => {
      const t = new URLSearchParams(location.search).get('tab') || 'overview';
      set(valid.includes(t) ? t : 'overview');
    };
    read();
    // AdminApp validates browser navigation before allowing a tab to unmount.
    const event = admin ? 'melody:studio-location' : 'popstate';
    window.addEventListener(event, read);
    return () => window.removeEventListener(event, read);
  }, [admin]);
  return [
    tab,
    (next: string) => {
      const url = new URL(location.href);
      url.searchParams.set('tab', next);
      history.pushState({}, '', url);
      set(next);
      if (admin) window.dispatchEvent(new Event('melody:studio-tab'));
    },
  ] as const;
}
