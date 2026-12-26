let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;
let onSignedOut = () => {};

export const setAccessToken = (token: string | null) => { accessToken = token; };
export const setSignedOutHandler = (handler: () => void) => { onSignedOut = handler; };

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function requestRefresh(): Promise<boolean> {
  const response = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
  if (response.status === 401) return false;
  if (!response.ok) throw new ApiError(response.status, "Could not reach the server. Try again.");
  setAccessToken((await response.json()).accessToken);
  return true;
}

// Refresh tokens are single-use, so only one refresh may run: per tab (shared promise)
// and across tabs (Web Lock).
export function refreshSession(): Promise<boolean> {
  refreshing ??= (navigator.locks
    ? navigator.locks.request("tracker-refresh", requestRefresh)
    : requestRefresh()
  ).finally(() => { refreshing = null; }) as Promise<boolean>;
  return refreshing;
}

export async function api<T = void>(path: string, method = "GET", body?: unknown, retry = true): Promise<T> {
  const usedToken = accessToken;
  const response = await fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: {
      ...(body !== undefined && { "Content-Type": "application/json" }),
      ...(usedToken && { Authorization: `Bearer ${usedToken}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // A 401 from login or register means bad credentials, not an expired token.
  const isCredentialCall = path === "/auth/login" || path === "/auth/register";
  if (response.status === 401 && retry && !isCredentialCall) {
    // Another request may already have replaced the token while this one was in flight.
    if (usedToken !== accessToken || (await refreshSession())) return api<T>(path, method, body, false);
    setAccessToken(null);
    onSignedOut();
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const fields = Object.entries(data?.details?.fieldErrors ?? {})
      .map(([field, messages]) => `${field}: ${(messages as string[]).join(", ")}`);
    throw new ApiError(response.status, fields.join("; ") || data?.error || "Request failed. Is the API running?");
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}
