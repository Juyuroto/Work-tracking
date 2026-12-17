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
  lettre: <path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7" />,
  envoyer: <path d="M21 3L3 10.5l7 3 3 7zM10 13.5L21 3" />,
  etincelle: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />,
  televerser: <path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />,
  coche: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  reglages: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2.5l1.6 2.4 2.8-.6.9 2.7 2.7.9-.6 2.8L21.5 12l-2.4 1.6.6 2.8-2.7.9-.9 2.7-2.8-.6L12 21.5l-1.6-2.4-2.8.6-.9-2.7-2.7-.9.6-2.8L2.5 12l2.4-1.6-.6-2.8 2.7-.9.9-2.7 2.8.6z" />
    </>
  ),
  entreprise: <path d="M4 21V4h10v17M14 9h6v12M2.5 21h19M7.5 8h3M7.5 12h3M7.5 16h3" />,
  calendrier: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  bouclier: <path d="M12 3l7.5 3v5.5c0 4.5-3 8-7.5 9.5-4.5-1.5-7.5-5-7.5-9.5V6zM8.5 12l2.5 2.5 4.5-5" />,
  etoile: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z" />,
  lien: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  copier: <path d="M9 9h11v11H9zM5 15V4h11" />,
  graphique: <path d="M4 20h16M7 17v-5M12 17V6M17 17v-8" />,
  horloge: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  telecharger: <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4" />,
  visio: <path d="M3 7h12v10H3zM15 11l6-3.5v9L15 13" />,
  lieu: (
    <>
      <path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </>
  ),
  pdf: <path d="M6 3h9l4 4v14H6zM15 3v4h4M8.5 17v-4h1.5a1.2 1.2 0 0 1 0 2.4H8.5" />,
}

export default function Icon({ name, size, className = '' }) {
  const classes = ['icon', size === 'sm' && 'icon--sm', className].filter(Boolean).join(' ')
  return (
    <svg className={classes} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {CHEMINS[name]}
    </svg>
  )
}
