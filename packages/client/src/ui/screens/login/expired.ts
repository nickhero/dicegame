import type { App } from '../../../app/app';
import { AuthExpiredError } from '../../../network/LobbyClient';

/** The server no longer knows who this is: back to the gate, with the reason. True if that was the matter. */
export function sentToLogin(app: App, err: unknown): boolean {
  if (!(err instanceof AuthExpiredError)) return false;
  app.session.logout();
  void app.go('login', { message: err.message });
  return true;
}

/** What browsers and the socket say when nobody is at the other end: every one says it differently, none for players. */
const nobodyThere = (err: Error): boolean =>
  err instanceof TypeError || /^(xhr (poll|post) error|websocket error|timeout)$/.test(err.message);
export const messageOf = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? (nobodyThere(err) ? 'The server does not answer.' : err.message) : fallback;
