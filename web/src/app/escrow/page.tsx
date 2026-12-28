import { readDeployments } from "@/lib/deployments";
import { readIntroEscrowPrefill } from "@/lib/escrowPrefill";
import { Desk } from "./Desk";

export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const intro = params.kind === "intro";
  const config = readDeployments();
  const prefill = intro ? readIntroEscrowPrefill(params) : { commitment: params.commitment || "", amount: params.amount || "" };
  return (
    <Desk
      key={JSON.stringify(params)}
      kind={intro ? "intro" : "bounty"}
      contract={intro ? config.introEscrow : config.bountyEscrow}
      config={config.config}
      initialAmount={prefill.amount || (intro ? "10" : "")}
      commitment={prefill.commitment || ""}
      initialRecipient={intro ? prefill.recipient || "" : ""}
      initialMine={intro ? prefill.mine || "" : ""}
      initialTheirs={intro ? prefill.theirs || "" : ""}
    />
  );
}
