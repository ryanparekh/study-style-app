import { useEffect, useState } from 'react'
import './logo.css'

// Employer logo. Falls back to a neutral tile with the first letter when there is no logo or it fails to load.
export default function FirmLogo({ name, url, className = '' }) {
  const [bad, setBad] = useState(false)
  useEffect(() => { setBad(false) }, [url])
  const letter = (name || '?').trim().charAt(0).toUpperCase()
  return (
    <span className={'fl ' + className} aria-hidden="true">
      {url && !bad
        ? <img src={url} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} />
        : <span className="fl-l">{letter}</span>}
    </span>
  )
}
