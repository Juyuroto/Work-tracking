const API_BASE_URL = '/api'

async function request(path, errorMessage, options) {
  const response = await fetch(`${API_BASE_URL}${path}`, options)
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = typeof body?.detail === 'string' ? body.detail : errorMessage
    throw Object.assign(new Error(detail), { status: response.status })
  }
  if (response.status === 204) return null
  return response.json()
}

const withBody = (method, data) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
})

export const api = {
  fetchOffres: (signal) => request('/offres', 'Erreur lors du chargement des offres.', { signal }),

  createOffre: (data) => request('/offres', "Erreur lors de l'ajout de l'offre.", withBody('POST', data)),

  updateOffre: (id, data) =>
    request(`/offres/${id}`, "Erreur lors de la mise à jour de l'offre.", withBody('PATCH', data)),

  deleteOffre: (id) =>
    request(`/offres/${id}`, "Erreur lors de la suppression de l'offre.", { method: 'DELETE' }),

  fetchContacts: (signal) =>
    request('/contacts', 'Erreur lors du chargement des contacts.', { signal }),

  createContact: (data) =>
    request('/contacts', "Erreur lors de l'ajout du contact.", withBody('POST', data)),

  updateContact: (id, data) =>
    request(`/contacts/${id}`, 'Erreur lors de la mise à jour du contact.', withBody('PUT', data)),

  deleteContact: (id) =>
    request(`/contacts/${id}`, 'Erreur lors de la suppression du contact.', { method: 'DELETE' }),

  fetchRecherche: (signal) =>
    request('/recherche', 'Erreur lors du chargement de la recherche.', { signal }),

  saveRecherche: (data) =>
    request('/recherche', 'Erreur lors de la sauvegarde de la recherche.', withBody('PUT', data)),

  lancerRecherche: () =>
    request('/recherche/lancer', 'Erreur lors du lancement de la recherche.', { method: 'POST' }),

  annulerRecherche: () =>
    request('/recherche/annuler', "Erreur lors de l'annulation de la recherche.", { method: 'POST' }),

  fetchActivite: (signal) => request('/activite', "Erreur lors du chargement de l'activité.", { signal }),

  fetchProfil: (signal) => request('/profil', 'Erreur lors du chargement du profil.', { signal }),

  saveProfil: (data) =>
    request('/profil', 'Erreur lors de la sauvegarde du profil.', withBody('PUT', data)),

  uploadCv: (file) =>
    request(`/profil/cv?nom=${encodeURIComponent(file.name)}`, "Erreur lors de l'envoi du CV.", {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: file,
    }),

  uploadLettre: (file) =>
    request(`/profil/lettre?nom=${encodeURIComponent(file.name)}`, "Erreur lors de l'envoi de la lettre.", {
      method: 'PUT',
      headers: { 'Content-Type': 'application/pdf' },
      body: file,
    }),

  fetchLettre: (offreId, signal) =>
    request(`/offres/${offreId}/lettre`, 'Erreur lors du chargement de la lettre.', { signal }),

  demanderLettre: (offreId) =>
    request(`/offres/${offreId}/lettre`, 'Erreur lors de la demande de la lettre.', { method: 'POST' }),

  annulerLettre: (offreId) =>
    request(`/offres/${offreId}/lettre/annuler`, "Erreur lors de l'annulation de la lettre.", { method: 'POST' }),

  saveLettre: (offreId, data) =>
    request(`/offres/${offreId}/lettre`, 'Erreur lors de la sauvegarde de la lettre.', withBody('PUT', data)),

  envoyerCandidature: (offreId, data) =>
    request(`/offres/${offreId}/envoyer`, "Erreur lors de l'envoi de la candidature.", withBody('POST', data)),

  fetchCandidatures: (signal) =>
    request('/candidatures', 'Erreur lors du chargement des candidatures.', { signal }),

  fetchCandidature: (offreId, signal) =>
    request(`/offres/${offreId}/candidature`, 'Erreur lors du chargement de la candidature.', { signal }),

  saveBrouillon: (offreId, data) =>
    request(`/offres/${offreId}/candidature/brouillon`, 'Erreur lors de la sauvegarde du brouillon.', withBody('PUT', data)),

  fetchParametres: (signal) =>
    request('/parametres', 'Erreur lors du chargement des paramètres.', { signal }),

  importerProjetsGithub: (github) =>
    request('/parametres/github/projets', "Erreur lors de l'import depuis GitHub.", withBody('POST', { github })),

  saveParametres: (partiel) =>
    request('/parametres', "Erreur lors de l'enregistrement des paramètres.", withBody('PUT', partiel)),

  fetchFormulaire: (id, signal) =>
    request(`/offres/${id}/formulaire`, 'Erreur lors du chargement du formulaire.', { signal }),

  preparerFormulaire: (id) =>
    request(`/offres/${id}/formulaire/preparer`, 'Erreur lors de la préparation du formulaire.', { method: 'POST' }),

  saveChampsFormulaire: (id, { valeurs, fichiers }) =>
    request(
      `/offres/${id}/formulaire/champs`,
      'Erreur lors de la sauvegarde des champs du formulaire.',
      withBody('PUT', { valeurs, fichiers }),
    ),

  validerFormulaire: (id, majLe) =>
    request(`/offres/${id}/formulaire/valider`, 'Erreur lors de la validation du formulaire.', withBody('POST', { maj_le: majLe })),

  annulerFormulaire: (id) =>
    request(`/offres/${id}/formulaire/annuler`, "Erreur lors de l'annulation du formulaire.", { method: 'POST' }),

  fetchComptesSites: (signal) =>
    request('/sites-carrieres/comptes', 'Erreur lors du chargement des comptes.', { signal }),

  saveCompteSite: (compte) =>
    request('/sites-carrieres/comptes', "Erreur lors de l'enregistrement des identifiants.", withBody('PUT', compte)),

  deleteCompteSite: (domaine) =>
    request(`/sites-carrieres/comptes?domaine=${encodeURIComponent(domaine)}`, "Erreur lors de l'effacement des identifiants.", {
      method: 'DELETE',
    }),

  reinitialiser: () =>
    request('/reinitialiser', 'Erreur lors de la remise à zéro.', { method: 'POST' }),

  marquerReponsesVues: (offreId) =>
    request(`/offres/${offreId}/candidature/reponses/vues`, 'Erreur lors du marquage des réponses.', { method: 'POST' }),
}

export const urlCaptureFormulaire = (id, type) =>
  `${API_BASE_URL}/offres/${id}/formulaire/capture.png?type=${encodeURIComponent(type)}&t=${Date.now()}`

export const fichiers = {
  cvOrigine: `${API_BASE_URL}/profil/cv`,
  lettreOrigine: `${API_BASE_URL}/profil/lettre`,
  lettrePdf: (id) => `${API_BASE_URL}/offres/${id}/lettre.pdf`,
  cvPdf: (id) => `${API_BASE_URL}/offres/${id}/cv.pdf`,
}
