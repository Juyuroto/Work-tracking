import { useEffect, useId, useMemo, useRef, useState } from 'react'
import BoutonAnnuler from '../BoutonAnnuler'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Dialog from '../Dialog'
import Field from '../Field'
import Icon from '../Icon'
import { api, fichiers } from '../../services/api'
import { diffMots, statsDiff } from '../../utils/diff'
import '../../styles/LettreLive.css'

const DELAI_LENT = 30000
const MARQUEUR = /^\s*(#{1,2}|-)\s+/
const GENRES = { '#': 'nom', '##': 'section', '-': 'puce' }
const ONGLETS = [
  { id: 'lettre', label: 'Lettre' },
  { id: 'cv', label: 'CV' },
]
const VUES = [
  { id: 'diff', label: 'Modifications' },
  { id: 'finale', label: 'Finale' },
  { id: 'cote', label: 'Côte à côte' },
]
const ETAPES = [
  { icon: 'lettre', titre: 'Ton modèle', texte: 'Ton CV et ta lettre type, si tu en as une, servent de base.' },
  { icon: 'etincelle', titre: 'Claude adapte', texte: 'Il réécrit au poste, et tu vois chaque mot arriver.' },
  { icon: 'coche', titre: 'Lettre adaptée', texte: 'Tu relis les changements, ajustes, puis exportes en PDF.' },
]

const mots = (n) => `${n} mot${n > 1 ? 's' : ''}`

function Segment({ segment }) {
  const { type, texte } = segment
  if (type === 'curseur') return <span className="lettre-live__curseur" aria-hidden="true" />
  if (type === 'ajout') {
    return (
      <ins className="lettre-live__ajout">
        <span className="lettre-live__sr">ajout : </span>
        {texte}
      </ins>
    )
  }
  if (type === 'retrait') {
    return (
      <del className="lettre-live__retrait">
        <span className="lettre-live__sr">retrait : </span>
        {texte}
      </del>
    )
  }
  if (type === 'a_venir') {
    return (
      <span className="lettre-live__a-venir" aria-hidden="true">
        {texte}
      </span>
    )
  }
  return <>{texte}</>
}

function Segments({ segments }) {
  return segments.map((segment, i) => <Segment key={`${i}-${segment.type}`} segment={segment} />)
}

function enLignes(segments) {
  const lignes = [[]]
  for (const segment of segments) {
    if (segment.type === 'curseur') {
      lignes[lignes.length - 1].push(segment)
      continue
    }
    segment.texte.split('\n').forEach((morceau, k) => {
      if (k > 0) lignes.push([])
      if (morceau) lignes[lignes.length - 1].push({ type: segment.type, texte: morceau })
    })
  }
  return lignes
}

function analyser(ligne) {
  const trouve = ligne.map((s) => s.texte).join('').match(MARQUEUR)
  if (!trouve) return { genre: 'texte', segments: ligne }
  let reste = trouve[0].length
  const segments = []
  for (const segment of ligne) {
    if (segment.type === 'curseur' || reste === 0) {
      segments.push(segment)
    } else if (reste >= segment.texte.length) {
      reste -= segment.texte.length
    } else {
      segments.push({ ...segment, texte: segment.texte.slice(reste) })
      reste = 0
    }
  }
  return { genre: GENRES[trouve[1]], segments }
}

function regrouper(segments) {
  const noeuds = []
  let liste = null
  enLignes(segments)
    .map(analyser)
    .forEach((ligne, i) => {
      if (!ligne.segments.some((s) => s.type === 'curseur' || s.texte.trim())) return
      if (ligne.genre === 'puce') {
        if (!liste) {
          liste = { genre: 'liste', items: [], cle: i }
          noeuds.push(liste)
        }
        liste.items.push({ ...ligne, cle: i })
      } else {
        liste = null
        noeuds.push({ ...ligne, cle: i })
      }
    })
  return noeuds
}

function CvTexte({ segments }) {
  return regrouper(segments).map((noeud) => {
    if (noeud.genre === 'liste') {
      return (
        <ul key={noeud.cle} className="lettre-live__cv-liste">
          {noeud.items.map((item) => (
            <li key={item.cle}>
              <Segments segments={item.segments} />
            </li>
          ))}
        </ul>
      )
    }
    const contenu = <Segments segments={noeud.segments} />
    if (noeud.genre === 'nom') return <h3 key={noeud.cle} className="lettre-live__cv-nom">{contenu}</h3>
    if (noeud.genre === 'section') return <h4 key={noeud.cle} className="lettre-live__cv-section">{contenu}</h4>
    return <p key={noeud.cle} className="lettre-live__cv-ligne">{contenu}</p>
  })
}

const neutraliser = (segment) =>
  segment.type === 'retrait' || segment.type === 'a_venir'
    ? { ...segment, texte: segment.texte.replace(/\s*\n\s*/g, ' ¶ ') }
    : segment

function Feuille({ segments: brut, cv, titre, modele = false }) {
  const segments = modele ? brut : brut.map(neutraliser)
  return (
    <div className="lettre-live__colonne">
      {titre && <p className="lettre-live__colonne-titre">{titre}</p>}
      <article className="lettre-live__feuille" aria-label={titre || (cv ? 'CV' : 'Lettre')}>
        {cv ? (
          <CvTexte segments={segments} />
        ) : (
          <div className="lettre-live__lettre">
            <Segments segments={segments} />
          </div>
        )}
      </article>
    </div>
  )
}

function avecCurseur(segments) {
  let i = segments.length
  while (i > 0 && segments[i - 1].type === 'a_venir') i--
  return [...segments.slice(0, i), { type: 'curseur', texte: '' }, ...segments.slice(i)]
}

function Etat({ statut, lettre, lent }) {
  return (
    <div className="lettre-live__etat" aria-live="polite">
      {statut === 'demandee' && (
        <>
          <span className="lettre-live__badge lettre-live__badge--attente">
            <span className="lettre-live__pulsation" aria-hidden="true" />
            En attente de Claude
          </span>
          {lent && (
            <p className="lettre-live__aide">
              Claude met du temps à démarrer : le service de lettre ne tourne peut-être pas sur le serveur.
            </p>
          )}
        </>
      )}
      {statut === 'en_cours' && (
        <span className="lettre-live__badge lettre-live__badge--cours">
          {lettre.lettre || lettre.cv ? 'Claude écrit' : 'Claude réfléchit…'}
          <span className="lettre-live__points" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </span>
      )}
      {statut === 'prete' && (
        <span className="lettre-live__badge lettre-live__badge--prete">
          <Icon name="coche" size="sm" />
          Prête
        </span>
      )}
      {statut === 'erreur' && (
        <span className="lettre-live__badge lettre-live__badge--erreur">
          <Icon name="croix" size="sm" />
          {lettre.erreur || "L'adaptation a échoué."}
        </span>
      )}
    </div>
  )
}

function EtatVide() {
  return (
    <ol className="lettre-live__etapes">
      {ETAPES.map(({ icon, titre, texte }) => (
        <li key={titre} className="lettre-live__etape">
          <span className="lettre-live__etape-icone">
            <Icon name={icon} />
          </span>
          <strong>{titre}</strong>
          <span className="lettre-live__etape-texte">{texte}</span>
        </li>
      ))}
    </ol>
  )
}

export default function LettreLive({ offre, lettre: lettreRecue, profil, onLettre }) {
  const lettre = lettreRecue ?? { statut: 'aucune' }
  const { statut } = lettre
  const enCours = statut === 'demandee' || statut === 'en_cours'
  const prete = statut === 'prete'
  const idBase = useId()
  const [onglet, setOnglet] = useState('lettre')
  const [vue, setVue] = useState('diff')
  const [lent, setLent] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreurAction, setErreurAction] = useState('')
  const [confirmer, setConfirmer] = useState(false)
  const [modifieeMain, setModifieeMain] = useState(false)
  const [edition, setEdition] = useState(null)
  const [pdf, setPdf] = useState(false)
  const cvPresent = Boolean(lettre.cv)
  const cvAvant = useRef(cvPresent)

  const modeleVide = !profil?.lettre_modele?.trim() && !profil?.cv_modele?.trim()
  const cv = onglet === 'cv'
  const modele = (cv ? lettre.cv_modele : lettre.lettre_modele) ?? ''
  const texte = (cv ? lettre.cv : lettre.lettre) ?? ''
  const sansBase = !modele.trim() && Boolean(texte)
  const vueActive = sansBase ? 'finale' : vue

  useEffect(() => {
    setLent(false)
    if (statut !== 'demandee') return undefined
    setOnglet('lettre')
    const minuteur = setTimeout(() => setLent(true), DELAI_LENT)
    return () => clearTimeout(minuteur)
  }, [statut, lettre.demandee_le])

  useEffect(() => {
    if (cvPresent && !cvAvant.current && enCours) setOnglet('cv')
    cvAvant.current = cvPresent
  }, [cvPresent, enCours])

  const segments = useMemo(() => diffMots(modele, texte, { enCours }), [modele, texte, enCours])
  const stats = useMemo(() => statsDiff(segments, modele), [segments, modele])

  const lancer = async () => {
    setConfirmer(false)
    setEnvoi(true)
    setErreurAction('')
    try {
      const resultat = await api.demanderLettre(offre.id)
      setModifieeMain(false)
      onLettre(resultat)
    } catch (e) {
      setErreurAction(e.message || "Impossible de lancer l'adaptation.")
    } finally {
      setEnvoi(false)
    }
  }

  const relancer = () => (modifieeMain || lettre.envoyee_le ? setConfirmer(true) : lancer())

  const enregistrer = async () => {
    setEnvoi(true)
    setErreurAction('')
    try {
      const resultat = await api.saveLettre(offre.id, { lettre: edition.lettre, cv: edition.cv })
      setModifieeMain(true)
      setEdition(null)
      onLettre(resultat)
    } catch (e) {
      setErreurAction(e.message || "Impossible d'enregistrer.")
    } finally {
      setEnvoi(false)
    }
  }

  const choisirOnglet = (e) => {
    const delta = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!delta) return
    e.preventDefault()
    const suivant = ONGLETS[(ONGLETS.findIndex((o) => o.id === onglet) + delta + ONGLETS.length) % ONGLETS.length]
    setOnglet(suivant.id)
    document.getElementById(`${idBase}-onglet-${suivant.id}`)?.focus()
  }

  const colonnes = () => {
    const adaptee = segments.filter((s) => s.type !== 'retrait' && s.type !== 'a_venir')
    if (vueActive === 'finale') {
      const propre = segments.filter((s) => s.type === 'egal' || s.type === 'ajout').map((s) => ({ ...s, type: 'egal' }))
      return [{ segments: enCours ? avecCurseur(propre) : propre }]
    }
    if (vueActive === 'cote') {
      return [
        { titre: 'Ton modèle', modele: true, segments: segments.filter((s) => s.type !== 'ajout') },
        { titre: 'Version adaptée', segments: statut === 'en_cours' ? avecCurseur(adaptee) : adaptee },
      ]
    }
    return [{ segments: statut === 'en_cours' ? avecCurseur(segments) : segments }]
  }

  const action = (
    <div className="lettre-live__action-bloc">
      <Button
        className="lettre-live__action"
        variant={statut === 'aucune' ? 'primary' : 'secondary'}
        icon="etincelle"
        disabled={modeleVide || envoi}
        aria-describedby={modeleVide ? `${idBase}-modele` : undefined}
        onClick={statut === 'aucune' ? lancer : relancer}
      >
        {statut === 'aucune' ? 'Adapter avec Claude' : 'Relancer'}
      </Button>
      {modeleVide && (
        <p id={`${idBase}-modele`} className="lettre-live__aide">
          Dépose d'abord ton CV ou ta lettre de motivation
        </p>
      )}
    </div>
  )

  const pdfUrl = `${cv ? fichiers.cvPdf(offre.id) : fichiers.lettrePdf(offre.id)}?v=${encodeURIComponent(lettre.maj_le ?? '')}`

  return (
    <section className="lettre-live" aria-labelledby={`${idBase}-titre`}>
      <header className="lettre-live__entete">
        <div className="lettre-live__entete-texte">
          <h2 id={`${idBase}-titre`} className="lettre-live__titre">
            Lettre et CV adaptés
          </h2>
          <Etat statut={statut} lettre={lettre} lent={lent} />
        </div>
        {enCours && (
          <BoutonAnnuler
            label="Annuler la rédaction"
            action={async () => onLettre(await api.annulerLettre(offre.id))}
            onErreur={setErreurAction}
          />
        )}
        {statut !== 'aucune' && !enCours && action}
      </header>

      {erreurAction && (
        <p className="lettre-live__erreur" role="alert">
          {erreurAction}
        </p>
      )}

      {statut === 'aucune' ? (
        <div className="lettre-live__vide">
          <EtatVide />
          {action}
        </div>
      ) : (
        <>
          <div className="lettre-live__barre">
            <div className="lettre-live__onglets" role="tablist" aria-label="Document" onKeyDown={choisirOnglet}>
              {ONGLETS.map(({ id, label }) => (
                <button
                  key={id}
                  id={`${idBase}-onglet-${id}`}
                  type="button"
                  role="tab"
                  className="lettre-live__onglet"
                  aria-selected={onglet === id}
                  aria-controls={`${idBase}-panneau`}
                  tabIndex={onglet === id ? 0 : -1}
                  onClick={() => setOnglet(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            {!edition && !sansBase && (
              <div className="lettre-live__vues" role="group" aria-label="Affichage">
                {VUES.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    className={`lettre-live__vue lettre-live__vue--${id}`}
                    aria-pressed={vue === id}
                    onClick={() => setVue(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lettre-live__infos">
            {sansBase && (
              <p className="lettre-live__aide">{cv ? 'CV écrit par Claude' : 'Lettre écrite par Claude à partir de ton CV'}</p>
            )}
            {texte && !sansBase && (
              <ul className="lettre-live__stats" aria-label="Statistiques des modifications">
                <li className="lettre-live__stat lettre-live__stat--ajout">+{mots(stats.ajoutes)}</li>
                <li className="lettre-live__stat lettre-live__stat--retrait">−{mots(stats.retires)}</li>
                <li className="lettre-live__stat">{stats.conserve} % du modèle conservé</li>
              </ul>
            )}
            {prete && !edition && (
              <div className="lettre-live__outils">
                <Button
                  variant="tertiary"
                  small
                  icon="crayon"
                  onClick={() => setEdition({ lettre: lettre.lettre ?? '', cv: lettre.cv ?? '' })}
                >
                  Modifier à la main
                </Button>
                <Button variant="tertiary" small icon="pdf" onClick={() => setPdf(true)}>
                  Aperçu PDF
                </Button>
              </div>
            )}
          </div>

          {vueActive === 'diff' && !edition && (
            <ul className="lettre-live__legende" aria-label="Légende">
              <li>
                <ins className="lettre-live__ajout">ajouté</ins>
              </li>
              <li>
                <del className="lettre-live__retrait">retiré</del>
              </li>
              <li>
                <span className="lettre-live__a-venir">modèle pas encore réécrit</span>
              </li>
            </ul>
          )}

          <div
            id={`${idBase}-panneau`}
            role="tabpanel"
            aria-labelledby={`${idBase}-onglet-${onglet}`}
            className="lettre-live__panneau"
          >
            {edition ? (
              <div className="lettre-live__edition">
                <Field
                  as="textarea"
                  rows={24}
                  label={cv ? 'Texte du CV' : 'Texte de la lettre'}
                  value={cv ? edition.cv : edition.lettre}
                  onChange={(e) => setEdition({ ...edition, [cv ? 'cv' : 'lettre']: e.target.value })}
                />
                <div className="lettre-live__outils">
                  <Button icon="coche" disabled={envoi} onClick={enregistrer}>
                    Enregistrer
                  </Button>
                  <Button variant="tertiary" disabled={envoi} onClick={() => setEdition(null)}>
                    Annuler
                  </Button>
                </div>
              </div>
            ) : (
              <div className={`lettre-live__feuilles${vueActive === 'cote' ? ' lettre-live__feuilles--cote' : ''}`}>
                {colonnes().map((colonne) => (
                  <Feuille key={colonne.titre ?? 'unique'} cv={cv} {...colonne} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {confirmer && (
        <ConfirmDialog
          title="Relancer l'adaptation ?"
          text={
            lettre.envoyee_le
              ? 'Cette candidature a déjà été envoyée. Une nouvelle adaptation remplacera la lettre et le CV actuels.'
              : 'Tes modifications à la main seront remplacées par une nouvelle adaptation.'
          }
          confirmLabel="Relancer"
          danger={false}
          onConfirm={lancer}
          onCancel={() => setConfirmer(false)}
        />
      )}

      {pdf && (
        <Dialog
          large
          title={`Aperçu PDF : ${cv ? 'CV' : 'lettre'}`}
          onClose={() => setPdf(false)}
          footer={
            <Button variant="secondary" icon="externe" href={pdfUrl} externe>
              Ouvrir dans un onglet
            </Button>
          }
        >
          <iframe className="lettre-live__pdf" src={`${pdfUrl}#navpanes=0&view=FitH`} title={`Aperçu PDF du ${cv ? 'CV' : 'de la lettre'}`} />
        </Dialog>
      )}
    </section>
  )
}
