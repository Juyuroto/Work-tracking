import { useRef, useState } from 'react'
import { api } from '../../services/api'
import Card from '../Card'
import Field from '../Field'
import { gratificationStage, salaireApprentissage, SEUIL_GRATIFICATION_HEURES, STAGE_MAX_HEURES } from '../../utils/remuneration'
import '../../styles/DemarchesPanel.css'

const STAGE = [
  ['ecole', 'Prévenir l’école'],
  ['fiche', 'Remplir la fiche de renseignements'],
  ['convention', 'Convention signée par les trois parties (toi, l’entreprise, l’école) avant le premier jour'],
  ['responsabilite', 'Attestation de responsabilité civile'],
  ['tuteurs', 'Tuteur en entreprise et référent école désignés'],
  ['gratification', 'Gratification et horaires écrits dans la convention'],
  ['autres', 'Prévenir les autres entreprises contactées'],
]

const ALTERNANCE = [
  ['cfa', 'Prévenir le CFA ou l’école'],
  ['contrat', 'Contrat d’apprentissage ou de professionnalisation (CERFA)'],
  ['convention', 'Convention de formation'],
  ['calendrier', 'Calendrier de l’alternance'],
  ['visite', 'Visite médicale d’embauche'],
  ['mutuelle', 'Mutuelle d’entreprise'],
  ['aides', 'Aides (permis, logement Mobili-Jeune)'],
  ['autres', 'Prévenir les autres entreprises contactées'],
]

const euros = (n) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })

function Calculateur({ alternance }) {
  const [mode, setMode] = useState(alternance ? 'apprentissage' : 'stage')
  const [mois, setMois] = useState('6')
  const [heures, setHeures] = useState('35')
  const [age, setAge] = useState('20')
  const [annee, setAnnee] = useState('1')

  const stage = gratificationStage(Number(mois), Number(heures))
  const salaire = salaireApprentissage(Number(age), Number(annee))

  return (
    <div className="demarches-calcul">
      <h3 className="demarches-calcul__titre">Rémunération minimale</h3>
      <Field as="select" label="Contrat" value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="stage">Stage</option>
        <option value="apprentissage">Apprentissage</option>
      </Field>
      {mode === 'stage' ? (
        <>
          <div className="demarches-calcul__ligne">
            <Field label="Durée (mois)" type="number" min="0" step="0.5" inputMode="decimal" value={mois} onChange={(e) => setMois(e.target.value)} />
            <Field label="Heures par semaine" type="number" min="0" max="48" inputMode="decimal" value={heures} onChange={(e) => setHeures(e.target.value)} />
          </div>
          <p className="demarches-calcul__resultat" role="status">
            {stage.obligatoire
              ? `Gratification obligatoire : au moins ${euros(stage.minimumMensuel)} par mois, ${euros(stage.total)} au total.`
              : `Gratification non obligatoire en dessous de ${SEUIL_GRATIFICATION_HEURES} h de présence (${stage.heures} h ici).`}
            {stage.depasse && ` Attention : un stage ne peut pas dépasser 6 mois ni ${STAGE_MAX_HEURES} h par organisme et par année d’enseignement.`}
          </p>
        </>
      ) : (
        <>
          <div className="demarches-calcul__ligne">
            <Field label="Âge" type="number" min="16" max="40" inputMode="numeric" value={age} onChange={(e) => setAge(e.target.value)} />
            <Field as="select" label="Année du contrat" value={annee} onChange={(e) => setAnnee(e.target.value)}>
              <option value="1">1re année</option>
              <option value="2">2e année</option>
              <option value="3">3e année</option>
            </Field>
          </div>
          <p className="demarches-calcul__resultat" role="status">
            {salaire
              ? `${salaire.pourcentage} % du Smic, soit au moins ${euros(salaire.minimum)} brut par mois.${salaire.conventionnel ? ' À partir de 21 ans, la base est le minimum conventionnel de la branche s’il est plus élevé.' : ''}`
              : 'Indique un âge à partir de 16 ans.'}
          </p>
        </>
      )}
      <p className="texte-secondaire demarches-calcul__mention">
        Minimum légal 2026, à vérifier sur{' '}
        <a href="https://www.service-public.fr" target="_blank" rel="noopener noreferrer">
          service-public.fr
        </a>
      </p>
    </div>
  )
}

export default function DemarchesPanel({ offre, candidature, onCandidature }) {
  const alternance = offre.type === 'alternance'
  const liste = alternance ? ALTERNANCE : STAGE
  const [erreur, setErreur] = useState('')
  const faites = candidature?.demarches ?? []
  const serveur = useRef(faites)
  const file = useRef(Promise.resolve())
  serveur.current = faites

  const basculer = (cle) => {
    file.current = file.current.then(async () => {
      const base = serveur.current
      const suivantes = base.includes(cle) ? base.filter((c) => c !== cle) : [...base, cle]
      setErreur('')
      try {
        const maj = await api.saveDemarches(offre.id, suivantes)
        serveur.current = maj.demarches ?? suivantes
        onCandidature(maj)
      } catch (e) {
        setErreur(e.message)
      }
    })
  }

  return (
    <Card className="demarches-panel" aria-labelledby="demarches-titre">
      <h2 id="demarches-titre" className="candidature-section-titre">
        Après le oui
      </h2>
      <p className="texte-secondaire">
        {liste.filter(([cle]) => faites.includes(cle)).length} sur {liste.length} faites
      </p>
      <ul className="liste-reset demarches-panel__liste">
        {liste.map(([cle, libelle]) => (
          <li key={cle}>
            <label className="demarches-panel__case">
              <input type="checkbox" checked={faites.includes(cle)} onChange={() => basculer(cle)} />
              <span>{libelle}</span>
            </label>
          </li>
        ))}
      </ul>
      {erreur && (
        <p className="demarches-panel__erreur" role="alert">
          {erreur}
        </p>
      )}
      <Calculateur alternance={alternance} />
    </Card>
  )
}
