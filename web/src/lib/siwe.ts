import { randomBytes } from "node:crypto";
import { createPublicClient, http, verifyMessage } from "viem";
import { parseSiweMessage } from "viem/siwe";
import { arcTestnet } from "./chain";
import { sql } from "./db";

const NONCE_TTL_MS = 10 * 60 * 1000;
const client = createPublicClient({ chain: arcTestnet, transport: http() });

export function requestHost(request: Request): string {
  return new URL(process.env.PAIRC_ORIGIN || request.url).host.toLowerCase();
}

export async function issueNonce(): Promise<string> {
  await sql("delete from siwe_nonces where expires_at <= now()");
  const nonce = randomBytes(16).toString("hex");
  const expires = new Date(Date.now() + NONCE_TTL_MS).toISOString();
  await sql("insert into siwe_nonces (nonce, expires_at) values ($1, $2)", [nonce, expires]);
  return nonce;
}

export async function consumeNonce(nonce: string): Promise<boolean> {
  const rows = await sql<{ nonce: string }>(
    `update siwe_nonces
     set used = true
     where nonce = $1 and used = false and expires_at > now()
     returning nonce`,
    [nonce],
  );
  return rows.length === 1;
}

export async function verifySiweLogin(input: {
  message: string;
  signature: string;
  host: string;
}): Promise<{ address: string } | { error: string }> {
  const parsed = parseSiweMessage(input.message);
  const address = parsed.address?.toLowerCase() ?? "";
  const nonce = parsed.nonce ?? "";
  if (!/^0x[a-f0-9]{40}$/.test(address)) return { error: "invalid address" };
  if (parsed.chainId !== arcTestnet.id) return { error: "wrong chain" };
  if ((parsed.domain ?? "").toLowerCase() !== input.host) return { error: "wrong domain" };
  if (parsed.version !== "1") return { error: "invalid message" };
  const localHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(input.host);
  const origin = process.env.PAIRC_ORIGIN
    ? new URL(process.env.PAIRC_ORIGIN).origin
    : ((process.env.NODE_ENV !== "production" || localHost) && localHost ? "http://" : "https://") + input.host;
  if (parsed.uri !== origin) return { error: "wrong URI" };
  if (
    !parsed.issuedAt ||
    !Number.isFinite(parsed.issuedAt.getTime()) ||
    parsed.issuedAt.getTime() > Date.now() + 60000 ||
    parsed.issuedAt.getTime() < Date.now() - NONCE_TTL_MS ||
    (parsed.notBefore && parsed.notBefore.getTime() > Date.now())
  )
    return { error: "invalid sign-in time" };
  if (!nonce) return { error: "missing nonce" };
  if (parsed.expirationTime && parsed.expirationTime.getTime() < Date.now()) return { error: "message expired" };

  const signature = input.signature as `0x${string}`;
  const valid = await verifyMessage({ address: address as `0x${string}`, message: input.message, signature }).catch(
    () => false,
  );
  // Contract wallets need the chain check. Fall back to it when the EOA check fails.
  const accepted =
    valid ||
    (await client
      .verifySiweMessage({
        address: address as `0x${string}`,
        message: input.message,
        signature,
        domain: input.host,
        nonce,
        chainId: arcTestnet.id,
      })
      .catch(() => false));
  if (!accepted) return { error: "invalid signature" };
  if (!(await consumeNonce(nonce))) return { error: "nonce expired or already used" };
  return { address };
}
