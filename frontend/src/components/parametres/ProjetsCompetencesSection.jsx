import { useRef, useState } from 'react'
import { api } from '../../services/api'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Field from '../Field'
import SectionParametres from './SectionParametres'
import useChampDiffere from './useChampDiffere'
import '../../styles/ProjetsCompetencesSection.css'

const avecCompteur = (aide, texte, max) => (
  <>
    {aide} <span className="projets-competences__compteur">{texte.length}/{max}</span>
  </>
)

export default function ProjetsCompetencesSection({ parametres, etat, sauver }) {
  const infos = parametres.infos_candidat
  const enregistrer = (cle, valeur) => sauver('projets', { infos_candidat: { [cle]: valeur } }).catch(() => {})
  const [github, changerGithub] = useChampDiffere(infos.github ?? '', (v) => enregistrer('github', v))
  const [competences, changerCompetences] = useChampDiffere(infos.competences ?? '', (v) => enregistrer('competences', v))
  const [projets, changerProjets] = useChampDiffere(infos.projets ?? '', (v) => enregistrer('projets', v))
  const projetsActuels = useRef(projets)
  projetsActuels.current = projets
  const [chargement, setChargement] = useState(false)
  const [message, setMessage] = useState({ texte: '', erreur: false })
  const [aImporter, setAImporter] = useState(null)

  const remplacer = (texte) => {
    changerProjets(texte, { immediat: true })
    setMessage({ texte: '', erreur: false })
    setAImporter(null)
  }

  const importer = async () => {
    setChargement(true)
    setMessage({ texte: '', erreur: false })
    try {
      const { projets: texte, nombre } = await api.importerProjetsGithub(github.trim())
      if (nombre === 0) setMessage({ texte: 'Aucun dépôt public trouvé', erreur: false })
      else if (projetsActuels.current.trim()) setAImporter({ texte, nombre })
      else remplacer(texte)
    } catch (e) {
      setMessage({ texte: e.message, erreur: true })
    } finally {
      setChargement(false)
    }
  }

  return (
    <SectionParametres
      id="projets"
      titre="Projets et compétences"
      icone="contacts"
      description="Claude s’en sert pour citer des projets concrets dans tes lettres de motivation."
      etat={etat}
    >
      <Field
        label="GitHub"
        autoComplete="username"
        placeholder="ton-pseudo"
        maxLength={200}
        value={github}
        disabled={chargement}
        hint="Ton pseudo ou l’URL de ton profil, par exemple https://github.com/ton-pseudo. Seuls tes dépôts publics sont lus."
        onChange={(e) => changerGithub(e.target.value)}
      />
      <Field
        label="Mes compétences"
        as="textarea"
        rows={4}
        maxLength={3000}
        value={competences}
        onChange={(e) => changerCompetences(e.target.value)}
        hint={avecCompteur(
          'Ce que tu sais faire, séparé par des virgules ou des lignes : Windows Server, Active Directory, GPO, Linux, Docker, Python… Claude ne cite que ce qui est écrit ici ou dans ton CV.',
          competences,
          3000,
        )}
      />
      <Field
        label="Mes projets"
        as="textarea"
        rows={12}
        maxLength={8000}
        value={projets}
        disabled={chargement}
        onChange={(e) => changerProjets(e.target.value)}
        hint={avecCompteur(
          'Un projet par paragraphe : ce que tu as construit, les technos, le résultat. Ajoute aussi tes projets hors GitHub (homelab, projets d’école). « Importer depuis GitHub » remplace tout ce texte.',
          projets,
          8000,
        )}
      />
      <div className="projets-competences__import">
        <Button variant="secondary" onClick={importer} disabled={!github.trim() || chargement} aria-busy={chargement}>
          {chargement ? 'Import en cours…' : 'Importer depuis GitHub'}
        </Button>
        <p
          className={`projets-competences__message${message.erreur ? ' projets-competences__message--erreur' : ''}`}
          role="status"
        >
          {message.texte}
        </p>
      </div>
      {aImporter && (
        <ConfirmDialog
          title="Remplacer tes projets ?"
          text={`Remplacer tes projets par les ${aImporter.nombre} dépôts importés ? Tes modifications seront perdues.`}
          confirmLabel="Remplacer"
          onConfirm={() => remplacer(aImporter.texte)}
          onCancel={() => setAImporter(null)}
        />
      )}
    </SectionParametres>
  )
}
