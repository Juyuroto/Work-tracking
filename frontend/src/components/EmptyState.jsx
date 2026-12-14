import Icon from './Icon'
import '../styles/EmptyState.css'

export default function EmptyState({ icon, title, children, action }) {
  return (
    <div className="empty-state">
      {icon && (
        <span className="empty-state__icon">
          <Icon name={icon} />
        </span>
      )}
      <h2>{title}</h2>
      {children && <p className="empty-state__text">{children}</p>}
      {action && <div className="empty-state__action">{action}</div>}
    </div>
  )
}
