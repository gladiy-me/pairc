import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// Only isolated tests may use an ephemeral key. A persisted database always needs its own key.
const testKey = process.env.NODE_ENV === "test" ? randomBytes(32) : undefined;
function contactKey() {
  if (testKey) return testKey;
  const value = process.env.PAIRC_CONTACT_KEY?.trim() || "";
  const key = Buffer.from(value, "base64");
  if (key.length !== 32 || key.toString("base64") !== value) throw Error("Contact storage is unavailable.");
  return key;
}
export function sealContact(owner: string, value: string) {
  if (!value) return "";
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", contactKey(), nonce);
  cipher.setAAD(Buffer.from("pairc.contact.v1:" + owner));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [
    "v1",
    nonce.toString("base64url"),
    data.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
  ].join(".");
}
export function openContact(owner: string, sealed: string) {
  if (!sealed) return "";
  try {
    const [version, iv, data, tag, ...rest] = sealed.split(".");
    if (version !== "v1" || rest.length) throw Error();
    const nonce = Buffer.from(iv, "base64url");
    const mac = Buffer.from(tag, "base64url");
    if (nonce.length !== 12 || mac.length !== 16) throw Error();
    const cipher = createDecipheriv("aes-256-gcm", contactKey(), nonce, { authTagLength: 16 });
    cipher.setAAD(Buffer.from("pairc.contact.v1:" + owner));
    cipher.setAuthTag(mac);
    return Buffer.concat([cipher.update(Buffer.from(data, "base64url")), cipher.final()]).toString("utf8");
  } catch {
    throw Error("Contact storage is unavailable.");
  }
}
