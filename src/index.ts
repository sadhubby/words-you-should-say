import type { Env } from "./env";
import { tick } from "./tick";

export default {
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(tick(env));
  },
} satisfies ExportedHandler<Env>;
