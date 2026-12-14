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
}
