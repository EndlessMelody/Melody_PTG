import { endpoint, json } from '../../../lib/server/http';
import { emailLoginEnabled } from '../../../lib/server/account';
export const GET = endpoint(async () => json({ enabled: emailLoginEnabled() }));
