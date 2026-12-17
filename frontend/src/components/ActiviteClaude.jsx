import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { api } from '../services/api'
import BoutonAnnuler from './BoutonAnnuler'
import Icon from './Icon'
import '../styles/ActiviteClaude.css'

const INTERVALLE_MS = 3000
const LETTRES_HORS_LIGNE_MS = 30_000
const VEILLE_HORS_LIGNE_MS = 5 * 60_000
const PREFIXE_TITRE = '✦ '

const LIBELLES_TACHES = {
  note: 'Note les offres',
  verification: 'Vérifie les offres',
  annonce: 'Lit une annonce',
  controle: 'Contrôle une candidature',
  mail: 'Écrit un mail',
  entretien: 'Prépare un entretien',
  message: 'Écrit un message',
  entreprises: 'Cherche les adresses d’entreprises',
  evenements: 'Cherche des forums',
}

const LIENS_TACHES = {
  note: '#/offres',
  verification: '#/offres',
  annonce: '#/offres',
  entreprises: '#/entreprises',
  evenements: '#/entreprises',
  message: '#/contacts',
  entretien: '#/candidature',
}

const lienTache = (t) => (t.type === 'controle' || t.type === 'mail' ? `#/candidature/${t.cible}` : (LIENS_TACHES[t.type] ?? '#/offres'))

function duree(ms) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s} s`
  const min = Math.floor(s / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `${h} h` : `${Math.floor(h / 24)} j`
}

const ecoule = (iso, now) => {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? null : now - t
}

const depuis = (iso, now) => {
  const ms = ecoule(iso, now)
  return ms === null ? '' : `depuis ${duree(ms)}`
}

function libelleStatut(t) {
  if (t.statut !== 'en_cours') return 'En attente'
  if (!t.lettre) return 'En cours'
  return t.texteRecu ? 'Claude écrit' : 'Claude réfléchit…'
}

function analyser(activite, now) {
  const recherche = activite?.recherche ?? { etat: 'repos' }
  const lettres = activite?.lettres ?? []
  const taches = []
  if (recherche.etat !== 'repos') {
    taches.push({
      cle: 'recherche',
      href: '#/offres',
      titre: 'Recherche d’offres',
      statut: recherche.etat,
      depuis: recherche.depuis,
    })
  }
  for (const l of lettres) {
    taches.push({
      cle: `lettre-${l.offre_id}`,
      href: `#/candidature/${l.offre_id}`,
      titre: `Lettre · ${l.entreprise || l.titre}`,
      statut: l.statut,
      depuis: l.depuis,
      entreprise: l.entreprise || l.titre,
      lettre: true,
      texteRecu: Boolean(l.texte_recu),
      offreId: l.offre_id,
    })
  }
  const formulaire = activite?.formulaire
  if (formulaire) {
    taches.push({
      cle: `formulaire-${formulaire.offre_id}`,
      href: `#/candidature/${formulaire.offre_id}`,
      titre: `Formulaire · ${formulaire.entreprise}`,
      statut: 'en_cours',
      depuis: formulaire.depuis,
      entreprise: formulaire.entreprise,
      formulaire: formulaire.mode === 'envoyer' ? 'envoie' : 'prépare',
      offreId: formulaire.offre_id,
    })
  }
  for (const t of activite?.taches ?? []) {
    taches.push({
      cle: `tache-${t.id}`,
      href: lienTache(t),
      titre: LIBELLES_TACHES[t.type] ?? 'Tâche de Claude',
      statut: t.statut,
      depuis: t.depuis,
      tacheId: t.id,
    })
  }
  const enCours = taches.filter((t) => t.statut === 'en_cours')
  const enAttente = taches.filter((t) => t.statut === 'demandee')
  const agents = activite?.agents ?? {}
  const vuLettre = agents.lettre ? ecoule(agents.lettre, now) : null
  const vuVeille = agents.veille ? ecoule(agents.veille, now) : null
  const vuTaches = agents.taches ? ecoule(agents.taches, now) : null
  const tachesHorsLigne = vuTaches === null || vuTaches > LETTRES_HORS_LIGNE_MS
  const lettresHorsLigne = vuLettre === null || vuLettre > LETTRES_HORS_LIGNE_MS
  const veilleHorsLigne =
    recherche.etat !== 'en_cours' && (vuVeille === null || vuVeille > VEILLE_HORS_LIGNE_MS)

  let etat = 'repos'
  let texte = 'Claude'
  let detail = 'au repos'
  if (enCours.length) {
    etat = 'travail'
    detail = depuis(enCours.map((t) => t.depuis).sort()[0], now)
    if (enCours.length > 1) texte = `Claude travaille · ${enCours.length} tâches`
    else if (enCours[0].formulaire) texte = `Claude ${enCours[0].formulaire} le formulaire · ${enCours[0].entreprise}`
    else if (enCours[0].lettre) {
      texte = `${enCours[0].texteRecu ? 'Claude écrit ta lettre' : 'Claude réfléchit'} · ${enCours[0].entreprise}`
    }
    else if (enCours[0].tacheId) texte = `Claude : ${enCours[0].titre.charAt(0).toLowerCase() + enCours[0].titre.slice(1)}`
    else texte = 'Claude cherche des offres…'
  } else if (enAttente.length) {
    etat = 'attente'
    texte = 'En attente de Claude…'
    detail = depuis(enAttente.map((t) => t.depuis).sort()[0], now)
  }

  return { etat, texte, detail, taches, vuLettre, vuVeille, vuTaches, tachesHorsLigne, lettresHorsLigne, veilleHorsLigne }
}

export default function ActiviteClaude() {
  const [activite, setActivite] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [ouvert, setOuvert] = useState(false)
  const [erreurs, setErreurs] = useState({})
  const rafraichir = useRef(null)
  const decalage = useRef(0)
  const racine = useRef(null)
  const bouton = useRef(null)
  const panneau = useRef(null)
  const panneauId = useId()

  useEffect(() => {
    let controleur = null
    let minuteur = null
    let arrete = false

    const charger = async () => {
      controleur?.abort()
      controleur = new AbortController()
      try {
        const data = await api.fetchActivite(controleur.signal)
        if (!arrete) {
          setActivite(data)
          const serveur = Date.parse(data?.maintenant)
          decalage.current = Number.isNaN(serveur) ? 0 : serveur - Date.now()
          setNow(Date.now() + decalage.current)
        }
      } catch {
        if (!arrete) setNow(Date.now() + decalage.current)
      }
    }
    rafraichir.current = charger
    const boucle = async () => {
      await charger()
      if (!arrete && !document.hidden) minuteur = setTimeout(boucle, INTERVALLE_MS)
    }
    const visibilite = () => {
      clearTimeout(minuteur)
      if (!document.hidden) boucle()
    }

    boucle()
    document.addEventListener('visibilitychange', visibilite)
    return () => {
      arrete = true
      clearTimeout(minuteur)
      controleur?.abort()
      document.removeEventListener('visibilitychange', visibilite)
    }
  }, [])

  const a = analyser(activite, now)
  const horsLigne = activite !== null && (a.lettresHorsLigne || a.veilleHorsLigne || a.tachesHorsLigne)
  const travaille = a.etat === 'travail'

  useEffect(() => {
    if (!travaille) return undefined
    const titre = document.querySelector('title')
    if (!titre) return undefined
    const poser = () => {
      if (!document.title.startsWith(PREFIXE_TITRE)) document.title = PREFIXE_TITRE + document.title
    }
    poser()
    const observeur = new MutationObserver(poser)
    observeur.observe(titre, { childList: true, characterData: true, subtree: true })
    return () => {
      observeur.disconnect()
      if (document.title.startsWith(PREFIXE_TITRE)) document.title = document.title.slice(PREFIXE_TITRE.length)
    }
  }, [travaille])

  const fermer = useCallback((rendreFocus) => {
    setOuvert(false)
    if (rendreFocus) bouton.current?.focus()
  }, [])

  useEffect(() => {
    if (!ouvert) return undefined
    panneau.current?.focus()
    const clavier = (e) => {
      if (e.key === 'Escape') fermer(true)
    }
    const dehors = (e) => {
      if (!racine.current?.contains(e.target)) fermer(false)
    }
    const focusSorti = (e) => {
      if (e.relatedTarget && !racine.current?.contains(e.relatedTarget)) fermer(false)
    }
    const el = racine.current
    document.addEventListener('keydown', clavier)
    document.addEventListener('pointerdown', dehors)
    el?.addEventListener('focusout', focusSorti)
    return () => {
      document.removeEventListener('keydown', clavier)
      document.removeEventListener('pointerdown', dehors)
      el?.removeEventListener('focusout', focusSorti)
    }
  }, [ouvert, fermer])

  const statutLettres = a.lettresHorsLigne
    ? a.vuLettre === null && !activite?.agents?.lettre
      ? 'hors ligne, jamais vu depuis le démarrage'
      : `hors ligne depuis ${duree(a.vuLettre)}`
    : 'en ligne'
  const statutTaches = a.tachesHorsLigne
    ? a.vuTaches === null && !activite?.agents?.taches
      ? 'hors ligne, jamais vu depuis le démarrage'
      : `hors ligne depuis ${duree(a.vuTaches)}`
    : 'en ligne'
  const statutVeille = activite?.agents?.veille
    ? `vue il y a ${duree(a.vuVeille ?? 0)}${a.veilleHorsLigne ? ' : hors ligne' : ''}`
    : 'jamais vue depuis le démarrage'

  const boite = activite?.services?.boite ?? activite?.boite ?? null
  let statutBoite = 'inactive'
  if (boite?.erreur) statutBoite = `erreur : ${boite.erreur}`
  else if (boite?.active) {
    statutBoite = boite.derniere_verif ? `vérifiée il y a ${duree(ecoule(boite.derniere_verif, now) ?? 0)}` : 'pas encore vérifiée'
  }

  const annonce = `${a.texte}${horsLigne ? ', service hors ligne' : ''}`

  return (
    <div className="activite" ref={racine}>
      <button
        ref={bouton}
        type="button"
        className={`activite__pastille activite__pastille--${a.etat}`}
        aria-label={`${a.texte}${a.detail ? `, ${a.detail}` : ''}${horsLigne ? ', service hors ligne' : ''}`}
        aria-expanded={ouvert}
        aria-controls={panneauId}
        onClick={() => setOuvert((o) => !o)}
      >
        <span className="activite__icone-wrap">
          <Icon name="etincelle" className="activite__icone" />
          <span
            className={`activite__point${horsLigne ? ' activite__point--hors' : ''}${a.etat === 'repos' && !horsLigne ? ' activite__point--ok' : ''}`}
            aria-hidden="true"
          />
        </span>
        <span className="activite__texte">
          <span className="activite__titre">{a.texte}</span>
          {a.detail && <span className="activite__detail">{a.detail}</span>}
        </span>
      </button>
      <span className="activite__sr" aria-live="polite">
        {activite ? annonce : ''}
      </span>
      <div
        id={panneauId}
        ref={panneau}
        className="activite__panneau"
        role="region"
        aria-label="Activité de Claude"
        tabIndex={-1}
        hidden={!ouvert}
      >
        <h2 className="activite__panneau-titre">Tâches en cours</h2>
        {a.taches.length ? (
          <ul className="activite__liste">
            {a.taches.map((t) => (
              <li key={t.cle} className="activite__ligne">
                <a className="activite__tache" href={t.href} onClick={() => fermer(false)}>
                  <span className="activite__tache-titre">{t.titre}</span>
                  <span className="activite__tache-meta">
                    {libelleStatut(t)} · {depuis(t.depuis, now)}
                  </span>
                </a>
                {t.formulaire !== 'envoie' && (
                  <BoutonAnnuler
                  label={
                    t.tacheId
                      ? `Annuler : ${t.titre}`
                      : t.formulaire
                      ? `Annuler le formulaire pour ${t.entreprise}`
                      : t.lettre
                        ? `Annuler la lettre pour ${t.entreprise}`
                        : 'Annuler la recherche d’offres'
                  }
                  action={async () => {
                    await (t.tacheId ? api.annulerTache(t.tacheId) : t.formulaire ? api.annulerFormulaire(t.offreId) : t.lettre ? api.annulerLettre(t.offreId) : api.annulerRecherche())
                    await rafraichir.current?.()
                  }}
                  onErreur={(message) => setErreurs((e) => ({ ...e, [t.cle]: message }))}
                />
                )}
                {erreurs[t.cle] && (
                  <p className="activite__erreur" role="alert">
                    {erreurs[t.cle]}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="activite__vide">Aucune tâche. Claude est au repos.</p>
        )}
        <h2 className="activite__panneau-titre">Services</h2>
        <ul className="activite__liste">
          <li className={`activite__service${a.veilleHorsLigne ? ' activite__service--hors' : ''}`}>
            Veille : {statutVeille}
          </li>
          <li className={`activite__service${a.lettresHorsLigne ? ' activite__service--hors' : ''}`}>
            Lettres : {statutLettres}
            {a.lettresHorsLigne && (
              <>
                {' '}
                — vérifier <code>systemctl status stage-hunt-lettre</code> sur le serveur
              </>
            )}
          </li>
          <li className={`activite__service${a.tachesHorsLigne ? ' activite__service--hors' : ''}`}>
            Tâches : {statutTaches}
            {a.tachesHorsLigne && (
              <>
                {' '}
                — vérifier <code>systemctl status stage-hunt-taches</code> sur le serveur
              </>
            )}
          </li>
          {boite && (
            <li className={`activite__service${boite.erreur ? ' activite__service--hors' : ''}`}>
              Boîte mail : {statutBoite}
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}
