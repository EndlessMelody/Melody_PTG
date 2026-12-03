import type { Booking } from './types';
const escape = (s: string) =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
const stamp = (s: string) =>
  new Date(s)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
export function bookingCalendar(b: Booking) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Melody//Session//VI',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${b.id}@melody-session`,
    `SEQUENCE:${b.reschedule_count}`,
    `DTSTAMP:${stamp(new Date().toISOString())}`,
    `DTSTART:${stamp(b.starts_at!)}`,
    `DTEND:${stamp(b.ends_at!)}`,
    `SUMMARY:${escape('Buổi chụp cùng Melody' + (b.concept ? ' — ' + b.concept : ''))}`,
    `LOCATION:${escape(b.location)}`,
    `DESCRIPTION:${escape(b.session_note || 'Kiểm tra checklist trong portal trước buổi chụp.')}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  // RFC 5545 folding counts UTF-8 octets, not JavaScript characters.
  return (
    lines
      .map((line) => {
        let result = '',
          chunk = '';
        for (const char of line) {
          if (new TextEncoder().encode(chunk + char).length > 73) {
            result += chunk + '\r\n ';
            chunk = '';
          }
          chunk += char;
        }
        return result + chunk;
      })
      .join('\r\n') + '\r\n'
  );
}
