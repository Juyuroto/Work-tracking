import { indexCouleur, initiales } from '../utils/format'
import '../styles/Avatar.css'

export default function Avatar({ nom, forme = 'rond', taille = 'md', className = '' }) {
  const classes = ['avatar', `avatar--${forme}`, `avatar--c${indexCouleur(nom)}`, taille !== 'md' && `avatar--${taille}`, className]
    .filter(Boolean)
    .join(' ')
  return (
    <span className={classes} aria-hidden="true">
      {initiales(nom)}
    </span>
  )
}
