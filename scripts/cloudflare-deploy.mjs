import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run("npx", ["opennextjs-cloudflare", "build"]);

if ((process.env.DATABASE_URL ?? "").trim() !== "") {
  run("node", ["scripts/migrate.mjs"]);
} else {
  console.log("migrate: DATABASE_URL is not set");
}

run("npx", ["opennextjs-cloudflare", "deploy"]);
