#!/usr/bin/env node
// Ed25519 签名（算法与文件名规则见 docs/ACTION_DEVELOPER_GUIDE.md §7.3）。
// 用法：
//   MONI_ACTION_KEY=<私钥 pem> node tools/moni_sign.mjs sign path/to/pkg.zip
//   node tools/moni_sign.mjs verify path/to/pkg.zip path/to/public.pem
//   node tools/moni_sign.mjs keygen
// 私钥默认读当前目录 moni-action-signing.pem；CI/本机可指向 Secrets 仓库里的那份，
// 保证与已上架动作同一把钥匙（市场公钥不用换）。
import { readFileSync, writeFileSync } from "node:fs";
import { generateKeyPairSync, sign, verify } from "node:crypto";

const [, , command, zipPath, publicPath] = process.argv;
const keyPath = process.env.MONI_ACTION_KEY || "moni-action-signing.pem";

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
  const key = readFileSync(keyPath);
  const signature = sign(null, readFileSync(zipPath), key).toString("base64");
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
