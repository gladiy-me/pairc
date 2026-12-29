import { headers } from "next/headers";
import { AuthorizeResume } from "@/components/AuthorizeResume";
import { readViewer } from "@/lib/viewer";
import { readClient } from "@/lib/oauth";
import { readAuthorizeQuery } from "@/lib/oauthAuthorize";
import { authorizeReturnPath } from "@/lib/oauthReturn";

export const dynamic = "force-dynamic";

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === "string") params.set(key, value);
  }
  const headerList = await headers();
  const host = headerList.get("x-forwarded-host") || headerList.get("host") || "127.0.0.1";
  const proto = headerList.get("x-forwarded-proto") || "http";
  const request = new Request(`${proto}://${host}/oauth/authorize?${params.toString()}`, { headers: headerList });
  const query = await readAuthorizeQuery(request, params);
  const viewer = await readViewer(request);
  const returnPath = authorizeReturnPath(params);

  if ("error" in query) {
    return (
      <main className="mx-auto max-w-lg px-4 py-10">
        <h1 className="text-[28px] font-medium tracking-[-0.03em]">Cannot connect this agent</h1>
        <p className="mt-3 text-sm leading-[1.5]">{query.error}</p>
      </main>
    );
  }

  const client = await readClient(query.clientId);
  if (!viewer.verified) {
    return (
      <main className="mx-auto max-w-lg px-4 py-10">
        <AuthorizeResume />
        <h1 className="text-[28px] font-medium tracking-[-0.03em]">Sign in to Pairc</h1>
        <p className="mt-3 text-sm leading-[1.5]">
          Sign in with the wallet button above. Pairc keeps this consent URL, so you return here to allow{" "}
          {client?.clientName || "this agent"} after sign-in.
        </p>
        <p className="mt-4 break-all font-mono text-[13px] text-ink-secondary">{returnPath}</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-lg px-4 py-10">
      <h1 className="text-[28px] font-medium tracking-[-0.03em]">Allow {client?.clientName || "this agent"}?</h1>
      <p className="mt-3 text-sm leading-[1.5]">
        This agent can read your profile text and inbox summaries. Contacts and wallet keys stay private. Drafts stay
        local until you submit them in Pairc.
      </p>
      <form className="mt-6 space-y-4" method="post" action="/api/oauth/authorize">
        <input type="hidden" name="client_id" value={query.clientId} />
        <input type="hidden" name="redirect_uri" value={query.redirectUri} />
        <input type="hidden" name="response_type" value="code" />
        <input type="hidden" name="code_challenge" value={query.challenge} />
        <input type="hidden" name="code_challenge_method" value="S256" />
        <input type="hidden" name="state" value={query.state} />
        <input type="hidden" name="resource" value={query.resource} />
        <input type="hidden" name="scope" value={query.scope} />
        <label className="flex items-start gap-2 text-sm leading-[1.5]">
          <input className="mt-1" type="checkbox" name="allow_respond" value="yes" />
          Let my agent decline or flag interest. Only I can approve contact sharing.
        </label>
        <p className="text-sm leading-[1.5]">
          Off by default. When on, the agent can record yes or no on a pending intro. It still cannot sign, pay, or move
          funds.
        </p>
        <div className="flex flex-wrap gap-3">
          <button className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-white" type="submit" name="approve" value="yes">
            Allow access
          </button>
          <button
            className="inline-flex min-h-12 items-center rounded-full border border-border-strong px-5"
            type="submit"
            name="approve"
            value="no"
          >
            Deny
          </button>
        </div>
      </form>
    </main>
  );
}
