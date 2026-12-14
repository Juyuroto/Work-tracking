import Button from '../Button'
import Card from '../Card'
import '../../styles/ReseauCard.css'

export default function ReseauCard({ total, entreprises, selection, onSelection, onAjouter }) {
  return (
    <Card className="reseau-card" aria-labelledby="reseau-titre">
      <h2 id="reseau-titre" className="reseau-card__titre">Mon réseau</h2>
      <dl className="reseau-card__chiffres">
        <div className="reseau-card__chiffre">
          <dt className="texte-secondaire">Contacts</dt>
          <dd className="reseau-card__valeur">{total}</dd>
        </div>
        <div className="reseau-card__chiffre">
          <dt className="texte-secondaire">Entreprises</dt>
          <dd className="reseau-card__valeur">{entreprises.length}</dd>
        </div>
      </dl>
      {entreprises.length > 0 && (
        <ul className="liste-reset reseau-card__liste" aria-label="Filtrer par entreprise">
          <li>
            <button
              type="button"
              className="reseau-card__entreprise"
              aria-pressed={selection === null}
              onClick={() => onSelection(null)}
            >
              <span>Toutes</span>
              <span className="reseau-card__nombre">{total}</span>
            </button>
          </li>
          {entreprises.map(({ nom, nombre }) => (
            <li key={nom}>
              <button
                type="button"
                className="reseau-card__entreprise"
                aria-pressed={selection === nom}
                onClick={() => onSelection(nom)}
              >
                <span className="reseau-card__nom">{nom}</span>
                <span className="reseau-card__nombre">{nombre}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button icon="plus" onClick={onAjouter}>
        Ajouter un contact
      </Button>
    </Card>
  )
}
