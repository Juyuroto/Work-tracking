import { getDb } from './db.js';
import { localToday } from './format.js';
import { APPLICATION_STATUSES } from './validate.js';

// Calcul en UTC sur des dates pures : pas de décalage d'heure d'été.
function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function mondayOf(iso) {
  const day = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0 = dimanche
  return addDays(iso, -((day + 6) % 7));
}

export function getDashboard(today = localToday()) {
  const db = getDb();

  const byStatus = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s.value, 0]));
  for (const r of db.prepare('SELECT status, COUNT(*) AS n FROM applications GROUP BY status').all()) {
    byStatus[r.status] = r.n;
  }

  const sentCount = Object.values(byStatus).reduce((a, b) => a + b, 0) - byStatus.a_postuler;
  const rate = (n) => (sentCount ? n / sentCount : null);
  const responseRate = rate(byStatus.entretien + byStatus.offre + byStatus.refus);
  // shortcut: statut actuel seulement, refus après entretien non compté ; ajouter un historique des statuts si besoin
  const interviewRate = rate(byStatus.entretien + byStatus.offre);

  const followUps = db
    .prepare(
      `SELECT a.id, a.title, co.name AS company_name, a.status, a.next_action_on, a.applied_on,
         (SELECT MAX(happened_on) FROM interactions WHERE application_id = a.id) AS last_on
       FROM applications a JOIN companies co ON co.id = a.company_id
       WHERE a.status IN ('envoyee', 'relancee')`,
    )
    .all()
    .map((a) => {
      if (a.next_action_on) {
        return { ...a, due_on: a.next_action_on, reason: 'Action prévue' };
      }
      const ref = [a.last_on, a.applied_on].filter(Boolean).sort().at(-1);
      return { ...a, due_on: ref ? addDays(ref, 7) : null, reason: 'Sans nouvelle depuis 7 jours' };
    })
    .filter((a) => a.due_on && a.due_on <= today)
    .sort((a, b) => a.due_on.localeCompare(b.due_on));

  const upcomingInterviews = db
    .prepare(
      `SELECT i.id, i.happened_on, i.summary, i.application_id, a.title AS application_title,
         co.name AS company_name, c.name AS contact_name
       FROM interactions i
       LEFT JOIN applications a ON a.id = i.application_id
       LEFT JOIN companies co ON co.id = a.company_id
       LEFT JOIN contacts c ON c.id = i.contact_id
       WHERE i.kind = 'entretien' AND i.happened_on >= ?
       ORDER BY i.happened_on, i.id`,
    )
    .all(today);

  const thisWeek = mondayOf(today);
  const perWeek = Array.from({ length: 12 }, (_, i) => ({ week_start: addDays(thisWeek, (i - 11) * 7), count: 0 }));
  const rows = db
    .prepare('SELECT applied_on FROM applications WHERE applied_on >= ? AND applied_on < ?')
    .all(perWeek[0].week_start, addDays(thisWeek, 7));
  for (const { applied_on } of rows) {
    perWeek.find((w) => w.week_start === mondayOf(applied_on)).count += 1;
  }

  return { byStatus, sentCount, responseRate, interviewRate, followUps, upcomingInterviews, perWeek };
}
