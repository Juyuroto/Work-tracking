import { useEffect, useRef, useState } from 'react'
import Button from '../Button'
import Card from '../Card'
import Field from '../Field'
import Icon from '../Icon'
import { api, fichiers } from '../../services/api'
import '../../styles/DocumentsPanel.css'

const TAILLE_MAX = 5 * 1024 * 1024

const dateCourte = (iso) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
}

const depuisProfil = (p) => ({ nom: p.nom ?? '', lettre: p.lettre_modele ?? '', cv: p.cv_modele ?? '' })

const versionUrl = (url, v) => `${url}?v=${encodeURIComponent(v ?? '')}`
const apercu = (url, v) => `${versionUrl(url, v)}#navpanes=0&view=FitH`

function Importe({ titre, nom, defaut, pdf, le, urlOrigine, televerser, onMaj, aide }) {
  const [envoi, setEnvoi] = useState(false)
  const [survol, setSurvol] = useState(false)
  const [erreur, setErreur] = useState('')
  const fichierRef = useRef(null)
  const ouvrir = () => fichierRef.current?.click()

  const envoyer = async (fichier) => {
    if (!fichier) return
    if (fichier.type !== 'application/pdf' && !/\.pdf$/i.test(fichier.name)) {
      setErreur(`${titre} doit être un fichier PDF.`)
      return
    }
    if (fichier.size > TAILLE_MAX) {
      setErreur(`Ce fichier fait ${(fichier.size / 1024 / 1024).toFixed(1).replace('.', ',')} Mo : le maximum est de 5 Mo.`)
      return
    }
    setErreur('')
    setEnvoi(true)
    try {
      onMaj(await televerser(fichier))
    } catch (err) {
      setErreur(err.message || `${titre} n'a pas pu être envoyé.`)
    } finally {
      setEnvoi(false)
      if (fichierRef.current) fichierRef.current.value = ''
    }
  }

  return (
    <div className="documents__colonne">
      <h3 className="documents__apercu-titre">{titre}</h3>
      <input
        ref={fichierRef}
        type="file"
        accept="application/pdf"
        className="visually-hidden"
        tabIndex={-1}
        aria-label={`Choisir ${titre.toLowerCase()} au format PDF`}
        onChange={(e) => envoyer(e.target.files[0])}
      />
      {envoi && (
        <div className="documents__envoi" aria-hidden="true">
          <span className="documents__barre" />
        </div>
      )}
      {pdf ? (
        <div className="documents__page">
          <iframe className="documents__apercu" title={`Aperçu de ${titre.toLowerCase()}`} src={apercu(urlOrigine, le)} />
        </div>
      ) : (
        <div className="documents__page">
          <div
            className={`documents__depot${survol ? ' documents__depot--survol' : ''}${envoi ? ' documents__depot--envoi' : ''}`}
            role="button"
            tabIndex={0}
            aria-disabled={envoi}
            aria-label={`Déposer ${titre.toLowerCase()} en PDF ou parcourir tes fichiers`}
            onClick={ouvrir}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                ouvrir()
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setSurvol(true)
            }}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => {
              e.preventDefault()
              setSurvol(false)
              envoyer(e.dataTransfer.files[0])
            }}
          >
            <Icon name="televerser" />
            <p className="documents__depot-titre">Glisse {titre.toLowerCase()} ici</p>
            <p className="texte-secondaire">PDF, 5 Mo maximum</p>
            <span className="button button--secondary button--small">Parcourir…</span>
          </div>
        </div>
      )}
      {pdf && (
        <div className="documents__fichier">
          <Icon name="pdf" />
          <div className="documents__fichier-infos">
            <p className="documents__fichier-nom">{nom || defaut}</p>
            {le && <p className="texte-secondaire">Ajouté le {dateCourte(le)}</p>}
          </div>
          <Button variant="secondary" small icon="televerser" disabled={envoi} onClick={ouvrir}>
            Remplacer
          </Button>
        </div>
      )}
      {!pdf && aide && <p className="texte-secondaire">{aide}</p>}
      <p className="documents__statut texte-secondaire" role="status" aria-live="polite">
        {envoi ? 'Envoi en cours…' : ''}
      </p>
      {erreur && (
        <p className="field__error" role="alert">
          {erreur}
        </p>
      )}
    </div>
  )
}

function Adapte({ titre, genre, offre, statut, texte, url, version, recu }) {
  const adaptation = statut === 'demandee' || statut === 'en_cours'
  const pret = statut === 'prete' && Boolean(texte?.trim())
  const message = adaptation
    ? statut === 'demandee'
      ? 'En attente de Claude'
      : recu
        ? 'Claude écrit…'
        : 'Claude réfléchit…'
    : statut === 'prete'
      ? `Claude n'a pas produit ${genre} pour cette offre.`
      : statut === 'erreur'
        ? `${genre[0].toUpperCase() + genre.slice(1)} n'a pas pu être généré. Relance « Adapter avec Claude ».`
        : `Choisis une offre puis lance « Adapter avec Claude » pour voir ${genre} ici.`
  return (
    <div className="documents__colonne">
      <h3 className="documents__apercu-titre">{titre}</h3>
      <div className="documents__page">
        {pret ? (
          <iframe className="documents__apercu" title={`Aperçu de ${titre.toLowerCase()} pour ${offre.entreprise}`} src={apercu(url, version)} />
        ) : (
          <div
            className={`documents__vide${adaptation ? ' documents__vide--actif' : ''}`}
            role={adaptation ? 'status' : undefined}
            aria-live={adaptation ? 'polite' : undefined}
          >
            {adaptation && <span className="documents__pulse" aria-hidden="true" />}
            <p>{message}</p>
          </div>
        )}
      </div>
      {pret && (
        <div className="documents__fichier">
          <Icon name="pdf" />
          <p className="documents__fichier-infos texte-secondaire">pour {offre.entreprise}</p>
          <Button variant="secondary" small href={versionUrl(url, version)} externe icon="externe">
            Ouvrir dans un onglet
          </Button>
        </div>
      )}
    </div>
  )
}

export default function DocumentsPanel({ profil, onProfil, offre = null, lettre = null }) {
  const [valeurs, setValeurs] = useState(() => depuisProfil(profil))
  const [ouvert, setOuvert] = useState(true)
  const [enregistrement, setEnregistrement] = useState(false)
  const [enregistre, setEnregistre] = useState(false)
  const [erreur, setErreur] = useState('')
  const precedent = useRef(profil)

  useEffect(() => {
    const avant = depuisProfil(precedent.current)
    const apres = depuisProfil(profil)
    precedent.current = profil
    setValeurs((v) => Object.fromEntries(Object.keys(v).map((k) => [k, v[k] === avant[k] ? apres[k] : v[k]])))
  }, [profil])

  const base = depuisProfil(profil)
  const modifie = Object.keys(base).some((k) => base[k] !== valeurs[k])
  const statut = offre ? lettre?.statut : 'aucune'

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

  const apresEnvoi = (cle, cleModele) => (maj) => {
    setValeurs((v) => ({ ...v, [cle]: maj[cleModele] ?? '' }))
    onProfil(maj)
    setEnregistre(true)
  }

  const etat = enregistrement ? 'Enregistrement…' : enregistre && !modifie ? 'Enregistré ✓' : ''

  const entete = (
    <div className="documents__entete">
      <h2 className="documents__titre">
        <Icon name="lettre" /> Mes documents
      </h2>
      <p className="documents__statut texte-secondaire" role="status" aria-live="polite">
        {etat}
      </p>
    </div>
  )

  if (!ouvert) {
    return (
      <Card className="documents documents--replie">
        {entete}
        <ul className="documents__pastilles">
          <li className="documents__pastille">
            <Icon name={profil.lettre_pdf ? 'coche' : 'pdf'} size="sm" /> Lettre · {profil.lettre_pdf ? profil.lettre_nom || 'lettre.pdf' : 'facultative'}
          </li>
          <li className="documents__pastille">
            <Icon name={profil.cv_pdf ? 'coche' : 'pdf'} size="sm" /> CV · {profil.cv_pdf ? profil.cv_nom || 'cv.pdf' : 'manquant'}
          </li>
        </ul>
        <Button variant="secondary" small icon="crayon" onClick={() => setOuvert(true)}>
          Déplier
        </Button>
      </Card>
    )
  }

  return (
    <Card className="documents">
      {entete}
      <div className="documents__nom">
        <Field
          label="Ton nom"
          autoComplete="name"
          maxLength={120}
          hint="Rempli automatiquement depuis ton CV si tu le laisses vide."
          {...champ('nom')}
          onBlur={enregistrer}
        />
      </div>

      <div className="documents__grille">
        <Importe
          titre="Ta lettre de motivation"
          nom={profil.lettre_nom}
          defaut="lettre.pdf"
          pdf={profil.lettre_pdf}
          le={profil.lettre_le}
          urlOrigine={fichiers.lettreOrigine}
          televerser={api.uploadLettre}
          onMaj={apresEnvoi('lettre', 'lettre_modele')}
          aide="Facultatif : sans lettre, Claude en écrit une à partir de ton CV et de l'offre."
        />
        <Importe
          titre="Ton CV"
          nom={profil.cv_nom}
          defaut="cv.pdf"
          pdf={profil.cv_pdf}
          le={profil.cv_le}
          urlOrigine={fichiers.cvOrigine}
          televerser={api.uploadCv}
          onMaj={apresEnvoi('cv', 'cv_modele')}
        />
      </div>

      <h3 className="documents__sous-titre">{offre ? `Adaptés par Claude pour ${offre.entreprise}` : 'Adaptés par Claude'}</h3>
      <div className="documents__grille">
        <Adapte
          titre="Lettre adaptée"
          genre="ta lettre adaptée"
          offre={offre}
          statut={statut}
          texte={lettre?.lettre}
          recu={Boolean(lettre?.lettre || lettre?.cv)}
          url={offre && fichiers.lettrePdf(offre.id)}
          version={lettre?.maj_le}
        />
        <Adapte
          titre="CV adapté"
          genre="ton CV adapté"
          offre={offre}
          statut={statut}
          texte={lettre?.cv}
          recu={Boolean(lettre?.lettre || lettre?.cv)}
          url={offre && fichiers.cvPdf(offre.id)}
          version={lettre?.maj_le}
        />
      </div>

      <details className="documents__texte">
        <summary>Texte lu par Claude</summary>
        <div className="documents__colonne">
          <Field
            as="textarea"
            label="Lettre"
            rows={10}
            maxLength={10000}
            className="documents__cv-texte"
            hint="Claude garde ta structure et ton ton, et n'invente rien."
            {...champ('lettre')}
            onBlur={enregistrer}
          />
          <Field
            as="textarea"
            label="CV"
            rows={12}
            maxLength={15000}
            className="documents__cv-texte"
            hint="Claude lit et réécrit ce texte. Format : « # Ton nom », « ## Section » et « - puce »."
            {...champ('cv')}
            onBlur={enregistrer}
          />
        </div>
      </details>

      {erreur && (
        <p className="field__error" role="alert">
          {erreur}
        </p>
      )}

      <div className="documents__pied">
        <Button icon="coche" disabled={!modifie || enregistrement} onClick={enregistrer}>
          Enregistrer
        </Button>
        <Button variant="tertiary" disabled={modifie} onClick={() => setOuvert(false)}>
          Replier
        </Button>
      </div>
    </Card>
  )
}
