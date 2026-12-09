import { getDb } from './db.js';

// node:sqlite renvoie des objets sans prototype, refusés comme props par les composants client : on les copie.
const all = (sql, ...params) => getDb().prepare(sql).all(...params).map((r) => ({ ...r }));
const one = (sql, ...params) => {
  const r = getDb().prepare(sql).get(...params);
  return r ? { ...r } : null;
};

const LAST_INTERACTION = `(SELECT MAX(happened_on) FROM interactions WHERE contact_id = c.id)`;
const APPLICATION_COLUMNS = `a.id, a.title, a.kind, a.status, a.applied_on, a.next_action,
  a.next_action_on, co.name AS company_name`;
const CONTACT_SELECT = `SELECT c.id, c.name, c.role, c.email, c.phone, c.linkedin, c.source, c.notes,
  c.company_id, co.name AS company_name, ${LAST_INTERACTION} AS last_interaction_on
  FROM contacts c LEFT JOIN companies co ON co.id = c.company_id`;

export const listCompanyNames = () => all('SELECT id, name FROM companies ORDER BY name COLLATE NOCASE');
export const listContactNames = () => all('SELECT id, name FROM contacts ORDER BY name COLLATE NOCASE');

export function listCompanies() {
  return all(`
    SELECT co.id, co.name, co.sector, co.city,
      (SELECT COUNT(*) FROM applications WHERE company_id = co.id) AS applications_count,
      (SELECT COUNT(*) FROM contacts WHERE company_id = co.id) AS contacts_count
    FROM companies co ORDER BY co.name COLLATE NOCASE`);
}

export function getCompany(id) {
  const company = one('SELECT * FROM companies WHERE id = ?', id);
  if (!company) return null;
  company.contacts = all(
    `${CONTACT_SELECT} WHERE c.company_id = ? ORDER BY c.name COLLATE NOCASE`,
    id,
  );
  company.applications = listApplications({ companyId: id });
  return company;
}

export function listContacts() {
  return all(`${CONTACT_SELECT} ORDER BY c.name COLLATE NOCASE`);
}

export function getContact(id) {
  const contact = one(`${CONTACT_SELECT} WHERE c.id = ?`, id);
  if (!contact) return null;
  contact.interactions = listInteractions({ contactId: id });
  return contact;
}

export function listApplications({ status, companyId } = {}) {
  const where = [];
  const params = [];
  if (status) {
    where.push('a.status = ?');
    params.push(status);
  }
  if (companyId != null) {
    where.push('a.company_id = ?');
    params.push(companyId);
  }
  return all(
    `SELECT ${APPLICATION_COLUMNS} FROM applications a JOIN companies co ON co.id = a.company_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY a.updated_at DESC, a.id DESC`,
    ...params,
  );
}

export function getApplication(id) {
  const application = one(
    `SELECT a.*, co.name AS company_name FROM applications a JOIN companies co ON co.id = a.company_id
     WHERE a.id = ?`,
    id,
  );
  if (!application) return null;
  application.interactions = listInteractions({ applicationId: id });
  return application;
}

// Forme : { id, happened_on, kind, summary, application_id, application_title, contact_id, contact_name }
export function listInteractions({ applicationId, contactId } = {}) {
  const where = [];
  const params = [];
  if (applicationId != null) {
    where.push('i.application_id = ?');
    params.push(applicationId);
  }
  if (contactId != null) {
    where.push('i.contact_id = ?');
    params.push(contactId);
  }
  return all(
    `SELECT i.id, i.happened_on, i.kind, i.summary, i.application_id, a.title AS application_title,
       i.contact_id, c.name AS contact_name
     FROM interactions i
     LEFT JOIN applications a ON a.id = i.application_id
     LEFT JOIN contacts c ON c.id = i.contact_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY i.happened_on DESC, i.id DESC`,
    ...params,
  );
}
