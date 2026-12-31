export function LoadingPreview({ kind }: { kind: "workspace" | "intro" | "reward" }) {
  const workspace = kind === "workspace";
  return (
    <div role="status" className={workspace ? "grid min-h-[420px] items-center gap-8 sm:grid-cols-2" : "rounded-[28px] bg-surface p-6 shadow-card"}>
      <span className="sr-only">{workspace ? "Opening workspace" : kind === "intro" ? "Loading introductions" : "Loading rewards"}</span>
      <div aria-hidden="true" className="space-y-5">
        <div className="h-4 w-1/3 rounded-full bg-surface-subtle" />
        <div className="h-8 w-3/4 rounded-lg bg-surface-subtle" />
        <div className="h-4 w-full rounded-full bg-surface-subtle" />
        <div className="h-4 w-2/3 rounded-full bg-surface-subtle" />
        {kind === "intro" && <div className="h-24 rounded-xl bg-surface-subtle" />}
        <div className="h-12 w-44 max-w-full rounded-full bg-brand-tint" />
      </div>
      {workspace && <div aria-hidden="true" className="mx-auto hidden size-56 rounded-[40%] bg-surface-subtle sm:block" />}
    </div>
  );
}
