import {
  ARC_AGENTIC_COMMERCE,
  ARC_IDENTITY,
  ARC_REPUTATION,
  ARC_USDC,
  ARC_VALIDATION,
  USDC_DECIMALS,
  isAddress,
} from "./chain";

export type PaircDeployments = {
  introEscrow: string;
  bountyEscrow: string;
  paircReputation: string;
  config: string;
};

function addr(value: string | undefined): string {
  const trimmed = value?.trim() ?? "";
  return isAddress(trimmed) ? trimmed : "";
}

/** Pairc escrow addresses. Empty until a deploy writes them into the environment. */
export function readDeployments(): PaircDeployments {
  return {
    introEscrow: addr(process.env.PAIRC_INTRO_ESCROW),
    bountyEscrow: addr(process.env.PAIRC_BOUNTY_ESCROW),
    paircReputation: addr(process.env.PAIRC_REPUTATION),
    config: addr(process.env.PAIRC_CONFIG),
  };
}

export function escrowsDeployed(deployments: PaircDeployments = readDeployments()): boolean {
  return Boolean(deployments.introEscrow && deployments.bountyEscrow);
}

export function chainSnapshot() {
  const deployments = readDeployments();
  return {
    chainId: 5042002,
    usdc: ARC_USDC,
    usdcDecimals: USDC_DECIMALS,
    identityRegistry: ARC_IDENTITY,
    reputationRegistry: ARC_REPUTATION,
    validationRegistry: ARC_VALIDATION,
    agenticCommerce: ARC_AGENTIC_COMMERCE,
    deployments,
    deployed: escrowsDeployed(deployments),
  };
}
