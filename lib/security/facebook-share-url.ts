/**
 * The only thing /api/resolve-url is for: turning a facebook.com/share/... link into the video it
 * points at. It used to fetch whatever address a visitor sent, from inside our server.
 */
const HOSTS = new Set(["facebook.com", "fb.watch", "fb.com"]);

export function facebookUrl(raw: string | null | undefined, base?: string): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw, base);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    return HOSTS.has(host) || host.endsWith(".facebook.com") ? url : null;
  } catch {
    return null;
  }
}
