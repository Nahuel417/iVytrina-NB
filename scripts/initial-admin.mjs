// Local command helper. Never import this module into an HTTP handler.
export async function createInitialAdmin(auth, db, { name, email, password }) {
  if (await db.prepare("SELECT id FROM user WHERE role = 'superadmin' LIMIT 1").first()) throw new Error("A superadmin already exists.");
  if (await db.prepare("SELECT id FROM user WHERE email = ? LIMIT 1").bind(email.trim().toLowerCase()).first()) throw new Error("Use a new account for the initial administrator.");
  const result = await auth.api.signUpEmail({ body: { name, email, password } });
  await db.prepare("UPDATE user SET role = 'superadmin', emailVerified = 1 WHERE id = ? AND NOT EXISTS (SELECT 1 FROM user WHERE role = 'superadmin')").bind(result.user.id).run();
  const user = await db.prepare("SELECT role FROM user WHERE id = ?").bind(result.user.id).first();
  if (user?.role !== "superadmin") throw new Error("Administrator creation did not complete.");
  await db.prepare("DELETE FROM local_mail WHERE email = ?").bind(email.trim().toLowerCase()).run();
  return result.user.id;
}
