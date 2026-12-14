import { useState } from 'react'
import Avatar from '../Avatar'
import '../../styles/Favicon.css'

export default function Favicon({ nom, url, inactif = false }) {
  const [echec, setEchec] = useState(false)
  const hote = url.split('/')[0]

  if (echec) return <Avatar nom={nom} forme="carre" />
  return (
    <span className={`favicon${inactif ? ' favicon--inactif' : ''}`}>
      <img
        className="favicon__image"
        src={`https://${hote}/favicon.ico`}
        alt=""
        width="24"
        height="24"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setEchec(true)}
      />
    </span>
  )
}
