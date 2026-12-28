import { authorizationServerMetadata, oauthCors } from "@/lib/oauthMeta";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return authorizationServerMetadata(request);
}

export function OPTIONS() {
  return oauthCors();
}
