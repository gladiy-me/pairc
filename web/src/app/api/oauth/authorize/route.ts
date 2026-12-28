import { requireViewer, bad } from "@/lib/http";
import { issueCode, readClient } from "@/lib/oauth";
import { readAuthorizeQuery } from "@/lib/oauthAuthorize";
import { publicOrigin } from "@/lib/publicOrigin";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer(request);
  if (viewer instanceof Response) return viewer;
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const expected = process.env.PAIRC_ORIGIN?.trim()
    ? new URL(process.env.PAIRC_ORIGIN).origin
    : host
      ? `${request.headers.get("x-forwarded-proto") || "http"}://${host}`
      : "";
  if (!origin || origin !== expected) return bad("Invalid origin", 403);
  const form = await request.formData().catch(() => null);
  if (!form) return bad("Invalid form");
  const params = new URLSearchParams();
  for (const key of ["client_id", "redirect_uri", "response_type", "code_challenge", "code_challenge_method", "state", "resource", "scope"]) {
    const value = form.get(key);
    if (typeof value === "string") params.set(key, value);
  }
  const query = await readAuthorizeQuery(request, params);
  if ("error" in query) return bad(query.error);
  const client = await readClient(query.clientId);
  if (!client) return bad("Unknown client.");
  if (form.get("approve") === "no") {
    const denied = new URL(query.redirectUri);
    denied.searchParams.set("error", "access_denied");
    if (query.state) denied.searchParams.set("state", query.state);
    denied.searchParams.set("iss", publicOrigin(request));
    return Response.redirect(denied, 303);
  }
  const code = await issueCode({
    clientId: query.clientId,
    ownerKey: viewer.key,
    redirectUri: query.redirectUri,
    codeChallenge: query.challenge,
    resource: query.resource,
    allowRespond: form.get("allow_respond") === "yes",
  });
  const redirect = new URL(query.redirectUri);
  redirect.searchParams.set("code", code);
  if (query.state) redirect.searchParams.set("state", query.state);
  redirect.searchParams.set("iss", publicOrigin(request));
  return Response.redirect(redirect, 303);
}
