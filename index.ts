import { Database } from "bun:sqlite";
import { mkdirSync } from "fs";

try {
  mkdirSync(`${import.meta.dir}/data`, { recursive: true });
} catch {}

const db = new Database(
  process.env.DATABASE_URL || `${import.meta.dir}/data/app.db`
);

db.exec(`
  CREATE TABLE IF NOT EXISTS entries (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    date    TEXT    NOT NULL UNIQUE,
    minutes INTEGER NOT NULL DEFAULT 0,
    notes   TEXT,
    created TEXT    DEFAULT (datetime('now'))
  )
`);

export default {
  port: process.env.PORT || 3000,
  async fetch(req: Request): Promise<Response> {
    const { pathname } = new URL(req.url);

    if (pathname === "/" || pathname === "/index.html") {
      return new Response(Bun.file(`${import.meta.dir}/public/index.html`), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    if (pathname === "/api/entries") {
      if (req.method === "GET") {
        const rows = db.query("SELECT * FROM entries ORDER BY date DESC").all();
        return Response.json(rows);
      }
      if (req.method === "POST") {
        try {
          const { date, minutes, notes } = (await req.json()) as {
            date: string;
            minutes: number;
            notes?: string;
          };
          if (!date || typeof minutes !== "number" || minutes < 0) {
            return Response.json({ error: "Invalid data" }, { status: 400 });
          }
          db.prepare(`
            INSERT INTO entries (date, minutes, notes) VALUES (?, ?, ?)
            ON CONFLICT(date) DO UPDATE SET minutes = excluded.minutes, notes = excluded.notes
          `).run(date, Math.round(minutes), notes ?? null);
          const row = db.query("SELECT * FROM entries WHERE date = ?").get(date);
          return Response.json(row, { status: 201 });
        } catch {
          return Response.json({ error: "Bad request" }, { status: 400 });
        }
      }
    }

    const delMatch = pathname.match(/^\/api\/entries\/(\d+)$/);
    if (delMatch && req.method === "DELETE") {
      db.prepare("DELETE FROM entries WHERE id = ?").run(Number(delMatch[1]));
      return Response.json({ ok: true });
    }

    return new Response("Not Found", { status: 404 });
  },
};
