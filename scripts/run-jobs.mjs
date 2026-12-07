import { readFileSync } from "node:fs";

const text = readFileSync(new URL("../.env.local", import.meta.url), "utf8");
for (const line of text.split(/\r?\n/)) {
  const match = line.match(/^([^#=]+)=(.*)$/);
  if (match) process.env[match[1].trim()] = match[2].trim().replace(/^"|"$/g, "");
}

const secret = process.env.JOBS_SECRET;
const base = process.env.JOBS_URL ?? "http://localhost:3000";
if (!secret) {
  throw new Error("Set JOBS_SECRET in .env.local.");
}

const response = await fetch(`${base}/api/ops/jobs`, {
  method: "POST",
  headers: { authorization: `Bearer ${secret}` },
});
const body = await response.text();
if (!response.ok) {
  throw new Error(body);
}
console.log(body);
