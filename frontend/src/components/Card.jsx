import '../styles/Card.css'

export default function Card({ as: Tag = 'section', sansMarge = false, className = '', children, ...props }) {
  const classes = ['card', sansMarge && 'card--sans-marge', className].filter(Boolean).join(' ')
  return (
    <Tag className={classes} {...props}>
      {children}
    </Tag>
  )
}
