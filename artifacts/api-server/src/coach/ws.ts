import type { Server as HttpServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import {
  getSession,
  attachClient,
  broadcast,
  recordLap,
  setRiderStatus,
  serializeSession,
} from "./sessions";
import { logger } from "../lib/logger";

const WS_PATH = "/api/coach/ws";

export function attachCoachWs(server: HttpServer) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    try {
      const url = new URL(req.url ?? "", "http://x");
      if (url.pathname !== WS_PATH) {
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req, url);
      });
    } catch (err) {
      logger.error({ err }, "WS upgrade failed");
      try { socket.destroy(); } catch {}
    }
  });

  wss.on("connection", (ws: WebSocket, _req, url: URL) => {
    const code = url.searchParams.get("code") ?? "";
    const role = (url.searchParams.get("role") ?? "rider") as "coach" | "rider";
    const riderId = url.searchParams.get("riderId") ?? undefined;
    const session = getSession(code);
    if (!session) {
      ws.send(JSON.stringify({ type: "error", error: "session_not_found" }));
      ws.close(1008, "session_not_found");
      return;
    }

    const detach = attachClient(session, ws, role, riderId);

    // Send initial snapshot
    try {
      ws.send(JSON.stringify({ type: "snapshot", session: serializeSession(session) }));
    } catch {}

    if (role === "rider" && riderId) {
      setRiderStatus(code, riderId, "online");
    }

    let pingTimer: NodeJS.Timeout | null = setInterval(() => {
      try { ws.ping(); } catch {}
    }, 25_000);

    ws.on("message", (raw) => {
      let msg: any;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (!msg || typeof msg !== "object") return;

      switch (msg.type) {
        case "lap": {
          if (role !== "rider" || !riderId) return;
          const lap = msg.lap;
          if (!lap || typeof lap.n !== "number" || typeof lap.time !== "number") return;
          recordLap(code, riderId, {
            n: lap.n,
            time: lap.time,
            splits: Array.isArray(lap.splits) ? lap.splits : [],
            ts: typeof lap.ts === "number" ? lap.ts : Date.now(),
          });
          break;
        }
        case "rider-status": {
          if (role !== "rider" || !riderId) return;
          const status = msg.status === "offline" ? "offline" : "online";
          setRiderStatus(code, riderId, status);
          break;
        }
        case "coach-msg": {
          if (role !== "coach") return;
          // Coach can broadcast a short message to a rider (e.g. text/voice cue)
          broadcast(session, { type: "coach-msg", to: msg.to, text: String(msg.text ?? "").slice(0, 140) });
          break;
        }
        default:
          break;
      }
    });

    const cleanup = () => {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      detach();
      if (role === "rider" && riderId) {
        setRiderStatus(code, riderId, "offline");
      }
    };
    ws.on("close", cleanup);
    ws.on("error", cleanup);
  });

  logger.info({ path: WS_PATH }, "Coach WebSocket attached");
}
