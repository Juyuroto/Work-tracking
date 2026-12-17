import { dateCourte } from '../../utils/suivi'

const LARGEUR = 320
const HAUTEUR = 120
const HAUT = 18
const BAS = 22
const BARRE = 24

export default function GraphiqueSemaines({ semaines }) {
  const max = Math.max(1, ...semaines.map((s) => s.envoyees))
  const pas = LARGEUR / semaines.length
  const zone = HAUTEUR - HAUT - BAS
  return (
    <figure className="graphique-semaines">
      <svg
        className="graphique-semaines__svg"
        viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
        role="img"
        aria-labelledby="graphique-titre graphique-desc"
      >
        <title id="graphique-titre">Candidatures envoyées par semaine</title>
        <desc id="graphique-desc">Histogramme des {semaines.length} dernières semaines.</desc>
        <line className="graphique-semaines__axe" x1="0" x2={LARGEUR} y1={HAUTEUR - BAS} y2={HAUTEUR - BAS} />
        {semaines.map((s, i) => {
          const h = (s.envoyees / max) * zone
          const x = i * pas + (pas - BARRE) / 2
          const centre = i * pas + pas / 2
          return (
            <g key={s.debut}>
              <rect
                className="graphique-semaines__barre"
                x={x}
                y={HAUTEUR - BAS - h}
                width={BARRE}
                height={h}
                rx="2"
              />
              <text className="graphique-semaines__valeur" x={centre} y={HAUTEUR - BAS - h - 4} textAnchor="middle">
                {s.envoyees}
              </text>
              <text className="graphique-semaines__date" x={centre} y={HAUTEUR - 6} textAnchor="middle">
                {dateCourte(s.debut)}
              </text>
            </g>
          )
        })}
      </svg>
      <figcaption className="visually-hidden">
        <ul>
          {semaines.map((s) => (
            <li key={s.debut}>
              Semaine du {dateCourte(s.debut)} : {s.envoyees} candidature{s.envoyees > 1 ? 's' : ''} envoyée
              {s.envoyees > 1 ? 's' : ''}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}
