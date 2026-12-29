import type worker from './worker';
import type { Env as ProjectEnv } from './project-object';

/** Tells TypeScript what `cloudflare:workers` provides inside tests. */
declare global {
  namespace Cloudflare {
    interface GlobalProps {
      mainModule: { default: typeof worker };
    }
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface Env extends ProjectEnv {}
  }
}
