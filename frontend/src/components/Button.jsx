import Icon from './Icon'
import '../styles/Button.css'

export default function Button({
  variant = 'primary',
  small = false,
  danger = false,
  icon,
  href,
  externe = false,
  type = 'button',
  className = '',
  children,
  ...props
}) {
  const classes = [
    'button',
    `button--${variant}`,
    small && 'button--small',
    danger && 'button--danger',
    icon && !children && 'button--icon',
    className,
  ].filter(Boolean).join(' ')
  const contenu = (
    <>
      {icon && <Icon name={icon} size={children ? 'sm' : undefined} />}
      {children}
    </>
  )

  if (href) {
    const lienExterne = externe ? { target: '_blank', rel: 'noopener noreferrer' } : {}
    return (
      <a className={classes} href={href} {...lienExterne} {...props}>
        {contenu}
      </a>
    )
  }
  return (
    <button className={classes} type={type} {...props}>
      {contenu}
    </button>
  )
}
