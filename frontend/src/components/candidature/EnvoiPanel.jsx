import { useCallback, useEffect, useRef, useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import Field from '../Field'
import EtatTache from '../EtatTache'
import Icon from '../Icon'
import { api, fichiers } from '../../services/api'
import { dateRelative } from '../../utils/format'
import { MODELE_SPONTANEE_CORPS, MODELE_SPONTANEE_OBJET, remplirOffre } from '../../utils/modeles'
import useTache from '../../utils/useTache'
import { problemesAffiches } from '../../utils/controle'
import ControlePanel, { bloquants, controleAJour, useControle } from './ControlePanel'
import Historique from './Historique'
import Reponses from './Reponses'
import '../../styles/EnvoiPanel.css'

const OBJET_MAX = 200
const CORPS_MAX = 5000
const DELAI_BROUILLON = 800
const RELANCES_PAR_DEFAUT = 2
const JOUR_MS = 86_400_000
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_DANS_TEXTE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/

const normaliser = (texte) =>
  (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function dateHeure(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const jour = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', '\u00a0h\u00a0')
  return `le ${jour} à ${heure}`
}

const MODELE_OBJET = 'Candidature – {Type} – {poste}'
const MODELE_CORPS = [
  'Bonjour,',
  'Dans le cadre de ma recherche {de_type}, je vous adresse ma candidature pour le poste « {poste} » au sein de {entreprise}.',
  'Vous trouverez ci-joint mon CV ainsi que ma lettre de motivation.',
  'Je reste à votre disposition pour échanger à ce sujet.',
  'Cordialement,\n{nom}',
].join('\n\n')
const MODELE_RELANCE = [
  'Bonjour,',
  'Je me permets de revenir vers vous au sujet de ma candidature pour le poste « {poste} » au sein de {entreprise}.',
  "Auriez-vous eu l'occasion de l'examiner ? Ma motivation reste entière et je serais ravi d'échanger avec vous.",
  'Cordialement,\n{nom}',
].join('\n\n')

const remplir = (modele, offre, profil) => remplirOffre(modele, offre, profil?.nom ?? '')

const modeleOu = (valeur, repli) => (typeof valeur === 'string' && valeur.trim() ? valeur : repli)

function heure(iso) {
  const date = iso ? new Date(iso) : new Date()
  return (Number.isNaN(date.getTime()) ? new Date() : date).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

function contactsClasses(contacts, entreprise) {
  const cible = normaliser(entreprise)
  const vus = new Set()
  const meme = []
  const autres = []
  for (const contact of contacts ?? []) {
    const email = contact.email?.trim()
    if (!email || vus.has(email.toLowerCase())) continue
    vus.add(email.toLowerCase())
    ;(cible && normaliser(contact.entreprise) === cible ? meme : autres).push({ ...contact, email })
  }
  return { meme, autres }
}

function Fichier({ nom, onOuvrir }) {
  return (
    <button type="button" className="envoi-panel__fichier" onClick={onOuvrir}>
      <span className="envoi-panel__fichier-icone">
        <Icon name="pdf" />
      </span>
      <span className="envoi-panel__fichier-texte">
        <span className="envoi-panel__fichier-nom">{nom}</span>
        <span className="envoi-panel__fichier-aide">PDF · cliquer pour l'aperçu</span>
      </span>
    </button>
  )
}

function Coche() {
  return (
    <svg className="envoi-panel__coche" viewBox="0 0 52 52" aria-hidden="true" focusable="false">
      <circle className="envoi-panel__coche-cercle" cx="26" cy="26" r="23" />
      <path className="envoi-panel__coche-trait" d="M15 27l8 8 14-16" />
    </svg>
  )
}

export default function EnvoiPanel({ offre, lettre, profil, contacts, onEnvoye }) {
  const [saisie, setSaisie] = useState({ offreId: offre.id })
  const [phase, setPhase] = useState('repos')
  const [apercu, setApercu] = useState(null)
  const [erreur, setErreur] = useState('')
  const [succes, setSucces] = useState(null)
  const [candidature, setCandidature] = useState(null)
  const [modeRelance, setModeRelance] = useState(false)
  const [brouillon, setBrouillon] = useState({ etat: 'repos' })
  const [vuesEnCours, setVuesEnCours] = useState(false)
  const [parametres, setParametres] = useState(null)
  const [mailRecu, setMailRecu] = useState(null)
  const [confirmerMail, setConfirmerMail] = useState(false)
  const [refus, setRefus] = useState(false)
  const [forcer, setForcer] = useState(false)
  const suiviControle = useControle(offre.id)
  const geste = useRef(0)
  const succesRef = useRef(null)
  const mailDemande = useRef(false)
  const mailBase = useRef(null)
  const attente = useRef(null)
  const [propositionMail, setPropositionMail] = useState(null)
  const timer = useRef(null)
  const enAttente = useRef(false)
  const courant = useRef(null)

  if (saisie.offreId !== offre.id) {
    setSaisie({ offreId: offre.id })
    setPhase('repos')
    setErreur('')
    setCandidature(null)
    setModeRelance(false)
    setBrouillon({ etat: 'repos' })
    setMailRecu(null)
    geste.current++
    mailDemande.current = false
    attente.current = null
    setPropositionMail(null)
    setRefus(false)
    setForcer(false)
  }

  const { meme, autres } = contactsClasses(contacts, offre.entreprise)
  const emailOffre = offre.email?.trim() || ''
  const emailDescription = (offre.description ?? '').match(EMAIL_DANS_TEXTE)?.[0] ?? ''
  const adresseOffre = EMAIL_VALIDE.test(emailOffre) ? emailOffre : emailDescription
  const adresseContact = meme.length === 1 ? meme[0].email : ''
  const aDefaut = adresseOffre || adresseContact
  const a = saisie.a ?? aDefaut
  const origineAdresse = a === aDefaut && aDefaut ? (adresseOffre ? "Adresse trouvée dans l'offre" : 'Adresse prise dans tes contacts') : undefined
  const adresseManquante = !aDefaut && !EMAIL_VALIDE.test(a.trim())
  const modeleObjet = offre.spontanee ? MODELE_SPONTANEE_OBJET : modeleOu(parametres?.mail_objet, MODELE_OBJET)
  const modeleCorps = offre.spontanee ? MODELE_SPONTANEE_CORPS : modeleOu(parametres?.mail_corps, MODELE_CORPS)
  const modeleRelance = modeleOu(parametres?.mail_relance, MODELE_RELANCE)
  const relancesMax = Number.isInteger(parametres?.relances_max) ? parametres.relances_max : RELANCES_PAR_DEFAUT
  const mailClaude = mailRecu ?? lettre?.mail
  const objet = saisie.objet ?? mailClaude?.objet?.slice(0, OBJET_MAX) ?? remplir(modeleObjet, offre, profil).slice(0, OBJET_MAX)
  const corps = saisie.corps ?? mailClaude?.corps ?? remplir(modeleCorps, offre, profil)

  const expediteur = profil?.expediteur
  const lettrePrete = lettre?.statut === 'prete' && Boolean(lettre.lettre?.trim())
  const cvAdapteDispo = Boolean(lettre?.cv?.trim())
  const cvOrigineDispo = Boolean(profil?.cv_pdf)
  const cvChoisi = saisie.cv && (saisie.cv === 'adapte' ? cvAdapteDispo : cvOrigineDispo) ? saisie.cv : null
  const cv = cvChoisi ?? (cvAdapteDispo ? 'adapte' : cvOrigineDispo ? 'origine' : null)

  const appliquerMail = (m) => {
    setPropositionMail(null)
    maj({ objet: m.objet.slice(0, OBJET_MAX), corps: m.corps })
  }

  const mail = useTache('mail', offre.id, async (fin) => {
    const voulu = mailDemande.current
    mailDemande.current = false
    if (fin.statut !== 'ok') return
    try {
      const l = await api.fetchLettre(offre.id)
      if (!l?.mail) return
      setMailRecu(l.mail)
      if (!voulu) return
      const base = mailBase.current
      if (base && courant.current.objet === base.objet && courant.current.corps === base.corps) appliquerMail(l.mail)
      else setPropositionMail(l.mail)
    } catch {
      setErreur('Le mail est prêt mais impossible de le charger : recharge la page.')
    }
  })

  const statutLettre = lettre?.statut
  const rechargerMail = mail.recharger
  useEffect(() => {
    if (statutLettre === 'prete') rechargerMail()
    else {
      setMailRecu(null)
      setPropositionMail(null)
    }
  }, [statutLettre, offre.id, rechargerMail])

  const version = lettre?.maj_le ? `?v=${encodeURIComponent(lettre.maj_le)}` : ''
  const urlLettre = `${fichiers.lettrePdf(offre.id)}${version}`
  const urlCv = cv === 'origine' ? fichiers.cvOrigine : `${fichiers.cvPdf(offre.id)}${version}`
  const nomLettre = `Lettre de motivation – ${offre.entreprise}.pdf`
  const nomCv = cv === 'origine' ? (profil?.cv_nom || 'CV.pdf') : `CV adapté – ${profil?.nom ?? 'candidat'}.pdf`

  const envois = candidature?.envois ?? []
  const reponses = candidature?.reponses ?? []
  const relancesFaites = envois.filter((e) => e.relance).length
  const relance = modeRelance && envois.length > 0
  const reponseHumaine = reponses.some((r) => !r.automatique)
  const joursSansReponse = envois.length ? Math.max(0, Math.floor((Date.now() - new Date(envois[envois.length - 1].le)) / JOUR_MS)) : 0
  const afficherRappel = Boolean(candidature?.a_relancer) && !reponseHumaine && relancesFaites < relancesMax && !relance

  useEffect(() => {
    courant.current = { offreId: offre.id, a, objet, corps, cv, lettreMajLe: lettre?.maj_le }
  })

  const sauver = useCallback(() => {
    clearTimeout(timer.current)
    if (!enAttente.current || !courant.current) return
    enAttente.current = false
    const { offreId, a: dest, objet: sujet, corps: texte, cv: choix } = courant.current
    setBrouillon({ etat: 'envoi' })
    api
      .saveBrouillon(offreId, { a: dest.trim(), objet: sujet, corps: texte, cv: choix })
      .then((c) => {
        if (courant.current?.offreId !== offreId) return
        setBrouillon({ etat: 'ok', heure: heure(c?.brouillon?.maj_le) })
      })
      .catch((e) => {
        if (courant.current?.offreId !== offreId) return
        setBrouillon({ etat: 'erreur', message: e.message || "Le brouillon n'a pas pu être enregistré." })
      })
  }, [])

  const maj = useCallback(
    (patch) => {
      setSaisie((s) => ({ ...s, ...patch }))
      enAttente.current = true
      clearTimeout(timer.current)
      timer.current = setTimeout(sauver, DELAI_BROUILLON)
    },
    [sauver],
  )
  const modifier = (champ) => (e) => maj({ [champ]: e.target.value })

  useEffect(() => {
    let annule = false
    api
      .fetchParametres()
      .then((p) => !annule && setParametres(p))
      .catch(() => {})
    return () => {
      annule = true
    }
  }, [])

  useEffect(() => {
    let annule = false
    api
      .fetchCandidature(offre.id)
      .then((c) => {
        if (annule) return
        setCandidature(c)
        const b = c?.brouillon
        if (b && !enAttente.current) {
          setSaisie({ offreId: offre.id, a: b.a, objet: b.objet, corps: b.corps, cv: b.cv })
          setModeRelance((c.envois ?? []).length > 0)
          setBrouillon({ etat: 'ok', heure: heure(b.maj_le) })
        }
      })
      .catch(() => {})
    const fermer = () => sauver()
    window.addEventListener('pagehide', fermer)
    return () => {
      annule = true
      window.removeEventListener('pagehide', fermer)
      sauver()
    }
  }, [offre.id, sauver])

  const manques = []
  if (!expediteur) manques.push('envoi non configuré')
  if (lettre?.statut === 'demandee' || lettre?.statut === 'en_cours') manques.push("la lettre est en cours d'écriture")
  else if (lettre?.statut === 'erreur') manques.push("la rédaction de la lettre a échoué")
  else if (!lettrePrete) manques.push('la lettre de motivation')
  if (!cv) manques.push('un CV')
  if (!EMAIL_VALIDE.test(a.trim())) manques.push('un e-mail de destinataire valide')
  if (!objet.trim()) manques.push("l'objet")
  if (!corps.trim()) manques.push('le message')

  const envoyee = lettre?.envoyee_le && !(succes && succes.offreId === offre.id)
  const dejaEnvoyee = Boolean(lettre?.envoyee_le) || succes?.offreId === offre.id || envois.length > 0
  const enCours = phase === 'envoi'
  const libelleBouton = relance ? 'Envoyer la relance' : dejaEnvoyee ? 'Renvoyer' : 'Envoyer'

  const preparerRelance = () => {
    const premier = envois[0]
    maj({
      a: premier.a,
      objet: `Re: ${premier.objet}`.slice(0, OBJET_MAX),
      corps: remplir(modeleRelance, offre, profil),
    })
    setModeRelance(true)
    setSucces(null)
  }

  const marquerVues = async () => {
    setVuesEnCours(true)
    try {
      setCandidature(await api.marquerReponsesVues(offre.id))
    } catch (e) {
      setErreur(e.message || 'Impossible de marquer les réponses comme lues.')
    } finally {
      setVuesEnCours(false)
    }
  }

  const demandeControle = { a: a.trim(), objet: objet.trim(), corps: corps.trim(), cv }
  const controle = suiviControle.controle
  const aJour = controleAJour(controle, demandeControle, lettre?.maj_le)
  const blocages = aJour ? bloquants(controle) : []
  const controleEchoue = aJour && controle.statut === 'erreur'
  const aControler = !relance && !(aJour && controle.statut === 'ok' && blocages.length === 0)
  const peutForcer = refus || (!relance && (blocages.length > 0 || controleEchoue || suiviControle.occupe))
  const libelleForcer = blocages.length > 0 || refus ? 'Envoyer quand même' : 'Envoyer sans contrôle'

  const demander = async (e) => {
    e.preventDefault()
    if (manques.length || suiviControle.occupe) return
    setErreur('')
    setRefus(false)
    setForcer(false)
    if (!aControler) {
      setPhase('confirmation')
      return
    }
    const clic = geste.current
    if (await suiviControle.controler(demandeControle)) attente.current = clic
  }

  const etatControle = controle?.statut
  const tacheControle = suiviControle.tache?.statut
  useEffect(() => {
    if (attente.current === null || suiviControle.occupe) return
    const termine = etatControle === 'ok' || etatControle === 'erreur' || tacheControle === 'erreur'
    if (!termine) return
    const ouvrir = attente.current === geste.current && etatControle === 'ok' && aJour && blocages.length === 0
    attente.current = null
    if (ouvrir) setPhase('confirmation')
  })

  const forcerEnvoi = () => {
    geste.current++
    setErreur('')
    setForcer(blocages.length > 0 || refus)
    setPhase('confirmation')
  }

  const demanderMail = async () => {
    setConfirmerMail(false)
    mailDemande.current = true
    mailBase.current = { objet, corps }
    setPropositionMail(null)
    if (!(await mail.lancer(() => api.demanderMail(offre.id)))) mailDemande.current = false
  }

  const envoyer = async () => {
    setPhase('envoi')
    setErreur('')
    setSucces(null)
    clearTimeout(timer.current)
    enAttente.current = false
    try {
      const resultat = await api.envoyerCandidature(offre.id, {
        a: a.trim(),
        objet: objet.trim(),
        corps: corps.trim(),
        cv,
        ...(relance && { relance: true }),
        ...(forcer && { forcer: true }),
      })
      setForcer(false)
      setSucces({ ...resultat, offreId: offre.id })
      setModeRelance(false)
      setBrouillon({ etat: 'repos' })
      api.fetchCandidature(offre.id).then(setCandidature).catch(() => {})
      setPhase('repos')
      onEnvoye?.(resultat)
    } catch (e) {
      if (e.status === 409 && e.message.startsWith('Contrôle')) setRefus(true)
      setForcer(false)
      setErreur(e.message || "L'envoi a échoué. Réessayez dans un instant.")
      setPhase('repos')
    }
  }

  const ouvrir = (titre, url) => setApercu({ titre, url })
  const succesVisible = succes?.offreId === offre.id ? succes : null
  const envoyeeLe = succesVisible?.envoyee_le

  useEffect(() => {
    const el = succesRef.current
    if (!envoyeeLe || !el) return
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduit ? 'auto' : 'smooth', block: 'center' })
    el.focus({ preventScroll: true })
  }, [envoyeeLe])

  const nbPoints = problemesAffiches(controle).length
  const ligneControle =
    relance
      ? null
      : !(aJour && controle?.statut === 'ok')
        ? 'Non contrôlée'
        : forcer && blocages.length > 0
          ? `${blocages.length} point${blocages.length > 1 ? 's bloquants ignorés' : ' bloquant ignoré'}`
          : nbPoints === 0
          ? 'Rien à signaler'
          : `${nbPoints} point${nbPoints > 1 ? 's' : ''} à vérifier`

  return (
    <Card sansMarge className="envoi-panel" aria-labelledby="envoi-panel-titre">
      <div className="envoi-panel__bandeau">
        <span className="envoi-panel__badge">
          <Icon name="envoyer" />
        </span>
        <div>
          <h2 id="envoi-panel-titre">Envoyer la candidature</h2>
          <p className="envoi-panel__sous-titre">
            {offre.titre} · {offre.entreprise}
          </p>
        </div>
      </div>

      <div className="envoi-panel__corps">
        {reponses.length > 0 && <Reponses reponses={reponses} occupe={vuesEnCours} onVues={marquerVues} />}

        {afficherRappel && (
          <p className="envoi-panel__rappel" role="status">
            <Icon name="envoyer" size="sm" />
            <span>
              Pas de réponse depuis {joursSansReponse} jour{joursSansReponse > 1 ? 's' : ''} : relance l'entreprise.
            </span>
          </p>
        )}

        {!expediteur && (
          <p className="envoi-panel__bandeau-info envoi-panel__bandeau-info--alerte">
            Envoi non configuré sur le serveur (variables SMTP_HOST, SMTP_USER, SMTP_PASSWORD dans le .env du serveur).
          </p>
        )}

        <div aria-live="polite" className="envoi-panel__live">
          {enCours && (
            <p className="envoi-panel__statut" role="status">
              <span className="envoi-panel__avion">
                <Icon name="envoyer" />
              </span>
              Envoi en cours…
            </p>
          )}
          {succesVisible && (
            <div className="envoi-panel__succes" role="status" tabIndex={-1} ref={succesRef}>
              <Coche />
              <div>
                <p className="envoi-panel__succes-titre">
                  Envoyée {dateHeure(succesVisible.envoyee_le)} à {succesVisible.envoyee_a}
                </p>
                {succesVisible.statut_offre === 'postulee' && (
                  <p className="envoi-panel__succes-suite">Offre passée en Postulée</p>
                )}
              </div>
            </div>
          )}
        </div>

        {envoyee && (
          <p className="envoi-panel__bandeau-info">
            <Icon name="coche" size="sm" />
            <span>
              Déjà envoyée {dateHeure(lettre.envoyee_le)}
              {lettre.envoyee_a ? ` à ${lettre.envoyee_a}` : ''}
              {dateRelative(lettre.envoyee_le) ? ` (${dateRelative(lettre.envoyee_le)})` : ''}.
            </span>
          </p>
        )}

        {envois.length > 0 && (
          <Historique
            envois={envois}
            peutRelancer={!relance && !reponseHumaine && relancesFaites < relancesMax}
            onRelance={preparerRelance}
          />
        )}

        <form className="envoi-panel__form" onSubmit={demander} noValidate>
          <fieldset className="envoi-panel__champs" disabled={enCours}>
            <legend className="visually-hidden">Message de candidature</legend>

            <div className="envoi-panel__de">
              <span className="envoi-panel__de-label">De</span>
              <span className="envoi-panel__de-valeur">
                <Icon name="mail" size="sm" />
                {expediteur ? `${profil.nom ? `${profil.nom} ` : ''}<${expediteur}>` : 'Non configuré'}
              </span>
            </div>

            <Field
              label="À"
              type="email"
              inputMode="email"
              autoComplete="off"
              required
              list="envoi-panel-contacts"
              placeholder="recrutement@entreprise.fr"
              hint={origineAdresse}
              value={a}
              onChange={modifier('a')}
            />
            {adresseManquante && (
              <div className="envoi-panel__sans-adresse" role="alert">
                <Icon name="croix" size="sm" />
                <div>
                  <p className="envoi-panel__sans-adresse-titre">Aucune adresse mail dans cette offre.</p>
                  <p>{offre.spontanee ? 'Saisis une adresse toi-même.' : "Postule depuis l'annonce ou saisis une adresse toi-même."}</p>
                  {offre.url && (
                    <a className="envoi-panel__sans-adresse-lien" href={offre.url} target="_blank" rel="noopener noreferrer">
                      {offre.spontanee ? "Voir l'entreprise" : "Voir l'annonce"}
                    </a>
                  )}
                </div>
              </div>
            )}
            <datalist id="envoi-panel-contacts">
              {[...meme, ...autres].map((c) => (
                <option key={c.email} value={c.email}>
                  {[c.nom, c.entreprise].filter(Boolean).join(' · ')}
                </option>
              ))}
            </datalist>

            <div className="envoi-panel__outils">
              {lettrePrete && !relance && (
                <Button
                  variant="tertiary"
                  small
                  icon="etincelle"
                  disabled={mail.active}
                  onClick={() => (saisie.objet !== undefined || saisie.corps !== undefined ? setConfirmerMail(true) : demanderMail())}
                >
                  Réécrire avec Claude
                </Button>
              )}
              {propositionMail && (
                <Button variant="tertiary" small onClick={() => appliquerMail(propositionMail)}>
                  Utiliser le mail de Claude
                </Button>
              )}
              <a className="envoi-panel__modeles" href="#/parametres">
                Modifier les modèles
              </a>
            </div>
            <EtatTache
              tache={mail.tache}
              erreur={mail.erreur}
              libelle="Claude écrit le mail…"
              onAnnuler={mail.annuler}
              onReessayer={demanderMail}
            />
            <Field label="Objet" required maxLength={OBJET_MAX} value={objet} onChange={modifier('objet')} />
            <Field
              label="Message"
              as="textarea"
              required
              rows={11}
              maxLength={CORPS_MAX}
              value={corps}
              onChange={modifier('corps')}
            />

            <div className="envoi-panel__pj">
              <p className="envoi-panel__pj-titre">Pièces jointes</p>
              {lettrePrete ? (
                <Fichier nom={nomLettre} onOuvrir={() => ouvrir(nomLettre, urlLettre)} />
              ) : (
                <p className="envoi-panel__vide">La lettre apparaîtra ici quand elle sera prête.</p>
              )}
              {cvAdapteDispo && cvOrigineDispo && (
                <div className="envoi-panel__choix" role="radiogroup" aria-label="Version du CV">
                  {[
                    ['adapte', 'CV adapté'],
                    ['origine', "CV d'origine"],
                  ].map(([valeur, libelle]) => (
                    <label key={valeur} className="envoi-panel__choix-option">
                      <input
                        type="radio"
                        name="envoi-panel-cv"
                        className="visually-hidden"
                        checked={cv === valeur}
                        onChange={() => maj({ cv: valeur })}
                      />
                      <span>{libelle}</span>
                    </label>
                  ))}
                </div>
              )}
              {cv ? (
                <Fichier nom={nomCv} onOuvrir={() => ouvrir(nomCv, urlCv)} />
              ) : (
                <p className="envoi-panel__vide">Aucun CV disponible.</p>
              )}
            </div>
          </fieldset>

          {manques.length > 0 && !enCours && (
            <p className="envoi-panel__manque">Il manque : {manques.join(', ')}.</p>
          )}
          {erreur && (
            <p className="envoi-panel__erreur" role="alert">
              <Icon name="croix" size="sm" />
              <span>{erreur}</span>
            </p>
          )}

          {!relance && !(succesVisible && aJour) && (
            <ControlePanel
              controle={controle}
              aJour={aJour}
              occupe={suiviControle.occupe}
              erreur={suiviControle.erreur}
              desactive={manques.length > 0}
              tache={suiviControle.tache}
              onAnnuler={suiviControle.annuler}
              onControler={() => suiviControle.controler(demandeControle)}
            />
          )}

          <p className="envoi-panel__brouillon" aria-live="polite">
            {brouillon.etat === 'envoi' && 'Enregistrement…'}
            {brouillon.etat === 'ok' && `Brouillon enregistré à ${brouillon.heure}`}
            {brouillon.etat === 'erreur' && brouillon.message}
          </p>

          <Button
            type="submit"
            icon="envoyer"
            className={`envoi-panel__envoyer${enCours ? ' envoi-panel__envoyer--envoi' : ''}`}
            disabled={manques.length > 0 || enCours || suiviControle.occupe}
          >
            {enCours ? 'Envoi…' : aControler ? 'Contrôler et envoyer' : libelleBouton}
          </Button>
          {peutForcer && (
            <Button variant="secondary" className="envoi-panel__envoyer" disabled={manques.length > 0 || enCours} onClick={forcerEnvoi}>
              {libelleForcer}
            </Button>
          )}
        </form>
      </div>

      {confirmerMail && (
        <ConfirmDialog
          title="Réécrire le mail ?"
          text="Ton objet et ton message seront remplacés par le texte de Claude."
          confirmLabel="Réécrire"
          danger={false}
          onCancel={() => setConfirmerMail(false)}
          onConfirm={demanderMail}
        />
      )}

      {phase === 'confirmation' && (
        <ConfirmDialog
          title={relance ? 'Envoyer la relance ?' : dejaEnvoyee ? 'Renvoyer la candidature ?' : 'Envoyer la candidature ?'}
          confirmLabel={libelleBouton}
          danger={false}
          onCancel={() => setPhase('repos')}
          onConfirm={envoyer}
          text={
            <>
              <span className="envoi-panel__recap">
                <strong>À</strong> {a.trim()}
              </span>
              <span className="envoi-panel__recap">
                <strong>Objet</strong> {objet.trim()}
              </span>
              <span className="envoi-panel__recap">
                <strong>Pièces jointes</strong> {nomLettre} ; {nomCv}
              </span>
              {ligneControle && (
                <span className="envoi-panel__recap">
                  <strong>Contrôle</strong> {ligneControle}
                </span>
              )}
              {dejaEnvoyee && (
                <span className="envoi-panel__recap">Cette candidature a déjà été envoyée.</span>
              )}
            </>
          }
        />
      )}

      {apercu && (
        <Dialog
          large
          title={apercu.titre}
          onClose={() => setApercu(null)}
          footer={
            <Button variant="secondary" icon="externe" href={apercu.url} externe>
              Ouvrir dans un onglet
            </Button>
          }
        >
          <iframe className="envoi-panel__apercu" src={`${apercu.url}#navpanes=0&view=FitH`} title={`Aperçu : ${apercu.titre}`} />
        </Dialog>
      )}
    </Card>
  )
}
