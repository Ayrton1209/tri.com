// Genera l'SQL per creare/aggiornare un utente del pannello regia.
// Uso:  node scripts/crea-utente.mjs email@esempio.it programmatore > utente-prog.sql
//       npx wrangler d1 execute tri-com --remote --file utente-prog.sql
// Ruoli: "programmatore" oppure "admin". La password viene chiesta a terminale.
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createInterface } from "node:readline";

const [email, ruolo] = process.argv.slice(2);
if (!email || !["admin", "programmatore"].includes(ruolo)) {
  console.error("Uso: node scripts/crea-utente.mjs <email> <admin|programmatore>");
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stderr });
rl.question("Password (min. 10 caratteri): ", (pw) => {
  rl.close();
  if (pw.length < 10) { console.error("Password troppo corta."); process.exit(1); }
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(pw, salt, 100000, 32, "sha256");
  const h = `pbkdf2$100000$${salt.toString("base64url")}$${hash.toString("base64url")}`;
  const q = (s) => "'" + s.replace(/'/g, "''") + "'";
  console.log(
    `insert into users (email, password_hash, role) values (${q(email.toLowerCase())}, ${q(h)}, ${q(ruolo)}) ` +
    `on conflict(email) do update set password_hash = excluded.password_hash, role = excluded.role;`
  );
});
