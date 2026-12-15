// Boost X entry vehicle for the 20261214 edition.
// The entry itself is the quote posts named in POSTS.json; this program
// is the sanity gate in front of them. It checks the address list is
// canonical, complete, and from one account, mirrors it into the output
// directory, and drops a small summary next to the mirror. Any problem
// exits non-zero with the reason on stderr.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const EDITION = "boost-x-daily-20261214-2000";
const MAX_POSTS = 4;

const here = dirname(fileURLToPath(import.meta.url));
const sourceDir = process.env.MAKEFUN_BOT_DIR ?? here;
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? join(here, "out");

function fail(reason: string): never {
  console.error(`boostx entry rejected: ${reason}`);
  process.exit(1);
}

let parsed: unknown;
try {
  parsed = JSON.parse(readFileSync(join(sourceDir, "POSTS.json"), "utf8"));
} catch {
  fail("POSTS.json is missing or not valid JSON");
}

const postsField = (parsed as { posts?: unknown }).posts;
if (!Array.isArray(postsField)) fail("POSTS.json needs a posts array");
const posts = postsField as unknown[];
if (posts.some((entry) => typeof entry !== "string")) {
  fail("every post address must be a string");
}
const addresses = posts as string[];
if (addresses.length === 0 || addresses.length > MAX_POSTS) {
  fail(`expected 1-${MAX_POSTS} posts, found ${addresses.length}`);
}

// Placeholder rows are the scaffold state, not an entry: mirror them so
// the template still runs green, but say plainly that nothing is entered.
const placeholders = addresses.filter((a) => a.includes("TO_BE_FILLED"));
if (placeholders.length === addresses.length) {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(
    join(outputDir, "POSTS.json"),
    JSON.stringify({ posts: addresses }, null, 2) + "\n",
  );
  console.log("template only: no quote post addresses entered yet");
  process.exit(0);
}
if (placeholders.length > 0) fail("placeholder mixed with real addresses");

// Canonical form only. The house matcher compares literal addresses, so
// aliases, query strings, and trailing slashes are treated as defects
// here rather than silently normalised away.
const ADDRESS = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([1-9]\d{14,19})$/;
const accounts = new Set<string>();
const ids: bigint[] = [];
for (const address of addresses) {
  const match = ADDRESS.exec(address);
  if (!match) fail(`non-canonical post address: ${address}`);
  accounts.add(match[1].toLowerCase());
  ids.push(BigInt(match[2]));
}
if (accounts.size !== 1) fail("posts must all come from one X account");
if (new Set(ids.map(String)).size !== ids.length) {
  fail("the same post is named twice");
}
// Status ids are snowflakes: they grow with time, so an ascending list
// is also a chronological one. Disorder usually means a stale address.
for (let i = 1; i < ids.length; i++) {
  if (ids[i] <= ids[i - 1]) fail("posts must be listed oldest first");
}

mkdirSync(outputDir, { recursive: true });
writeFileSync(
  join(outputDir, "POSTS.json"),
  JSON.stringify({ posts: addresses }, null, 2) + "\n",
);
const summary = {
  edition: EDITION,
  account: [...accounts][0],
  count: addresses.length,
  first_id: ids[0].toString(),
  last_id: ids[ids.length - 1].toString(),
  id_span: (ids[ids.length - 1] - ids[0]).toString(),
};
writeFileSync(
  join(outputDir, "summary.json"),
  JSON.stringify(summary, null, 2) + "\n",
);
console.log(
  `ok: ${summary.count} quote post(s) from @${summary.account} (${EDITION})`,
);
for (const address of addresses) console.log(`  ${address}`);
