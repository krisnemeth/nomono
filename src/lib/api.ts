"use client";

/** Thrown when the request never reached the server. */
export class Offline extends Error {
  constructor() { super("You're offline. Connect and try again."); }
}

export async function api<T = void>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, json === undefined ? rest : { ...rest, body: JSON.stringify(json), headers: { "content-type": "application/json" } });
  } catch { throw new Offline(); }
  if (res.status === 401) location.href = "/auth/sign-in";
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Something went wrong. Try again.");
  return (res.status === 204 ? undefined : await res.json()) as T;
}
