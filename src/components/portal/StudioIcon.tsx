const paths: Record<string, string> = {
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  'eye-off':
    'M3 3l18 18M10.6 5.1 12 5c6.5 0 10 7 10 7a20 20 0 0 1-3.1 3.9M6.2 6.2A21 21 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.8-1.8M10 10a3 3 0 0 0 4 4',
  lock: 'M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  key: 'M15 13a5 5 0 1 0-4-8 5 5 0 0 0 4 8M11 12l-8 8M3 20v-4M3 20h4',
  workspace: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  campaigns: 'M3 10v5h4l12 5V5L7 10zM7 15l2 6h4l-2-5M22 9v7',
  facebook: 'M14 22v-9h3l1-4h-4V7c0-1 1-2 2-2h2V1h-3c-3 0-5 2-5 5v3H7v4h3v9',
  search: 'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  collapse: 'M3 4h18v16H3zM9 4v16M16 9l-3 3 3 3',
  expand: 'M3 4h18v16H3zM9 4v16M13 9l3 3-3 3',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4',
  palette:
    'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-4 2 2 0 0 1 1-4h3a3 3 0 0 0 3-3c0-4-4-7-9-7M7 10h.01M10 6h.01M15 6h.01',
  minus: 'M5 12h14',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  dashboard: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  inbox: 'M4 4h16l2 10v6H2v-6zM2 14h6l2 3h4l2-3h6',
  chat: 'M12 3C6.5 3 2 7 2 12c0 2.4 1 4.6 2.8 6.2L4 22l4.2-2c1.2.4 2.5.6 3.8.6 5.5 0 10-4 10-9s-4.5-9-10-9M8 11h.01M12 11h.01M16 11h.01',
  bookings: 'M5 3h14v18H5zM9 7h6M9 11h6M9 15h4',
  calendar: 'M4 5h16v16H4zM8 3v4M16 3v4M4 10h16M8 14h3M14 14h2',
  customers:
    'M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 8M22 21v-3a4 4 0 0 0-3-3.87',
  reports: 'M3 3v18h18M7 16v-5M12 16V7M17 16v-8',
  content: 'M3 4h18v16H3zM3 9h18M8 9v11',
  settings:
    'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8M9 3h6l1 3 3 1 2 5-2 5-3 1-1 3H9l-1-3-3-1-2-5 2-5 3-1z',
  plus: 'M12 5v14M5 12h14',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6 6 18',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 6l-6 6 6 6',
  clock: 'M12 8v5l3 2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0',
  alert: 'M12 8v5M12 17h.01M12 2 1 21h22z',
  check: 'M5 12l4 4L19 6',
  external: 'M14 3h7v7M21 3 10 14M10 3H3v18h18v-7',
  logout: 'M9 4H3v16h6M9 12h12M16 7l5 5-5 5',
};
export default function StudioIcon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      className="studio-icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name] || paths.bookings} />
    </svg>
  );
}
