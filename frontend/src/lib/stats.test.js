import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_PATH = ':memory:'; // avant l'import de db.js
const { getDb } = await import('./db.js');
const { getDashboard } = await import('./stats.js');

const TODAY = '2026-11-20'; // vendredi
const db = getDb();
let companyId;

beforeEach(() => {
  db.exec('DELETE FROM interactions; DELETE FROM applications; DELETE FROM companies;');
  companyId = Number(db.prepare("INSERT INTO companies (name) VALUES ('Acme Fictive')").run().lastInsertRowid);
});

function app(status, applied_on = null, next_action_on = null) {
  return Number(
    db
      .prepare('INSERT INTO applications (company_id, title, status, applied_on, next_action_on) VALUES (?, ?, ?, ?, ?)')
      .run(companyId, 'Poste test', status, applied_on, next_action_on).lastInsertRowid,
  );
}
function interaction(applicationId, happened_on, kind = 'mail') {
  db.prepare('INSERT INTO interactions (application_id, happened_on, kind) VALUES (?, ?, ?)').run(applicationId, happened_on, kind);
}
const followUps = () => getDashboard(TODAY).followUps;

test('relance : due à J-7, pas à J-6', () => {
  const due = app('envoyee', '2026-11-13');
  app('envoyee', '2026-11-14');
  const f = followUps();
  assert.deepEqual(f.map((x) => x.id), [due]);
  assert.equal(f[0].reason, 'Sans nouvelle depuis 7 jours');
});

test('relance : un échange récent repousse, un échange ancien non', () => {
  const a = app('relancee', '2026-11-01');
  interaction(a, '2026-11-18');
  assert.equal(followUps().length, 0);
  interaction(a, '2026-11-10'); // le plus récent compte (18/11), pas le dernier inséré
  assert.equal(followUps().length, 0);
  const b = app('envoyee', '2026-11-01');
  interaction(b, '2026-11-13');
  assert.deepEqual(followUps().map((x) => x.id), [b]);
});

test('relance : next_action_on <= today → « Action prévue »', () => {
  const a = app('envoyee', '2026-11-19', '2026-11-20');
  app('envoyee', '2026-11-19', '2026-11-21'); // action future : pas due
  const f = followUps();
  assert.deepEqual(f.map((x) => x.id), [a]);
  assert.equal(f[0].reason, 'Action prévue');
});

test('relance : jamais pour a_postuler, refus, offre', () => {
  for (const s of ['a_postuler', 'refus', 'offre']) app(s, '2026-01-01', '2026-01-02');
  assert.equal(followUps().length, 0);
});

test('taux : jeu connu et null sans candidature envoyée', () => {
  app('a_postuler');
  assert.equal(getDashboard(TODAY).responseRate, null);
  assert.equal(getDashboard(TODAY).interviewRate, null);
  app('envoyee'); app('relancee'); app('entretien'); app('offre'); app('refus'); app('sans_reponse'); app('envoyee');
  const d = getDashboard(TODAY);
  assert.equal(d.sentCount, 7);
  assert.equal(d.responseRate, 3 / 7);
  assert.equal(d.interviewRate, 2 / 7);
});

test('perWeek : 12 lundis consécutifs, zéros, frontière dimanche/lundi', () => {
  app('envoyee', '2026-11-15'); // dimanche → semaine du 09/11
  app('envoyee', '2026-11-16'); // lundi → semaine du 16/11
  app('envoyee', '2026-11-16');
  app('envoyee', '2026-08-30'); // avant la fenêtre : ignorée
  const w = getDashboard(TODAY).perWeek;
  assert.equal(w.length, 12);
  assert.equal(w[0].week_start, '2026-08-31');
  assert.equal(w[11].week_start, '2026-11-16');
  for (const x of w) assert.equal(new Date(`${x.week_start}T00:00:00Z`).getUTCDay(), 1);
  for (let i = 1; i < 12; i++) {
    assert.equal((Date.parse(w[i].week_start) - Date.parse(w[i - 1].week_start)) / 864e5, 7);
  }
  assert.equal(w[10].count, 1);
  assert.equal(w[11].count, 2);
  assert.equal(w.reduce((s, x) => s + x.count, 0), 3);
});

test('entretiens à venir : futur et aujourd\'hui inclus, passé et autres types exclus', () => {
  const a = app('entretien');
  interaction(a, '2026-11-25', 'entretien');
  interaction(a, '2026-11-20', 'entretien');
  interaction(a, '2026-11-19', 'entretien');
  interaction(a, '2026-11-30', 'mail');
  assert.deepEqual(getDashboard(TODAY).upcomingInterviews.map((x) => x.happened_on), ['2026-11-20', '2026-11-25']);
});
