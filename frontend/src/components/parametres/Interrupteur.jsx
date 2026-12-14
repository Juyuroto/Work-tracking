import '../../styles/Interrupteur.css'

export default function Interrupteur({ actif, onChange, children, className = '', ...props }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      className={`interrupteur ${className}`.trim()}
      onClick={() => onChange(!actif)}
      {...props}
    >
      {children && <span className="interrupteur__libelle">{children}</span>}
      <span className="interrupteur__piste" aria-hidden="true" />
    </button>
  )
}
