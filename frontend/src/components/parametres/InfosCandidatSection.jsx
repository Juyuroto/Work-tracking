import Field from '../Field'
import SectionParametres from './SectionParametres'
import useChampDiffere from './useChampDiffere'
import '../../styles/InfosCandidatSection.css'

const CHAMPS = [
  { cle: 'email', label: 'Adresse e-mail', type: 'email', autoComplete: 'email' },
  { cle: 'telephone', label: 'Téléphone', type: 'tel', autoComplete: 'tel' },
  { cle: 'adresse', label: 'Adresse', autoComplete: 'street-address' },
  { cle: 'code_postal', label: 'Code postal', autoComplete: 'postal-code' },
  { cle: 'ville', label: 'Ville', autoComplete: 'address-level2' },
  { cle: 'pays', label: 'Pays', autoComplete: 'country-name' },
  { cle: 'linkedin', label: 'Profil LinkedIn', type: 'url', autoComplete: 'url' },
  { cle: 'site', label: 'Site personnel ou portfolio', type: 'url', autoComplete: 'url' },
  { cle: 'disponibilite', label: 'Disponibilité' },
  { cle: 'duree', label: 'Durée souhaitée' },
  { cle: 'permis', label: 'Permis de conduire' },
  { cle: 'mobilite', label: 'Mobilité' },
  { cle: 'pretentions', label: 'Prétentions salariales' },
  { cle: 'autorisation_travail', label: 'Autorisation de travail' },
]

function ChampInfo({ cle, label, valeur, onSave, ...props }) {
  const [texte, changer] = useChampDiffere(valeur ?? '', (v) => onSave(cle, v))
  return <Field label={label} value={texte} onChange={(e) => changer(e.target.value)} {...props} />
}

export default function InfosCandidatSection({ parametres, etat, sauver }) {
  const infos = parametres.infos_candidat
  const enregistrer = (cle, valeur) => sauver('infos', { infos_candidat: { [cle]: valeur } }).catch(() => {})

  return (
    <SectionParametres
      id="infos"
      titre="Mes infos de candidature"
      icone="contacts"
      description="Claude s’en sert pour remplir les formulaires. Ton nom vient de ton profil, dans la page Candidature."
      etat={etat}
    >
      <div className="infos-candidat__grille">
        {CHAMPS.map(({ cle, ...champ }) => (
          <ChampInfo key={cle} cle={cle} valeur={infos[cle]} onSave={enregistrer} maxLength={200} {...champ} />
        ))}
      </div>
      <ChampInfo
        cle="autres"
        label="Autres infos utiles (Claude ne les invente jamais, il ne fait que les reprendre)"
        as="textarea"
        rows={5}
        maxLength={2000}
        valeur={infos.autres}
        onSave={enregistrer}
      />
    </SectionParametres>
  )
}
