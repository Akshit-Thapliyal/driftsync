import { config } from 'zod';

// Zod would otherwise test whether it may generate code, which our security rules forbid.
// Import this first, because Zod looks at the setting when each schema is created.
config({ jitless: true });
