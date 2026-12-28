/** Allow only in-app OAuth consent URLs so sign-in can return to the original request. */
export function safeAuthorizeReturnPath(value: string): string | null {
  if (!value) return null;
  let path = value.trim();
  if (!path.startsWith("/")) {
    try {
      path = decodeURIComponent(path);
    } catch {
      return null;
    }
  }
  if (!path.startsWith("/oauth/authorize")) return null;
  if (path.startsWith("//") || path.includes("\\") || path.includes("\n") || path.includes("\r")) {
    return null;
  }
  const suffix = path.slice("/oauth/authorize".length);
  if (suffix && !suffix.startsWith("?")) return null;
  return path;
}

export function authorizeReturnPath(params: URLSearchParams): string {
  const query = params.toString();
  return query ? `/oauth/authorize?${query}` : "/oauth/authorize";
}

export function homeWithAuthorizeReturn(returnPath: string): string {
  const safe = safeAuthorizeReturnPath(returnPath);
  if (!safe) return "/";
  return `/?returnTo=${encodeURIComponent(safe)}`;
}
