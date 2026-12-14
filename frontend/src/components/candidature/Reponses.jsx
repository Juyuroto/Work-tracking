import Button from '../Button'
import Icon from '../Icon'

function dateCourte(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
}

export default function Reponses({ reponses, occupe, onVues }) {
  const nonLues = reponses.filter((r) => !r.vue).length
  const triees = [...reponses].sort((x, y) => new Date(y.le) - new Date(x.le))

  return (
    <section className="envoi-panel__reponses" aria-labelledby="envoi-panel-reponses">
      <div className="envoi-panel__section-tete">
        <h3 id="envoi-panel-reponses">
          <Icon name="mail" size="sm" />
          Réponses reçues ({reponses.length})
        </h3>
        {nonLues > 0 && (
          <Button variant="secondary" icon="coche" onClick={onVues} disabled={occupe}>
            Marquer comme lu
          </Button>
        )}
      </div>
      <ul className="envoi-panel__liste">
        {triees.map((r, i) => (
          <li key={`${r.le}-${i}`} className={`envoi-panel__reponse${r.vue ? '' : ' envoi-panel__reponse--nouvelle'}`}>
            <div className="envoi-panel__reponse-tete">
              <span className="envoi-panel__reponse-de">{r.de}</span>
              {!r.vue && <span className="envoi-panel__pastille envoi-panel__pastille--nouveau">Nouveau</span>}
              {r.automatique && <span className="envoi-panel__pastille">Réponse automatique</span>}
            </div>
            <p className="envoi-panel__reponse-meta">
              <time dateTime={r.le}>{dateCourte(r.le)}</time> · {r.objet}
            </p>
            {r.extrait && <p className="envoi-panel__extrait">{r.extrait}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
