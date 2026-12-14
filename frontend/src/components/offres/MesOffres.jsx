import Card from '../Card'
import { LIBELLES_STATUT } from '../../utils/format'
import '../../styles/MesOffres.css'

export default function MesOffres({ offres, onChoisir }) {
  const compte = (statut) => offres?.filter((o) => o.statut === statut).length ?? 0
  return (
    <Card sansMarge className="mes-offres">
      <h2 className="mes-offres__titre">Mes offres</h2>
      <ul className="liste-reset">
        {Object.entries(LIBELLES_STATUT).map(([statut, libelle]) => (
          <li key={statut}>
            <button type="button" className="mes-offres__ligne" onClick={() => onChoisir(statut)}>
              <span>{libelle}</span>
              <span className="mes-offres__nombre">{compte(statut)}</span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  )
}
