import { getIdentity } from "../../cursor/identity";
import { readSessionAddress } from "./session";

export type Viewer = {
  key: string;
  name: string;
  simulated: boolean;
  verified: boolean;
};

function shortWallet(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export async function readViewer(request: Request): Promise<Viewer> {
  const identity = await getIdentity(request);
  // A Grok Build header wins when the host signed one. Local simulation is not a header.
  if (identity.verified && !identity.simulated) {
    const stage = identity.stage === "preview" ? "preview:" : "";
    return {
      key: `${stage}${identity.sub}`,
      name: identity.name,
      simulated: false,
      verified: true,
    };
  }

  const address = await readSessionAddress(request);
  if (address) {
    return {
      key: `wallet:${address}`,
      name: shortWallet(address),
      simulated: false,
      verified: true,
    };
  }

  // Local dev server only: the identity helper simulates a viewer when no host header exists.
  if (identity.verified && identity.simulated && process.env.NODE_ENV !== "production" && !process.env.DATABASE_URL?.trim()) {
    return {
      key: identity.sub,
      name: identity.name,
      simulated: true,
      verified: true,
    };
  }

  return { key: "anon", name: "", simulated: false, verified: false };
}
