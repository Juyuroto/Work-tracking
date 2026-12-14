import Button from '../Button'

function dateCourte(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function Historique({ envois, peutRelancer, onRelance }) {
  return (
    <section className="envoi-panel__historique" aria-labelledby="envoi-panel-historique">
      <div className="envoi-panel__section-tete">
        <h3 id="envoi-panel-historique">Historique des envois</h3>
        {peutRelancer && (
          <Button variant="secondary" icon="envoyer" onClick={onRelance}>
            Préparer une relance
          </Button>
        )}
      </div>
      <ol className="envoi-panel__frise">
        {envois.map((e, i) => (
          <li key={`${e.le}-${i}`} className={`envoi-panel__etape${e.relance ? ' envoi-panel__etape--relance' : ''}`}>
            <div className="envoi-panel__etape-tete">
              <time dateTime={e.le}>{dateCourte(e.le)}</time>
              <span className="envoi-panel__pastille">{e.relance ? 'Relance' : 'Premier envoi'}</span>
            </div>
            <p className="envoi-panel__etape-a">À {e.a}</p>
            <details className="envoi-panel__details">
              <summary>{e.objet || 'Voir le message'}</summary>
              <p className="envoi-panel__extrait">{e.corps}</p>
            </details>
          </li>
        ))}
      </ol>
    </section>
  )
}
