import ChampDate from './ChampDate'
import ChampNombre from './ChampNombre'
import ModeleMail from './ModeleMail'
import SectionParametres from './SectionParametres'
import '../../styles/CandidatureSection.css'

const MODELES = [
  { cle: 'mail_objet', label: 'Objet du mail', ligneUnique: true },
  { cle: 'mail_corps', label: 'Message' },
  { cle: 'mail_relance', label: 'Message de relance' },
]

export default function CandidatureSection({ parametres, etat, sauver }) {
  const enregistrer = (cle) => (valeur) => sauver('candidature', { [cle]: valeur }).catch(() => {})

  return (
    <SectionParametres
      id="candidature"
      titre="Candidature et relances"
      icone="envoyer"
      description="Quand relancer, et le texte des mails envoyés."
      etat={etat}
    >
      <div className="candidature__nombres">
        <ChampNombre
          label="Proposer une relance après N jours sans réponse"
          valeur={parametres.relance_jours}
          min={1}
          max={60}
          onSave={enregistrer('relance_jours')}
        />
        <ChampNombre
          label="Nombre maximum de relances"
          valeur={parametres.relances_max}
          min={0}
          max={5}
          onSave={enregistrer('relances_max')}
        />
        <ChampNombre
          label="Objectif par semaine"
          hint="Nombre de candidatures à envoyer chaque semaine."
          valeur={parametres.objectif_semaine}
          min={0}
          max={50}
          onSave={enregistrer('objectif_semaine')}
        />
        <ChampDate
          label="Début visé"
          hint="Date de début de stage ou d’alternance souhaitée."
          valeur={parametres.debut_vise ?? ''}
          onSave={enregistrer('debut_vise')}
        />
      </div>
      <div className="candidature__modeles">
        <h3>Modèles de mail</h3>
        <p className="texte-secondaire">
          Clique sur un repère pour l’insérer à l’endroit du curseur. L’aperçu utilise un exemple.
        </p>
        {MODELES.map(({ cle, label, ligneUnique }) => (
          <ModeleMail
            key={cle}
            label={label}
            ligneUnique={ligneUnique}
            valeur={parametres[cle]}
            defaut={parametres.defauts[cle]}
            onSave={enregistrer(cle)}
          />
        ))}
      </div>
    </SectionParametres>
  )
}
