import { useEffect, useState } from 'react'

// True on a narrow phone held upright, where the card shows one page at a time.
const QUERY = '(orientation: portrait) and (max-width: 900px)'

export default function usePortrait() {
  const [portrait, setPortrait] = useState(() => window.matchMedia(QUERY).matches)
  useEffect(() => {
    const mql = window.matchMedia(QUERY)
    const update = () => setPortrait(mql.matches)
    mql.addEventListener('change', update)
    return () => mql.removeEventListener('change', update)
  }, [])
  return portrait
}
