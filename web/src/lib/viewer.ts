import { getIdentity } from "../../cursor/identity";

export type Viewer = {
  key: string;
  name: string;
  simulated: boolean;
  verified: boolean;
};

export async function readViewer(request: Request): Promise<Viewer> {
  const identity = await getIdentity(request);
  if (!identity.verified) {
    return { key: "anon", name: "", simulated: false, verified: false };
  }
  const stage = identity.stage === "preview" ? "preview:" : "";
  return {
    key: `${stage}${identity.sub}`,
    name: identity.kind === "person" ? identity.name : identity.name,
    simulated: identity.simulated,
    verified: true,
  };
}
