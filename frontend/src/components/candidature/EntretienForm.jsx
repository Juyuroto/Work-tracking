import { useState } from 'react'
import { api } from '../../services/api'
import Button from '../Button'
import Dialog from '../Dialog'
import Field from '../Field'
import '../../styles/EntretiensPanel.css'

const DUREES = [30, 45, 60, 90]
export const TYPES = { visio: 'Visio', telephone: 'Téléphone', sur_place: 'Sur place' }

const deux = (n) => String(n).padStart(2, '0')

function decouper(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: '', heure: '' }
  return { date: `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`, heure: `${deux(d.getHours())}:${deux(d.getMinutes())}` }
}

export function isoLocal(date, heure) {
  const d = new Date(`${date}T${heure}`)
  const decalage = -d.getTimezoneOffset()
  const signe = decalage >= 0 ? '+' : '-'
  const abs = Math.abs(decalage)
  return `${date}T${heure}:00${signe}${deux(Math.floor(abs / 60))}:${deux(abs % 60)}`
}

export default function EntretienForm({ offreId, entretien, onFini, onClose }) {
  const [valeurs, setValeurs] = useState(() => ({
    ...decouper(entretien?.le),
    duree_min: entretien?.duree_min ?? 60,
    type: entretien?.type ?? 'visio',
    lien: entretien?.lien ?? '',
    lieu: entretien?.lieu ?? '',
    interlocuteur: entretien?.interlocuteur ?? '',
    notes: entretien?.notes ?? '',
  }))
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const maj = (cle) => (e) => setValeurs((v) => ({ ...v, [cle]: e.target.value }))

  const enregistrer = async (e) => {
    e.preventDefault()
    if (!valeurs.date || !valeurs.heure) return setErreur('Indique la date et l’heure.')
    const { date, heure, ...reste } = valeurs
    const donnees = {
      ...reste,
      duree_min: Number(reste.duree_min),
      le: isoLocal(date, heure),
      lien: reste.type === 'visio' ? reste.lien.trim() : '',
      lieu: reste.type === 'sur_place' ? reste.lieu.trim() : '',
    }
    setEnvoi(true)
    setErreur('')
    try {
      await (entretien ? api.updateEntretien(offreId, entretien.id, donnees) : api.createEntretien(offreId, donnees))
      onFini()
    } catch (err) {
      setErreur(err.message)
      setEnvoi(false)
    }
  }

  return (
    <Dialog
      title={entretien ? 'Modifier l’entretien' : 'Ajouter un entretien'}
      onClose={onClose}
      footer={
        <>
          <Button variant="tertiary" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" form="entretien-form" disabled={envoi}>
            Enregistrer
          </Button>
        </>
      }
    >
      <form id="entretien-form" className="entretien-form" onSubmit={enregistrer}>
        <div className="entretien-form__ligne">
          <Field label="Date" type="date" required value={valeurs.date} onChange={maj('date')} />
          <Field label="Heure" type="time" required value={valeurs.heure} onChange={maj('heure')} />
        </div>
        <div className="entretien-form__ligne">
          <Field as="select" label="Durée" value={valeurs.duree_min} onChange={maj('duree_min')}>
            {(DUREES.includes(Number(valeurs.duree_min)) ? DUREES : [...DUREES, Number(valeurs.duree_min)]).map((d) => (
              <option key={d} value={d}>
                {d} min
              </option>
            ))}
          </Field>
          <Field as="select" label="Type" value={valeurs.type} onChange={maj('type')}>
            {Object.entries(TYPES).map(([cle, nom]) => (
              <option key={cle} value={cle}>
                {nom}
              </option>
            ))}
          </Field>
        </div>
        {valeurs.type === 'visio' && <Field label="Lien de la visio" type="url" value={valeurs.lien} onChange={maj('lien')} />}
        {valeurs.type === 'sur_place' && <Field label="Lieu" value={valeurs.lieu} onChange={maj('lieu')} />}
        <Field label="Interlocuteur" value={valeurs.interlocuteur} onChange={maj('interlocuteur')} />
        <Field as="textarea" rows={3} label="Notes" value={valeurs.notes} onChange={maj('notes')} />
        {erreur && (
          <p className="entretien-form__erreur" role="alert">
            {erreur}
          </p>
        )}
      </form>
    </Dialog>
  )
}
