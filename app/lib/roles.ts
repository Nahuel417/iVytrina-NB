export type Role = "superadmin" | "owner" | "user";

/**
 * Fail closed: any value outside the approved roles keeps normal-user access.
 * Privileged checks must use this helper instead of comparing raw strings.
 */
export function normalizeRole(value: unknown): Role {
  return value === "superadmin" || value === "owner" ? value : "user";
}

export function isSuperadmin(value: unknown): boolean {
  return normalizeRole(value) === "superadmin";
}

export function roleLabel(value: unknown): string {
  const role = normalizeRole(value);
  if (role === "superadmin") return "Superadmin";
  if (role === "owner") return "Propietario";
  return "Usuario";
}
