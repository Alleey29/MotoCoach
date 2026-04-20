// In-memory live coach session store + WebSocket broadcaster.
// MVP: not persisted. Sessions auto-expire after 6h of inactivity.

import type { WebSocket } from "ws";

export type LatLon = { lat: number; lon: number };
export type LineSeg = { a: LatLon; b: LatLon };

export type TrackConfig = {
  trackName: string;
  startLine: LineSeg | null;
  splits: LineSeg[];
  discipline?: "cross" | "enduro";
};

export type RiderLap = {
  n: number;
  time: number; // ms
  splits: number[]; // ms
  ts: number; // unix ms
};

export type Rider = {
  id: string;
  slot: number; // 1..10
  name: string;
  joinedAt: number;
  lastSeenAt: number;
  laps: RiderLap[];
  bestMs?: number;
  status: "online" | "offline";
};

export type CoachSession = {
  code: string; // 4-digit code
  id: string;
  createdAt: number;
  lastActivityAt: number;
  track: TrackConfig;
  riders: Map<string, Rider>;
  // ws clients tagged with role
  clients: Set<{ ws: WebSocket; role: "coach" | "rider"; riderId?: string }>;
};

const sessions = new Map<string, CoachSession>();

const SESSION_TTL_MS = 6 * 60 * 60 * 1000;

function gc() {
  const now = Date.now();
  for (const [code, s] of sessions) {
    if (now - s.lastActivityAt > SESSION_TTL_MS) sessions.delete(code);
  }
}
setInterval(gc, 60_000).unref();

function newCode(): string {
  for (let i = 0; i < 50; i++) {
    const c = String(Math.floor(1000 + Math.random() * 9000));
    if (!sessions.has(c)) return c;
  }
  // fallback longer code
  return String(Math.floor(10000 + Math.random() * 90000));
}

export function createSession(track: TrackConfig): CoachSession {
  const code = newCode();
  const s: CoachSession = {
    code,
    id: `s_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
    lastActivityAt: Date.now(),
    track,
    riders: new Map(),
    clients: new Set(),
  };
  sessions.set(code, s);
  return s;
}

export function getSession(code: string): CoachSession | undefined {
  return sessions.get(code);
}

export function updateTrack(code: string, track: Partial<TrackConfig>) {
  const s = sessions.get(code);
  if (!s) return null;
  s.track = { ...s.track, ...track };
  s.lastActivityAt = Date.now();
  broadcast(s, { type: "track", track: s.track });
  return s;
}

export function addRider(code: string, name: string, slot?: number): Rider | null {
  const s = sessions.get(code);
  if (!s) return null;
  const used = new Set([...s.riders.values()].map((r) => r.slot));
  let assigned = slot ?? 0;
  if (!assigned || used.has(assigned)) {
    for (let i = 1; i <= 10; i++) if (!used.has(i)) { assigned = i; break; }
  }
  if (!assigned) return null; // full
  const id = `r_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const r: Rider = {
    id,
    slot: assigned,
    name: (name || "").trim().slice(0, 30) || `Förare ${assigned}`,
    joinedAt: Date.now(),
    lastSeenAt: Date.now(),
    laps: [],
    status: "online",
  };
  s.riders.set(id, r);
  s.lastActivityAt = Date.now();
  broadcast(s, { type: "rider-joined", rider: serializeRider(r) });
  return r;
}

export function removeRider(code: string, riderId: string) {
  const s = sessions.get(code);
  if (!s) return;
  s.riders.delete(riderId);
  s.lastActivityAt = Date.now();
  broadcast(s, { type: "rider-left", riderId });
}

export function recordLap(code: string, riderId: string, lap: RiderLap) {
  const s = sessions.get(code);
  if (!s) return;
  const r = s.riders.get(riderId);
  if (!r) return;
  r.laps.push(lap);
  r.lastSeenAt = Date.now();
  if (r.bestMs === undefined || lap.time < r.bestMs) r.bestMs = lap.time;
  s.lastActivityAt = Date.now();
  broadcast(s, { type: "lap", riderId, lap, bestMs: r.bestMs });
}

export function setRiderStatus(code: string, riderId: string, status: Rider["status"]) {
  const s = sessions.get(code);
  if (!s) return;
  const r = s.riders.get(riderId);
  if (!r) return;
  r.status = status;
  r.lastSeenAt = Date.now();
  broadcast(s, { type: "rider-status", riderId, status });
}

export function endSession(code: string) {
  const s = sessions.get(code);
  if (!s) return;
  for (const c of s.clients) {
    try { c.ws.close(1000, "session ended"); } catch {}
  }
  sessions.delete(code);
}

export function attachClient(s: CoachSession, ws: WebSocket, role: "coach" | "rider", riderId?: string) {
  const entry = { ws, role, riderId };
  s.clients.add(entry);
  return () => s.clients.delete(entry);
}

export function broadcast(s: CoachSession, msg: unknown, exclude?: WebSocket) {
  const data = JSON.stringify(msg);
  for (const c of s.clients) {
    if (exclude && c.ws === exclude) continue;
    try {
      if (c.ws.readyState === 1) c.ws.send(data);
    } catch {}
  }
}

export function serializeRider(r: Rider) {
  return {
    id: r.id,
    slot: r.slot,
    name: r.name,
    joinedAt: r.joinedAt,
    lastSeenAt: r.lastSeenAt,
    laps: r.laps,
    bestMs: r.bestMs,
    status: r.status,
  };
}

export function serializeSession(s: CoachSession) {
  return {
    code: s.code,
    id: s.id,
    createdAt: s.createdAt,
    track: s.track,
    riders: [...s.riders.values()].map(serializeRider),
  };
}
