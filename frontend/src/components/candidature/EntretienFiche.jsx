import Button from '../Button'
import EtatTache from '../EtatTache'
import useTache from '../../utils/useTache'
import { api } from '../../services/api'
import '../../styles/EntretiensPanel.css'

function Section({ titre, children }) {
  return (
    <details className="entretien-fiche__section">
      <summary>{titre}</summary>
      {children}
    </details>
  )
}

function Liste({ items }) {
  return (
    <ul className="entretien-fiche__liste">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}

export default function EntretienFiche({ offreId, entretien, onFini }) {
  const { tache, active, erreur, lancer, annuler } = useTache('entretien', entretien.id, onFini)
  const fiche = entretien.fiche
  const preparer = () => lancer(() => api.preparerEntretien(offreId, entretien.id))

  return (
    <div className="entretien-fiche">
      <EtatTache tache={tache} erreur={erreur} onAnnuler={annuler} onReessayer={preparer} libelle="Claude prépare l'entretien…" />
      {fiche && (
        <div className="entretien-fiche__sections">
          {fiche.entreprise && (
            <Section titre="L'entreprise">
              <p>{fiche.entreprise}</p>
            </Section>
          )}
          {fiche.questions?.length > 0 && (
            <Section titre="Questions probables">
              <ul className="entretien-fiche__liste">
                {fiche.questions.map((q, i) => (
                  <li key={i}>
                    <strong>{q.question}</strong>
                    <span className="texte-secondaire entretien-fiche__piste">{q.piste}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {fiche.projets?.length > 0 && (
            <Section titre="Projets à raconter">
              <ul className="entretien-fiche__liste">
                {fiche.projets.map((p, i) => (
                  <li key={i}>
                    <strong>{p.projet}</strong>
                    <span className="texte-secondaire entretien-fiche__piste">{p.pourquoi}</span>
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {fiche.a_demander?.length > 0 && (
            <Section titre="À demander">
              <Liste items={fiche.a_demander} />
            </Section>
          )}
          {fiche.vigilance?.length > 0 && (
            <Section titre="À surveiller">
              <Liste items={fiche.vigilance} />
            </Section>
          )}
        </div>
      )}
      {!active && (
        <Button variant={fiche ? 'tertiary' : 'secondary'} small icon="etincelle" onClick={preparer}>
          {fiche ? 'Refaire la fiche' : 'Préparer avec Claude'}
        </Button>
      )}
    </div>
  )
}
