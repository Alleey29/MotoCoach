import { Router, type IRouter } from "express";
import {
  createSession,
  getSession,
  updateTrack,
  addRider,
  removeRider,
  endSession,
  serializeSession,
  serializeRider,
} from "../coach/sessions";

const router: IRouter = Router();

router.post("/sessions", (req, res) => {
  const { trackName, startLine, splits, discipline } = req.body ?? {};
  const s = createSession({
    trackName: typeof trackName === "string" ? trackName.slice(0, 60) : "",
    startLine: startLine ?? null,
    splits: Array.isArray(splits) ? splits.slice(0, 3) : [],
    discipline: discipline === "enduro" ? "enduro" : "cross",
  });
  res.json({ code: s.code, id: s.id, track: s.track });
});

router.get("/sessions/:code", (req, res) => {
  const s = getSession(req.params.code);
  if (!s) return res.status(404).json({ error: "not_found" });
  res.json(serializeSession(s));
});

router.patch("/sessions/:code/track", (req, res) => {
  const s = updateTrack(req.params.code, req.body ?? {});
  if (!s) return res.status(404).json({ error: "not_found" });
  res.json({ ok: true, track: s.track });
});

router.post("/sessions/:code/riders", (req, res) => {
  const { name, slot } = req.body ?? {};
  const r = addRider(req.params.code, String(name ?? ""), typeof slot === "number" ? slot : undefined);
  if (!r) return res.status(404).json({ error: "session_not_found_or_full" });
  res.json(serializeRider(r));
});

router.delete("/sessions/:code/riders/:riderId", (req, res) => {
  removeRider(req.params.code, req.params.riderId);
  res.json({ ok: true });
});

router.delete("/sessions/:code", (req, res) => {
  endSession(req.params.code);
  res.json({ ok: true });
});

export default router;
