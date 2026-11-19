export async function commerceRequest<T>(path: string, method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method, signal, credentials: "same-origin", cache: "no-store",
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const data = await response.json() as T & { message?: string };
  if (response.status === 401 && typeof window !== "undefined") {
    const next = window.location.pathname + window.location.search;
    window.location.assign(`/auth/login?next=${encodeURIComponent(next)}`);
    throw new Error("Inicia sesión para continuar.");
  }
  if (!response.ok) throw new Error(data.message || "No se pudo completar la solicitud. Inténtalo de nuevo.");
  return data;
}
