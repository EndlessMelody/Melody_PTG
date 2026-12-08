import { describe, expect, it } from 'vitest';
import { stageDecodersAllowed } from './stage-csp';

describe('stage decoders CSP', () => {
  it('allows them only on stage pages, and in production only with a configured model', () => {
    for (const path of ['/', '/en/', '/work/x/', '/admin/preview/', '/admin/preview/work/x/'])
      expect(stageDecodersAllowed(path, true), path).toBe(true);
    for (const path of ['/admin/', '/admin/bookings/', '/api/public/media/x', '/portal/'])
      expect(stageDecodersAllowed(path, true), path).toBe(false);
    // CAMERA_MODEL is null until the commissioned model is delivered.
    expect(stageDecodersAllowed('/', false)).toBe(false);
  });
});
