import type { Response } from 'express';

interface SseClient {
  id: string;
  res: Response;
  heartbeat: ReturnType<typeof setInterval>;
}

const MAX_STREAMS_PER_USER = 5;
const HEARTBEAT_MS = 25_000;

class RealtimeHub {
  private clients = new Map<string, Set<SseClient>>();
  private seq = 0;

  registerClient(userId: string, res: Response): () => void {
    const key = String(userId);
    let set = this.clients.get(key);
    if (!set) {
      set = new Set();
      this.clients.set(key, set);
    }

    // Cap concurrent streams per user to protect server memory
    if (set.size >= MAX_STREAMS_PER_USER) {
      const oldest = set.values().next().value;
      if (oldest) {
        clearInterval(oldest.heartbeat);
        try {
          oldest.res.end();
        } catch {
          // ignore
        }
        set.delete(oldest);
      }
    }

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        cleanup();
      }
    }, HEARTBEAT_MS);
    if (typeof heartbeat.unref === 'function') heartbeat.unref();

    const client: SseClient = { id: `sse-${++this.seq}`, res, heartbeat };
    set.add(client);

    const cleanup = () => {
      clearInterval(client.heartbeat);
      const current = this.clients.get(key);
      if (current) {
        current.delete(client);
        if (current.size === 0) this.clients.delete(key);
      }
    };

    return cleanup;
  }

  sendToUser(userId: string, eventName: string, payload: unknown): number {
    const key = String(userId);
    const set = this.clients.get(key);
    if (!set || set.size === 0) return 0;

    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    let delivered = 0;
    for (const client of Array.from(set)) {
      try {
        client.res.write(frame);
        delivered++;
      } catch {
        clearInterval(client.heartbeat);
        set.delete(client);
      }
    }
    if (set.size === 0) this.clients.delete(key);
    return delivered;
  }

  isUserOnline(userId: string): boolean {
    const set = this.clients.get(String(userId));
    return Boolean(set && set.size > 0);
  }

  stats() {
    let totalConnections = 0;
    for (const s of this.clients.values()) totalConnections += s.size;
    return {
      onlineUsers: this.clients.size,
      totalConnections,
    };
  }
}

export const realtimeHub = new RealtimeHub();
