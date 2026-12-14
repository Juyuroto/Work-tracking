import { useEffect, useRef, useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import Field from '../Field'
import Icon from '../Icon'
import { api, fichiers } from '../../services/api'
import '../../styles/DocumentsPanel.css'

const TAILLE_MAX_CV = 5 * 1024 * 1024
const EXEMPLE_LETTRE = `Alain Corazzini – Bordeaux

[Date]

Madame, Monsieur,

Étudiant à Epitech, je souhaite rejoindre [Entreprise] en tant que stagiaire [Poste]…

Cordialement,
Alain Corazzini`
const REPERES = ['[Entreprise]', '[Poste]', '[Date]']

const compterMots = (texte) => texte.trim().split(/\s+/).filter(Boolean).length

const dateCourte = (iso) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

const depuisProfil = (p) => ({ nom: p.nom ?? '', lettre: p.lettre_modele ?? '', cv: p.cv_modele ?? '' })

export default function DocumentsPanel({ profil, onProfil, offre = null, lettre = null }) {
  const [valeurs, setValeurs] = useState(() => depuisProfil(profil))
  const [ouvert, setOuvert] = useState(() => !(profil.lettre_modele?.trim() && profil.cv_pdf))
  const [enregistrement, setEnregistrement] = useState(false)
  const [enregistre, setEnregistre] = useState(false)
  const [televersement, setTeleversement] = useState(false)
  const [survol, setSurvol] = useState(false)
  const [erreur, setErreur] = useState('')
  const precedent = useRef(profil)
  const lettreRef = useRef(null)
  const fichierRef = useRef(null)

  useEffect(() => {
    const avant = depuisProfil(precedent.current)
    const apres = depuisProfil(profil)
    precedent.current = profil
    setValeurs((v) => Object.fromEntries(Object.keys(v).map((k) => [k, v[k] === avant[k] ? apres[k] : v[k]])))
  }, [profil])

  const base = depuisProfil(profil)
  const modifie = Object.keys(base).some((k) => base[k] !== valeurs[k])
  const motsLettre = compterMots(valeurs.lettre)
  const complet = Boolean(profil.lettre_modele?.trim() && profil.cv_pdf)

  const statutCv = offre ? lettre?.statut : 'aucune'
  const adaptation = statutCv === 'demandee' || statutCv === 'en_cours'
  const cvPret = statutCv === 'prete' && Boolean(lettre?.cv?.trim())
  const messageAdapte = adaptation
    ? 'Claude adapte ton CV…'
    : statutCv === 'prete'
      ? "Claude n'a pas produit de CV adapté pour cette offre."
      : statutCv === 'erreur'
        ? "Le CV adapté n'a pas pu être généré. Relance « Adapter avec Claude »."
        : 'Choisis une offre puis lance « Adapter avec Claude » pour voir ton CV adapté ici'

  const champ = (nom) => ({ value: valeurs[nom], onChange: (e) => setValeurs((v) => ({ ...v, [nom]: e.target.value })) })

  const enregistrer = async () => {
    if (!modifie || enregistrement) return
    setEnregistrement(true)
    setEnregistre(false)
    setErreur('')
    try {
      onProfil(await api.saveProfil({ nom: valeurs.nom, lettre_modele: valeurs.lettre, cv_modele: valeurs.cv }))
      setEnregistre(true)
    } catch (err) {
      setErreur(err.message || "Les documents n'ont pas été enregistrés.")
    } finally {
      setEnregistrement(false)
    }
  }

  const inserer = (repere) => {
    const zone = lettreRef.current
    const debut = zone?.selectionStart ?? valeurs.lettre.length
    const fin = zone?.selectionEnd ?? debut
    setEnregistre(false)
    setValeurs((v) => ({ ...v, lettre: v.lettre.slice(0, debut) + repere + v.lettre.slice(fin) }))
    requestAnimationFrame(() => {
      zone?.focus()
      zone?.setSelectionRange(debut + repere.length, debut + repere.length)
    })
  }

  const televerser = async (fichier) => {
    if (!fichier) return
    if (fichier.type !== 'application/pdf' && !/\.pdf$/i.test(fichier.name)) {
      setErreur('Le CV doit être un fichier PDF.')
      return
    }
    if (fichier.size > TAILLE_MAX_CV) {
      setErreur(`Ce fichier fait ${(fichier.size / 1024 / 1024).toFixed(1).replace('.', ',')} Mo : le maximum est de 5 Mo.`)
      return
    }
    setErreur('')
    setEnregistre(false)
    setTeleversement(true)
    try {
      const maj = await api.uploadCv(fichier)
      setValeurs((v) => ({ ...v, cv: maj.cv_modele ?? '' }))
      onProfil(maj)
      setEnregistre(true)
    } catch (err) {
      setErreur(err.message || "Le CV n'a pas pu être envoyé.")
    } finally {
      setTeleversement(false)
      if (fichierRef.current) fichierRef.current.value = ''
    }
  }

  const deposer = (e) => {
    e.preventDefault()
    setSurvol(false)
    televerser(e.dataTransfer.files[0])
  }

  const ouvrirFichier = () => fichierRef.current?.click()

  const statut = televersement ? 'Envoi du CV…' : enregistrement ? 'Enregistrement…' : enregistre && !modifie ? 'Enregistré ✓' : ''

  const entete = (
    <div className="documents__entete">
      <h2 className="documents__titre">
        <Icon name="lettre" /> Mes documents
      </h2>
      <p className="documents__statut texte-secondaire" role="status" aria-live="polite">
        {statut}
      </p>
    </div>
  )

  if (!ouvert && complet) {
    return (
      <Card className="documents documents--replie">
        {entete}
        <ul className="documents__pastilles">
          <li className="documents__pastille">
            <Icon name="coche" size="sm" /> Lettre · {compterMots(profil.lettre_modele)} mots
          </li>
          <li className="documents__pastille">
            <Icon name="coche" size="sm" /> CV · {profil.cv_nom || 'cv.pdf'}
          </li>
        </ul>
        <Button variant="secondary" small icon="crayon" onClick={() => setOuvert(true)}>
          Modifier
        </Button>
      </Card>
    )
  }

  return (
    <Card className="documents">
      {entete}
      <div className="documents__colonne">
        <Field
          label="Ton nom"
          autoComplete="name"
          maxLength={120}
          hint="Sert à la signature de la lettre et à l'expéditeur du mail."
          {...champ('nom')}
          onBlur={enregistrer}
        />
        <div className="documents__bloc">
          <Field
            ref={lettreRef}
            as="textarea"
            label="Modèle de lettre"
            rows={14}
            maxLength={10000}
            placeholder={EXEMPLE_LETTRE}
            className="documents__lettre"
            hint="Claude garde ta structure et ton ton, et n'invente rien : il remplace seulement les repères et ajuste le fond au poste."
            {...champ('lettre')}
            onBlur={enregistrer}
          />
          <div className="documents__reperes">
            <span className="documents__compteur texte-secondaire">
              {motsLettre} mot{motsLettre > 1 ? 's' : ''}
            </span>
            <span className="documents__reperes-titre texte-secondaire">Insérer :</span>
            {REPERES.map((repere) => (
              <button key={repere} type="button" className="documents__repere" onClick={() => inserer(repere)}>
                {repere}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="documents__colonne">
        <h3 className="documents__sous-titre">Mon CV</h3>
        <input
          ref={fichierRef}
          type="file"
          accept="application/pdf"
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Choisir un CV au format PDF"
          onChange={(e) => televerser(e.target.files[0])}
        />
        {televersement && (
          <div className="documents__envoi" aria-hidden="true">
            <span className="documents__barre" />
          </div>
        )}
        {!profil.cv_pdf && (
          <div
            className={`documents__depot${survol ? ' documents__depot--survol' : ''}${televersement ? ' documents__depot--envoi' : ''}`}
            role="button"
            tabIndex={0}
            aria-disabled={televersement}
            aria-label="Déposer ton CV en PDF ou parcourir tes fichiers"
            onClick={ouvrirFichier}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                ouvrirFichier()
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setSurvol(true)
            }}
            onDragLeave={() => setSurvol(false)}
            onDrop={deposer}
          >
            <Icon name="televerser" />
            <p className="documents__depot-titre">Glisse ton CV ici</p>
            <p className="texte-secondaire">PDF, 5 Mo maximum</p>
            <span className="button button--secondary button--small">Parcourir…</span>
          </div>
        )}
        {profil.cv_pdf && (
          <div className="documents__comparaison">
            <div className="documents__colonne">
              <h4 className="documents__apercu-titre">Ton CV</h4>
              <div className="documents__page">
                <iframe
                  className="documents__apercu"
                  title="Aperçu de ton CV d'origine"
                  src={`${fichiers.cvOrigine}?v=${encodeURIComponent(profil.cv_le ?? '')}#navpanes=0&view=FitH`}
                />
              </div>
              <div className="documents__fichier">
                <Icon name="pdf" />
                <div className="documents__fichier-infos">
                  <p className="documents__fichier-nom">{profil.cv_nom || 'cv.pdf'}</p>
                  {profil.cv_le && <p className="texte-secondaire">Ajouté le {dateCourte(profil.cv_le)}</p>}
                </div>
                <Button variant="secondary" small icon="televerser" disabled={televersement} onClick={ouvrirFichier}>
                  Remplacer
                </Button>
              </div>
            </div>

            <div className="documents__colonne">
              <h4 className="documents__apercu-titre">CV adapté par Claude</h4>
              <div className="documents__page">
                {cvPret ? (
                  <iframe
                    className="documents__apercu"
                    title={`Aperçu du CV adapté pour ${offre.entreprise}`}
                    src={`${fichiers.cvPdf(offre.id)}?v=${encodeURIComponent(lettre.maj_le ?? '')}#navpanes=0&view=FitH`}
                  />
                ) : (
                  <div
                    className={`documents__vide${adaptation ? ' documents__vide--actif' : ''}`}
                    role={adaptation ? 'status' : undefined}
                    aria-live={adaptation ? 'polite' : undefined}
                  >
                    {adaptation && <span className="documents__pulse" aria-hidden="true" />}
                    <p>{messageAdapte}</p>
                  </div>
                )}
              </div>
              {cvPret && (
                <div className="documents__fichier">
                  <Icon name="pdf" />
                  <p className="documents__fichier-infos texte-secondaire">pour {offre.entreprise}</p>
                  <Button variant="secondary" small href={`${fichiers.cvPdf(offre.id)}?v=${encodeURIComponent(lettre.maj_le ?? '')}`} externe icon="externe">
                    Ouvrir dans un onglet
                  </Button>
                </div>
              )}
            </div>
          </div>
        )}
        <details className="documents__texte">
          <summary>Texte lu par Claude</summary>
          <Field
            as="textarea"
            label="Texte du CV"
            rows={12}
            maxLength={15000}
            className="documents__cv-texte"
            hint="Claude lit et réécrit ce texte. Il utilise ce format : « # Ton nom », « ## Section » et « - puce ». Tu n'as pas à le mettre en forme : Claude le fait tout seul à la première adaptation."
            {...champ('cv')}
            onBlur={enregistrer}
          />
        </details>
      </div>

      {erreur && (
        <p className="field__error" role="alert">
          {erreur}
        </p>
      )}

      <div className="documents__pied">
        <Button icon="coche" disabled={!modifie || enregistrement} onClick={enregistrer}>
          Enregistrer
        </Button>
        {complet && (
          <Button variant="tertiary" disabled={modifie} onClick={() => setOuvert(false)}>
            Replier
          </Button>
        )}
      </div>
    </Card>
  )
}
