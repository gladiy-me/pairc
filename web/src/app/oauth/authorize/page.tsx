import { headers } from "next/headers";
import Link from "next/link";
import { readViewer } from "@/lib/viewer";
import { readClient } from "@/lib/oauth";
import { readAuthorizeQuery } from "@/lib/oauthAuthorize";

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
        <h1 className="text-[28px] font-medium tracking-[-0.03em]">Sign in to Pairc</h1>
        <p className="mt-3 text-sm leading-[1.5]">
          Sign in with your wallet on Pairc, then return to this page to allow {client?.clientName || "this agent"} to
          connect.
        </p>
        <Link className="mt-4 inline-flex min-h-11 items-center rounded-full bg-brand px-4 text-white" href="/">
          Open Pairc
        </Link>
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
          Allow my agent to answer intros
        </label>
        <p className="text-sm leading-[1.5]">
          Off by default. When on, the agent can record yes or no on a pending intro. It still cannot sign, pay, or move
          funds.
        </p>
        <button className="inline-flex min-h-12 items-center rounded-full bg-brand px-5 text-white" type="submit">
          Allow access
        </button>
      </form>
    </main>
  );
}
