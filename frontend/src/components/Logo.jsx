import '../styles/Logo.css'

export default function Logo() {
  return (
    <svg className="logo" viewBox="0 0 34 34" aria-hidden="true" focusable="false">
      <rect className="logo__fond" width="34" height="34" rx="4" />
      <g className="logo__lettres" transform="rotate(180 17 17)">
        <circle cx="7" cy="8.5" r="2.8" />
        <rect x="4.5" y="13" width="5" height="15" />
        <rect x="12.5" y="13" width="5" height="15" />
        <path d="M17.5 17.8C18.4 15.4 20.7 13 24 13c4 0 5.5 2.7 5.5 6.8V28h-5v-7.2c0-1.9-.8-3.1-2.5-3.1-1.8 0-4.5 1.2-4.5 3.6z" />
      </g>
    </svg>
  )
}
