import { useEffect, useState } from 'react'
import { api } from '../../services/api'
import { dureeDepuis } from '../../utils/format'
import ChampNombre from './ChampNombre'
import Interrupteur from './Interrupteur'
import SectionParametres from './SectionParametres'
import '../../styles/BoiteSection.css'

const RAFRAICHISSEMENT_MS = 30_000

function lireEtat(boite) {
  if (boite?.erreur) return { ton: 'erreur', texte: `Erreur : ${boite.erreur}` }
  if (!boite?.active) return { ton: 'inactive', texte: 'Inactive' }
  if (!boite.derniere_verif) return { ton: 'ok', texte: 'Active, pas encore vérifiée' }
  const duree = dureeDepuis(boite.derniere_verif)
  return { ton: 'ok', texte: duree ? `Vérifiée il y a ${duree}` : 'Active' }
}

export default function BoiteSection({ parametres, etat, sauver }) {
  const [boite, setBoite] = useState(null)

  useEffect(() => {
    const controle = new AbortController()
    const charger = async () => {
      try {
        const activite = await api.fetchActivite(controle.signal)
        setBoite(activite?.services?.boite ?? activite?.boite ?? null)
      } catch {
        setBoite(null)
      }
    }
    charger()
    const minuteur = setInterval(() => {
      if (!document.hidden) charger()
    }, RAFRAICHISSEMENT_MS)
    return () => {
      clearInterval(minuteur)
      controle.abort()
    }
  }, [])

  const statut = lireEtat(boite)

  return (
    <SectionParametres
      id="boite"
      titre="Boîte mail"
      icone="mail"
      description="L’app repère les réponses à tes candidatures."
      etat={etat}
    >
      <Interrupteur
        actif={parametres.boite_active}
        onChange={(valeur) => sauver('boite', { boite_active: valeur }).catch(() => {})}
        aria-describedby="boite-aide"
      >
        Lire mes réponses dans Gmail
      </Interrupteur>
      <p id="boite-aide" className="texte-secondaire">
        Lecture seule : rien n’est envoyé, modifié ni supprimé dans ta boîte.
      </p>
      <ChampNombre
        label="Vérifier la boîte toutes les (minutes)"
        valeur={parametres.boite_intervalle_min}
        min={5}
        max={120}
        onSave={(valeur) => sauver('boite', { boite_intervalle_min: valeur }).catch(() => {})}
      />
      <p className={`boite__statut boite__statut--${statut.ton}`}>
        <span className="boite__point" aria-hidden="true" />
        <span>
          <span className="boite__statut-titre">État actuel : </span>
          {statut.texte}
        </span>
      </p>
    </SectionParametres>
  )
}
