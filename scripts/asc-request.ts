// Shared authenticated HTTP boundary; callers own JWT timing and response parsing.
type JsonRequest = { method: string; body?: unknown };

export async function ascRequest(
  jwt: string,
  path: string,
  options?: JsonRequest,
): Promise<Response> {
  const headers = { Authorization: `Bearer ${jwt}` };
  const res = await fetch(
    `https://api.appstoreconnect.apple.com${path}`,
    options
      ? {
          method: options.method,
          headers: { ...headers, "Content-Type": "application/json" },
          body: options.body === undefined ? null : JSON.stringify(options.body),
        }
      : { headers },
  );
  if (!res.ok)
    throw new Error(`${options?.method ?? "GET"} ${path}: ${res.status} ${await res.text()}`);
  return res;
}
