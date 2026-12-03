#!/usr/bin/env node
// Ed25519 签名（算法与文件名规则见 docs/ACTION_DEVELOPER_GUIDE.md §7.3）。
// 用法：
//   node tools/moni_sign.mjs sign path/to/pkg.zip
//   node tools/moni_sign.mjs verify path/to/pkg.zip path/to/public.pem
//   node tools/moni_sign.mjs keygen
// 私钥来源（优先级）：MONI_ACTION_KEY 指定的 pem → 当前目录 moni-action-signing.pem
// → Secrets 仓 ci/moni.env 的 MONI_ACTION_SIGNING_KEY_B64（可用 MONI_ENV_FILE 改路径）。
// 统一用这份钥匙，保证与已上架动作同一把（市场公钥不用换）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, sign, verify } from "node:crypto";

const [, , command, zipPath, publicPath] = process.argv;

function privateKeyPem() {
  if (process.env.MONI_ACTION_KEY) return readFileSync(process.env.MONI_ACTION_KEY);
  if (existsSync("moni-action-signing.pem")) return readFileSync("moni-action-signing.pem");
  const envFile = process.env.MONI_ENV_FILE || "d:/work/Secrets/ci/moni.env";
  const line = existsSync(envFile)
    ? readFileSync(envFile, "utf8")
        .split(/\r?\n/)
        .find((l) => l.startsWith("MONI_ACTION_SIGNING_KEY_B64="))
    : undefined;
  if (!line) throw new Error(`找不到签名私钥：设置 MONI_ACTION_KEY，或检查 ${envFile}`);
  return Buffer.from(line.slice("MONI_ACTION_SIGNING_KEY_B64=".length).trim(), "base64");
}

if (command === "keygen") {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  writeFileSync(
    "moni-action-signing.pem",
    privateKey.export({ type: "pkcs8", format: "pem" }),
  );
  const raw = publicKey.export({ type: "spki", format: "der" }).subarray(-32);
  writeFileSync(
    "moni-action-public.pem",
    publicKey.export({ type: "spki", format: "pem" }),
  );
  console.log("public key (base64, 32 bytes):", raw.toString("base64"));
} else if (command === "sign") {
  const signature = sign(null, readFileSync(zipPath), privateKeyPem()).toString("base64");
  writeFileSync(`${zipPath}.sig`, signature);
  console.log(`${zipPath}.sig (${signature.length} chars)`);
} else if (command === "verify") {
  const key = readFileSync(publicPath);
  const signature = Buffer.from(
    readFileSync(`${zipPath}.sig`, "utf8").trim(),
    "base64",
  );
  const ok = verify(null, readFileSync(zipPath), key, signature);
  console.log(ok ? "OK" : "INVALID");
  process.exit(ok ? 0 : 1);
} else {
  console.error("usage: moni_sign.mjs keygen|sign|verify ...");
  process.exit(2);
}
