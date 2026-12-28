import { readDeployments } from "@/lib/deployments";
import { Desk } from "./Desk";

export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const intro = params.kind === "intro";
  const config = readDeployments();
  return (
    <Desk
      key={JSON.stringify(params)}
      kind={intro ? "intro" : "bounty"}
      contract={intro ? config.introEscrow : config.bountyEscrow}
      config={config.config}
      initialAmount={params.amount || (intro ? "10" : "")}
      commitment={params.commitment || ""}
    />
  );
}
