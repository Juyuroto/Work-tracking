import { useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import Field from '../Field'
import Icon from '../Icon'
import { api, fichiers } from '../../services/api'
import { dateRelative } from '../../utils/format'
import '../../styles/EnvoiPanel.css'

const OBJET_MAX = 200
const CORPS_MAX = 5000
const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const EMAIL_DANS_TEXTE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/

const normaliser = (texte) =>
  (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

function dateHeure(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const jour = date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
  const heure = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')
  return `le ${jour} à ${heure}`
}

function objetParDefaut(offre) {
  const type = offre.type === 'alternance' ? 'Alternance' : 'Stage'
  return `Candidature – ${type} – ${offre.titre}`.slice(0, OBJET_MAX)
}

function corpsParDefaut(offre, profil) {
  const cadre = offre.type === 'alternance' ? "d'alternance" : 'de stage'
  return [
    'Bonjour,',
    `Dans le cadre de ma recherche ${cadre}, je vous adresse ma candidature pour le poste « ${offre.titre} » au sein de ${offre.entreprise}.`,
    'Vous trouverez ci-joint mon CV ainsi que ma lettre de motivation.',
    'Je reste à votre disposition pour échanger à ce sujet.',
    `Cordialement,\n${profil?.nom ?? ''}`.trim(),
  ].join('\n\n')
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

  if (saisie.offreId !== offre.id) {
    setSaisie({ offreId: offre.id })
    setPhase('repos')
    setErreur('')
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
  const objet = saisie.objet ?? objetParDefaut(offre)
  const corps = saisie.corps ?? corpsParDefaut(offre, profil)
  const modifier = (champ) => (e) => setSaisie((s) => ({ ...s, [champ]: e.target.value }))

  const expediteur = profil?.expediteur
  const lettrePrete = lettre?.statut === 'prete' && Boolean(lettre.lettre?.trim())
  const cvAdapteDispo = Boolean(lettre?.cv?.trim())
  const cvOrigineDispo = Boolean(profil?.cv_pdf)
  const cvChoisi = saisie.cv && (saisie.cv === 'adapte' ? cvAdapteDispo : cvOrigineDispo) ? saisie.cv : null
  const cv = cvChoisi ?? (cvAdapteDispo ? 'adapte' : cvOrigineDispo ? 'origine' : null)

  const version = lettre?.maj_le ? `?v=${encodeURIComponent(lettre.maj_le)}` : ''
  const urlLettre = `${fichiers.lettrePdf(offre.id)}${version}`
  const urlCv = cv === 'origine' ? fichiers.cvOrigine : `${fichiers.cvPdf(offre.id)}${version}`
  const nomLettre = `Lettre de motivation – ${offre.entreprise}.pdf`
  const nomCv = cv === 'origine' ? (profil?.cv_nom || 'CV.pdf') : `CV adapté – ${profil?.nom ?? 'candidat'}.pdf`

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
  const dejaEnvoyee = Boolean(lettre?.envoyee_le) || succes?.offreId === offre.id
  const enCours = phase === 'envoi'
  const libelleBouton = dejaEnvoyee ? 'Renvoyer' : 'Envoyer'

  const demander = (e) => {
    e.preventDefault()
    if (!manques.length) setPhase('confirmation')
  }

  const envoyer = async () => {
    setPhase('envoi')
    setErreur('')
    setSucces(null)
    try {
      const resultat = await api.envoyerCandidature(offre.id, { a: a.trim(), objet: objet.trim(), corps, cv })
      setSucces({ ...resultat, offreId: offre.id })
      setPhase('repos')
      onEnvoye?.(resultat)
    } catch (e) {
      setErreur(e.message || "L'envoi a échoué. Réessayez dans un instant.")
      setPhase('repos')
    }
  }

  const ouvrir = (titre, url) => setApercu({ titre, url })
  const succesVisible = succes?.offreId === offre.id ? succes : null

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
            <div className="envoi-panel__succes" role="status">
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
                  <p>Postule depuis l'annonce ou saisis une adresse toi-même.</p>
                  {offre.url && (
                    <a className="envoi-panel__sans-adresse-lien" href={offre.url} target="_blank" rel="noopener noreferrer">
                      Voir l'annonce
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
                        onChange={() => setSaisie((s) => ({ ...s, cv: valeur }))}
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

          <Button
            type="submit"
            icon="envoyer"
            className={`envoi-panel__envoyer${enCours ? ' envoi-panel__envoyer--envoi' : ''}`}
            disabled={manques.length > 0 || enCours}
          >
            {enCours ? 'Envoi…' : libelleBouton}
          </Button>
        </form>
      </div>

      {phase === 'confirmation' && (
        <ConfirmDialog
          title={dejaEnvoyee ? 'Renvoyer la candidature ?' : 'Envoyer la candidature ?'}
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
