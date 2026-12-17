import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Button from '../components/Button'
import Card from '../components/Card'
import EmptyState from '../components/EmptyState'
import ContactCard from '../components/contacts/ContactCard'
import ContactDialog from '../components/contacts/ContactDialog'
import ARecontacterCard from '../components/contacts/ARecontacterCard'
import EvenementsCard from '../components/contacts/EvenementsCard'
import MessageDialog from '../components/contacts/MessageDialog'
import ReseauCard from '../components/contacts/ReseauCard'
import { api } from '../services/api'
import { ajouterJours, aRecontacter, aujourdhui, donneesContact, offresDeEntreprise } from '../utils/reseau'
import '../styles/ContactsPage.css'

const normaliser = (texte) =>
  (texte ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const trier = (liste) => [...liste].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }))

export default function ContactsPage({ filtre = '' }) {
  const [contacts, setContacts] = useState([])
  const [offres, setOffres] = useState([])
  const [etat, setEtat] = useState('chargement')
  const [erreur, setErreur] = useState('')
  const [entreprise, setEntreprise] = useState(null)
  const [dialogue, setDialogue] = useState(null)
  const [message, setMessage] = useState('')
  const titreRef = useRef(null)

  const charger = useCallback((signal) => {
    setEtat('chargement')
    api
      .fetchContacts(signal)
      .then((liste) => {
        setContacts(liste)
        setEtat('pret')
      })
      .catch((err) => {
        if (err.name === 'AbortError') return
        setErreur(err.message)
        setEtat('erreur')
      })
  }, [])

  useEffect(() => {
    const controle = new AbortController()
    charger(controle.signal)
    return () => controle.abort()
  }, [charger])

  useEffect(() => {
    const controle = new AbortController()
    api
      .fetchOffres(controle.signal)
      .then((liste) => setOffres(liste.filter((o) => o.statut !== 'ecartee')))
      .catch(() => {})
    return () => controle.abort()
  }, [])

  const entreprises = useMemo(() => {
    const comptes = new Map()
    for (const { entreprise: nom } of contacts) {
      if (nom) comptes.set(nom, (comptes.get(nom) ?? 0) + 1)
    }
    return [...comptes].map(([nom, nombre]) => ({ nom, nombre })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { sensitivity: 'base' }))
  }, [contacts])

  const selection = entreprises.some((e) => e.nom === entreprise) ? entreprise : null

  const visibles = useMemo(() => {
    const terme = normaliser(filtre.trim())
    return contacts.filter(
      (c) =>
        (selection === null || c.entreprise === selection) &&
        (!terme || [c.nom, c.entreprise, c.poste].some((v) => normaliser(v).includes(terme))),
    )
  }, [contacts, filtre, selection])

  const enregistre = (contact, edition) => {
    setContacts((liste) => trier(edition ? liste.map((c) => (c.id === contact.id ? contact : c)) : [...liste, contact]))
    setMessage(edition ? `${contact.nom} a été modifié.` : `${contact.nom} a été ajouté.`)
    setDialogue(null)
  }

  const supprime = (contact) => {
    setContacts((liste) => liste.filter((c) => c.id !== contact.id))
    setMessage(`${contact.nom} a été supprimé.`)
    setDialogue(null)
    requestAnimationFrame(() => titreRef.current?.focus())
  }

  const majSuivi = async (contact, modifs) => {
    try {
      const maj = await api.updateContact(contact.id, donneesContact(contact, modifs))
      setContacts((liste) => liste.map((c) => (c.id === maj.id ? maj : c)))
    } catch (err) {
      setMessage(err.message)
    }
  }

  const fait = (c) => majSuivi(c, { dernier_echange_le: aujourdhui(), relance_le: null })
  const plusTard = (c) => majSuivi(c, { relance_le: ajouterJours(aujourdhui(), 7) })
  const recharger = useCallback(() => {
    api.fetchContacts().then(setContacts).catch(() => {})
  }, [])
  const aRelancer = useMemo(() => aRecontacter(contacts, aujourdhui()), [contacts])
  const contactMessage = dialogue?.messageId ? contacts.find((c) => c.id === dialogue.messageId) : null

  const ajouter = () => setDialogue({ contact: null })

  let centre
  if (etat === 'chargement') {
    centre = <p className="contacts-page__statut texte-secondaire">Chargement des contacts…</p>
  } else if (etat === 'erreur') {
    centre = (
      <Card className="contacts-page__erreur" role="alert">
        <p>{erreur}</p>
        <Button variant="secondary" onClick={() => charger()}>
          Réessayer
        </Button>
      </Card>
    )
  } else if (!contacts.length) {
    centre = (
      <Card>
        <EmptyState
          icon="contacts"
          title="Aucun contact pour l'instant."
          action={<Button icon="plus" onClick={ajouter}>Ajouter un contact</Button>}
        />
      </Card>
    )
  } else if (!visibles.length) {
    centre = (
      <Card>
        <EmptyState icon="recherche" title="Aucun résultat.">
          Aucun contact ne correspond à votre recherche.
        </EmptyState>
      </Card>
    )
  } else {
    centre = (
      <ul className="liste-reset contacts-page__grille" aria-label="Contacts">
        {visibles.map((contact) => (
          <ContactCard
            key={contact.id}
            contact={contact}
            offres={offresDeEntreprise(contact.entreprise, offres)}
            onModifier={(c) => setDialogue({ contact: c })}
            onEcrire={(c) => setDialogue({ messageId: c.id })}
          />
        ))}
      </ul>
    )
  }

  return (
    <div className="contacts-page">
      <h1 ref={titreRef} tabIndex={-1} className="visually-hidden">
        Contacts
      </h1>
      <p className="visually-hidden" role="status" aria-live="polite">
        {message}
      </p>
      <div className="contacts-page__centre">{centre}</div>
      <aside className="contacts-page__reseau" aria-label="Mon réseau">
        <ReseauCard
          total={contacts.length}
          entreprises={entreprises}
          selection={selection}
          onSelection={setEntreprise}
          onAjouter={ajouter}
        />
        <ARecontacterCard
          contacts={aRelancer}
          onEcrire={(c) => setDialogue({ messageId: c.id })}
          onFait={fait}
          onPlusTard={plusTard}
        />
        <EvenementsCard />
      </aside>
      {contactMessage && (
        <MessageDialog contact={contactMessage} offres={offres} onClose={() => setDialogue(null)} onFini={recharger} />
      )}
      {dialogue?.contact !== undefined && (
        <ContactDialog
          contact={dialogue.contact}
          onClose={() => setDialogue(null)}
          onSaved={enregistre}
          onDeleted={supprime}
        />
      )}
    </div>
  )
}
