import { AuthClient } from '../network/AuthClient';
import { LobbyClient } from '../network/LobbyClient';
import { SocketClient } from '../network/SocketClient';

/** Set VITE_SERVER_URL to play against another server than the one on this machine. */
export const SERVER_URL: string = import.meta.env.VITE_SERVER_URL ?? 'http://localhost:3001';

/** Who plays, and the way to the server. One per visit. */
export class Session {
  readonly auth = new AuthClient(SERVER_URL);
  private client: LobbyClient | null = null;

  /** The lobby of the logged-in player, or null for guests of this browser who never logged in. */
  get lobby(): LobbyClient | null {
    const token = this.auth.getToken();
    if (!token || !this.auth.isAuthenticated()) {
      this.client = null;
      return null;
    }
    if (this.client) this.client.updateToken(token);
    else this.client = new LobbyClient(token, SERVER_URL);
    return this.client;
  }
  newSocket(): SocketClient {
    return new SocketClient(SERVER_URL);
  }
  logout(): void {
    this.auth.logout();
    this.client = null;
  }
}
