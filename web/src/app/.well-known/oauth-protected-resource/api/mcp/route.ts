import { oauthCors, protectedResourceMetadata } from "@/lib/oauthMeta";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return protectedResourceMetadata(request);
}

export function OPTIONS() {
  return oauthCors();
}
