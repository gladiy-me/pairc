/** Permanent host redirect used by next.config.ts. `permanent: true` is HTTP 308. */
export const HOST_REDIRECTS = [
  {
    source: "/:path*",
    has: [{ type: "host" as const, value: "pairc.vercel.app" }],
    destination: "https://pairc.xyz/:path*",
    permanent: true,
  },
];
