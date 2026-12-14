import { useEffect, useRef, useState } from 'react'
import Avatar from '../Avatar'
import Button from '../Button'
import ConfirmDialog from '../ConfirmDialog'
import Field from '../Field'
import { LIBELLES_STATUT, dateRelative, libelleTeletravail, libelleType } from '../../utils/format'
import '../../styles/OffreDetail.css'

export default function OffreDetail({ offre, enDialog, onStatut, onNotes, onSupprimer }) {
  const [notes, setNotes] = useState(offre.notes)
  const [confirmer, setConfirmer] = useState(false)

  const [erreurNotes, setErreurNotes] = useState('')
  const courant = useRef({})
  const supprime = useRef(false)

  useEffect(() => {
    courant.current = { notes, original: offre.notes, onNotes }
  })

  useEffect(
    () => () => {
      const { notes: texte, original, onNotes: enregistrer } = courant.current
      if (!supprime.current && texte !== original) enregistrer(texte)
    },
    [],
  )

  const enregistrerNotes = async () => {
    if (notes === offre.notes) return
    setErreurNotes('')
    if (!(await onNotes(notes))) setErreurNotes("Les notes n'ont pas été enregistrées.")
  }

  const confirmerSuppression = () => {
    supprime.current = true
    setConfirmer(false)
    onSupprimer()
  }

  const lienValide = /^https?:\/\//i.test(offre.url)

  const meta = [offre.lieu, libelleType(offre.type), offre.teletravail && libelleTeletravail(offre.teletravail)]
    .filter(Boolean)
    .join(' · ')
  const dates = [
    offre.publiee_le && `Publiée ${dateRelative(offre.publiee_le)}`,
    `Trouvée ${dateRelative(offre.trouvee_le)}`,
    offre.source && `Source : ${offre.source}`,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <article className="offre-detail">
      <header className="offre-detail__entete">
        <Avatar nom={offre.entreprise} forme="carre" taille="lg" />
        <div>
          {enDialog ? (
            <p className="offre-detail__titre">{offre.entreprise}</p>
          ) : (
            <>
              <h2 className="offre-detail__titre">{offre.titre}</h2>
              <p>{offre.entreprise}</p>
            </>
          )}
          <p className="texte-secondaire">{meta}</p>
          <p className="texte-secondaire">{dates}</p>
        </div>
      </header>

      <div className="offre-detail__actions">
        {lienValide && (
          <Button href={offre.url} externe icon="externe">
            Voir l'annonce
          </Button>
        )}
        <Button href={`#/candidature/${offre.id}`} icon="lettre">
          Préparer ma candidature
        </Button>
        <Field
          as="select"
          label="Statut"
          className="offre-detail__statut"
          value={offre.statut}
          onChange={(e) => onStatut(e.target.value)}
        >
          {Object.entries(LIBELLES_STATUT).map(([valeur, libelle]) => (
            <option key={valeur} value={valeur}>
              {libelle}
            </option>
          ))}
        </Field>
      </div>

      <section aria-labelledby={`description-${offre.id}`}>
        <h3 id={`description-${offre.id}`}>Description</h3>
        {offre.description ? (
          <p className="offre-detail__description">{offre.description}</p>
        ) : (
          <p className="texte-secondaire">Aucune description.</p>
        )}
      </section>

      <section className="offre-detail__notes">
        <Field
          as="textarea"
          label="Mes notes"
          value={notes}
          maxLength={5000}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={enregistrerNotes}
        />
        {erreurNotes && (
          <p className="field__error" role="alert">
            {erreurNotes}
          </p>
        )}
        <Button variant="secondary" small disabled={notes === offre.notes} onClick={enregistrerNotes}>
          Enregistrer les notes
        </Button>
      </section>

      <Button variant="tertiary" danger icon="poubelle" onClick={() => setConfirmer(true)}>
        Supprimer
      </Button>
      {confirmer && (
        <ConfirmDialog
          title="Supprimer l'offre ?"
          text={`« ${offre.titre} » sera définitivement supprimée.`}
          onConfirm={confirmerSuppression}
          onCancel={() => setConfirmer(false)}
        />
      )}
    </article>
  )
}
