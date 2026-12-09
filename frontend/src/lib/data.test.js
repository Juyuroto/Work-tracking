import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:'; // avant l'import de db.js
const { getDb } = await import('./db.js');
const { listCompanyNames, listContactNames, listApplications } = await import('./data.js');

const db = getDb();
const ins = (sql, ...p) => Number(db.prepare(sql).run(...p).lastInsertRowid);
const zeta = ins("INSERT INTO companies (name) VALUES ('zeta Fictive')");
const acme = ins("INSERT INTO companies (name) VALUES ('Acme Fictive')");
ins("INSERT INTO contacts (name) VALUES ('bob Test')");
ins("INSERT INTO contacts (name) VALUES ('Alice Test')");
ins("INSERT INTO applications (company_id, title) VALUES (?, 'Poste A')", acme);
ins("INSERT INTO applications (company_id, title) VALUES (?, 'Poste Z')", zeta);

test('listes de noms triées sans tenir compte de la casse', () => {
  assert.deepEqual(listCompanyNames().map((c) => c.name), ['Acme Fictive', 'zeta Fictive']);
  assert.deepEqual(listContactNames().map((c) => c.name), ['Alice Test', 'bob Test']);
});

test('listApplications filtre par entreprise', () => {
  assert.equal(listApplications().length, 2);
  assert.deepEqual(listApplications({ companyId: acme }).map((a) => a.title), ['Poste A']);
});
