// Writes public/.well-known/assetlinks.json before the web build, so Android
// opens invite links (https://<site>/join?code=...) straight in the app.
// Needs ANDROID_SHA256_CERT_FINGERPRINTS (comma separated, from
// `npx eas-cli credentials` or Play Console > App integrity). Without it the
// file is removed and links open in the browser, which offers "Abrir no app".
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = { ...process.env };
const dotenv = join(root, ".env");
if (existsSync(dotenv))
  for (const line of readFileSync(dotenv, "utf8").split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (match && env[match[1]] === undefined) env[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }

const target = join(root, "public", ".well-known", "assetlinks.json");
const fingerprints = (env.ANDROID_SHA256_CERT_FINGERPRINTS ?? "")
  .split(",")
  .map((value) => value.trim().toUpperCase())
  .filter(Boolean);
if (!fingerprints.length) {
  rmSync(target, { force: true });
  console.log("assetlinks.json: ANDROID_SHA256_CERT_FINGERPRINTS not set, skipped.");
} else {
  mkdirSync(dirname(target), { recursive: true });
  const statement = [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: env.ANDROID_PACKAGE_NAME ?? "br.com.finora.familia",
        sha256_cert_fingerprints: fingerprints,
      },
    },
  ];
  writeFileSync(target, `${JSON.stringify(statement, null, 2)}\n`);
  console.log(`assetlinks.json written for ${fingerprints.length} certificate(s).`);
}
