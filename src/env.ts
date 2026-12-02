export interface Env {
  PINGS: KVNamespace;
  TIMEZONE: string;
  WINDOW_START: string;
  WINDOW_END: string;
  MIN_PINGS: string;
  MAX_PINGS: string;
  MIN_GAP_MIN: string;
  PARTNER: string;
  BOT_TOKEN: string; // secret
  CHAT_ID: string; // secret
}
