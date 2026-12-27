#!/usr/bin/env node
/** Run matching for the current local viewer against the Pairc app. */
const API = (process.env.PAIRC_API_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const res = await fetch(`${API}/api/match`, { method: "POST" });
const data = await res.json();
if (!res.ok) {
  console.error(data);
  process.exit(1);
}
console.log(JSON.stringify(data, null, 2));
