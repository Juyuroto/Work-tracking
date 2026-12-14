import '../styles/Icon.css'

const CHEMINS = {
  offres: <path d="M4 8h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9 8V5h6v3M3 13h18" />,
  contacts: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.3c2.2.7 3.5 2.6 3.5 5.7" />
    </>
  ),
  recherche: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l5 5" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  externe: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
  crayon: <path d="M4 20v-3.5L16 4.5a2.1 2.1 0 0 1 3 3L7.5 20zM14 6.5l3.5 3.5" />,
  poubelle: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />,
  signet: <path d="M6 3h12v18l-6-4-6 4z" />,
  croix: <path d="M6 6l12 12M18 6L6 18" />,
  mail: <path d="M3 6h18v12H3zM3 7l9 6 9-6" />,
  telephone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z" />,
  eclair: <path d="M13 3L5 13h6l-1 8 8-10h-6z" />,
}

export default function Icon({ name, size, className = '' }) {
  const classes = ['icon', size === 'sm' && 'icon--sm', className].filter(Boolean).join(' ')
  return (
    <svg className={classes} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {CHEMINS[name]}
    </svg>
  )
}
