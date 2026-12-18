import { useState } from 'react'
import ChampTelephone from '../ChampTelephone'
import ChampUnite from '../ChampUnite'
import ChampChoix from '../ChampChoix'
import Field from '../Field'
import SectionParametres from './SectionParametres'
import useChampDiffere from './useChampDiffere'
import {
  OPTIONS_AUTORISATION,
  OPTIONS_CIVILITE,
  OPTIONS_DISPONIBILITE,
  OPTIONS_HANDICAP,
  OPTIONS_MOBILITE,
  OPTIONS_NIVEAU_ETUDES,
  OPTIONS_PERMIS,
  chiffres,
  dateValide,
  ecrireDisponibilite,
  ecrireDuree,
  ecrirePretentions,
  lireCodePostal,
  lireDisponibilite,
  lireDuree,
  lirePretentions,
  lireTelephone,
  normaliserDuree,
  normaliserPretentions,
} from '../../utils/infosCandidat'
import '../../styles/InfosCandidatSection.css'

const PAYS = ['France', 'Belgique', 'Suisse', 'Luxembourg', 'Canada', 'Allemagne', 'Espagne', 'Italie', 'Portugal', 'Royaume-Uni', 'Irlande', 'Pays-Bas', 'États-Unis', 'Maroc', 'Tunisie', 'Algérie']

const indiceActuelle = (inconnue, texte) => (inconnue && texte === '' ? `Valeur actuelle : ${inconnue}. Saisis une valeur pour la remplacer.` : undefined)

function ChampInfo({ cle, label, valeur, onSave, nettoyer = (v) => v, lire = (v) => ({ valeur: v ?? '', inconnue: '' }), ...props }) {
  const lu = lire(valeur)
  const [texte, changer] = useChampDiffere(lu.valeur, (v) => onSave(cle, v))
  return <Field label={label} value={texte} hint={indiceActuelle(lu.inconnue, texte)} onChange={(e) => changer(nettoyer(e.target.value))} {...props} />
}

function ChampTel({ valeur, onSave }) {
  const lu = lireTelephone(valeur)
  const [texte, changer] = useChampDiffere(lu.valeur, (v) => onSave('telephone', v))
  return <ChampTelephone label="Téléphone" value={texte} hint={indiceActuelle(lu.inconnue, texte)} onChange={changer} />
}

function ChampFormate({ cle, valeur, lire, ecrire, normaliser, onSave, ...props }) {
  const lu = lire(valeur)
  const [texte, changer] = useChampDiffere(lu.valeur, (v) => onSave(cle, ecrire(v)))
  return <ChampUnite value={texte} inconnue={lu.inconnue} onChange={(v) => changer(normaliser(v))} {...props} />
}

function ChoixInfo({ cle, valeur, onSave, ...props }) {
  return <ChampChoix valeur={valeur} onChange={(v) => onSave(cle, v)} {...props} />
}

function ChampDate({ date, onSave, label, ...props }) {
  const [saisie, setSaisie] = useState(date)

  const changer = (e) => {
    setSaisie(e.target.value)
    if (dateValide(e.target.value)) onSave(e.target.value)
  }

  const quitter = () => {
    if (saisie === '' && date) onSave('')
    else if (!dateValide(saisie)) setSaisie(date)
  }

  return <Field label={label} type="date" value={saisie} onChange={changer} onBlur={quitter} {...props} />
}

function ChampDisponibilite({ valeur, onSave }) {
  const { option, date, inconnue } = lireDisponibilite(valeur)
  const enregistrer = (v) => onSave('disponibilite', v)
  return (
    <div className="infos-candidat__groupe">
      <ChampChoix
        label="Disponibilité"
        options={OPTIONS_DISPONIBILITE}
        valeur={inconnue || option}
        onChange={(v) => enregistrer(ecrireDisponibilite(v))}
      />
      {option === 'Disponible' && <ChampDate label="À partir du (facultatif)" date={date} onSave={(v) => enregistrer(ecrireDisponibilite('Disponible', v))} />}
    </div>
  )
}

export default function InfosCandidatSection({ parametres, etat, sauver }) {
  const infos = parametres.infos_candidat
  const enregistrer = (cle, valeur) => sauver('infos', { infos_candidat: { [cle]: valeur } }).catch(() => {})
  const commun = (cle) => ({ cle, valeur: infos[cle], onSave: enregistrer, maxLength: 200 })

  return (
    <SectionParametres
      id="infos"
      titre="Mes infos de candidature"
      icone="contacts"
      description="Claude s’en sert pour remplir les formulaires. Tes dates de stage (disponibilité et durée) sont aussi reprises dans la lettre, le mail et le CV adapté. Ton nom vient de ton profil, dans la page Candidature."
      etat={etat}
    >
      <div className="infos-candidat__grille">
        <ChoixInfo cle="civilite" label="Civilité" options={OPTIONS_CIVILITE} valeur={infos.civilite} onSave={enregistrer} />
        <ChampDate
          label="Date de naissance"
          date={infos.date_naissance ?? ''}
          onSave={(v) => enregistrer('date_naissance', v)}
          min="1900-01-01"
          max={new Date().toLocaleDateString('sv-SE')}
          autoComplete="bday"
        />
        <ChampInfo {...commun('nationalite')} label="Nationalité" autoComplete="country-name" placeholder="Française" />
        <ChampInfo {...commun('email')} label="Adresse e-mail" type="email" autoComplete="email" />
        <ChampTel valeur={infos.telephone} onSave={enregistrer} />
        <ChampInfo {...commun('adresse')} label="Adresse" autoComplete="street-address" />
        <ChampInfo
          {...commun('code_postal')}
          label="Code postal"
          autoComplete="postal-code"
          inputMode="numeric"
          pattern="[0-9]{5}"
          maxLength={5}
          lire={lireCodePostal}
          nettoyer={(v) => chiffres(v, 5)}
        />
        <ChampInfo {...commun('ville')} label="Ville" autoComplete="address-level2" />
        <ChampInfo {...commun('pays')} label="Pays" autoComplete="country-name" list="infos-candidat-pays" />
        <ChampInfo {...commun('linkedin')} label="Profil LinkedIn" type="url" autoComplete="url" />
        <ChampInfo {...commun('site')} label="Site personnel ou portfolio" type="url" autoComplete="url" />
        <ChampDisponibilite valeur={infos.disponibilite} onSave={enregistrer} />
        <ChampInfo {...commun('preavis')} label="Préavis" placeholder="Aucun (étudiant)" />
        <ChampFormate
          cle="duree"
          valeur={infos.duree}
          onSave={enregistrer}
          lire={lireDuree}
          ecrire={ecrireDuree}
          normaliser={normaliserDuree}
          label="Durée souhaitée"
          unite="mois"
          hint="Entre 1 et 36 mois. Avec la date de disponibilité, donne la période écrite dans ta lettre."
          placeholder="6"
        />
        <ChoixInfo cle="permis" label="Permis de conduire" options={OPTIONS_PERMIS} valeur={infos.permis} onSave={enregistrer} />
        <ChoixInfo cle="mobilite" label="Mobilité" options={OPTIONS_MOBILITE} valeur={infos.mobilite} onSave={enregistrer} />
        <ChampFormate
          cle="pretentions"
          valeur={infos.pretentions}
          onSave={enregistrer}
          lire={lirePretentions}
          ecrire={ecrirePretentions}
          normaliser={normaliserPretentions}
          label="Prétentions salariales"
          unite="€ brut / mois"
          placeholder="1200"
        />
        <ChoixInfo cle="niveau_etudes" label="Niveau d’études" options={OPTIONS_NIVEAU_ETUDES} valeur={infos.niveau_etudes} onSave={enregistrer} />
        <ChampInfo {...commun('ecole')} label="École" />
        <ChampInfo {...commun('formation')} label="Diplôme préparé" />
        <ChampInfo {...commun('fin_etudes')} label="Fin des études" placeholder="Juin 2027" />
        <ChampInfo {...commun('langues')} label="Langues" placeholder="Français (natif), Anglais (B2)" />
        <ChampInfo {...commun('experience')} label="Expérience" placeholder="Moins d’un an" />
        <ChoixInfo
          cle="autorisation_travail"
          label="Autorisé à travailler en France"
          options={OPTIONS_AUTORISATION}
          valeur={infos.autorisation_travail}
          onSave={enregistrer}
        />
        <ChoixInfo cle="handicap" label="Situation de handicap (RQTH)" options={OPTIONS_HANDICAP} valeur={infos.handicap} onSave={enregistrer} />
      </div>
      <datalist id="infos-candidat-pays">
        {PAYS.map((pays) => (
          <option key={pays} value={pays} />
        ))}
      </datalist>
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
