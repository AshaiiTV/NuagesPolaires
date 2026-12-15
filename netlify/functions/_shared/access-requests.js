"use strict";
const { randomUUID } = require("node:crypto");

// Keep contact handles out of np_store, its backups, game exports and bundles.
// Expire open requests on every queue operation. Closing one deletes it immediately.
async function accessRequests(sql, action, body, isValidPseudo) {
  const invalid = { status: 400, data: { ok: false } };
  const publicRequest = action === "request_access_help";
  const closing = action === "admin_close_request";
  const kind = body.kind;
  const discord = typeof body.discord === "string" ? body.discord.trim().replace(/^@/, "").toLowerCase() : "";
  const pseudo = kind === "access" && typeof body.pseudo === "string" ? body.pseudo.trim() : "";
  if (publicRequest && (
    !["access", "invite"].includes(kind) || (kind === "access" && !isValidPseudo(pseudo)) ||
    !/^[a-z0-9._]{2,32}$/.test(discord) || discord.includes("..")
  )) return invalid;
  if (closing && (typeof body.id !== "string" || !/^[a-f0-9-]{36}$/.test(body.id))) return invalid;

  await sql`CREATE TABLE IF NOT EXISTS np_access_requests (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, discord TEXT NOT NULL, pseudo TEXT NOT NULL,
    submitted TIMESTAMPTZ NOT NULL DEFAULT now(), UNIQUE (kind, discord, pseudo)
  )`;
  await sql`DELETE FROM np_access_requests WHERE submitted <= now() - interval '7 days'`;
  if (publicRequest) {
    await sql`INSERT INTO np_access_requests (id, kind, discord, pseudo)
      VALUES (${randomUUID()}, ${kind}, ${discord}, ${pseudo}) ON CONFLICT DO NOTHING`;
    return { status: 202, data: { ok: true } };
  }
  if (closing) await sql`DELETE FROM np_access_requests WHERE id = ${body.id}`;
  const requests = await sql`SELECT id, kind, discord, pseudo, submitted FROM np_access_requests
    WHERE submitted > now() - interval '7 days' ORDER BY submitted ASC LIMIT 100`;
  return { status: 200, data: { ok: true, requests } };
}

module.exports = { accessRequests };
