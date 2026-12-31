// The letter that opens when a hidden memory is found. Close it with the X.
// A memory's `highlight` phrase, if it appears in a line, is shown highlighted.
function highlight(line, phrase) {
  if (!phrase || !line.includes(phrase)) return line
  const [before, after] = line.split(phrase)
  return <>{before}<mark className="letter-hl">{phrase}</mark>{after}</>
}

export default function Letter({ memory, onClose }) {
  if (!memory) return null
  const date = new Date(memory.date + 'T00:00:00').toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric',
  })
  return (
    <div className="letter-backdrop" onClick={onClose}>
      <article className="letter" onClick={(e) => e.stopPropagation()} aria-label={memory.title}>
        <button type="button" className="letter-close" onClick={onClose} aria-label="Close letter">×</button>
        <div className="letter-date">{memory.dateText ?? date}</div>
        <h3>{memory.title}</h3>
        <figure className="letter-photo">
          <img src={memory.img} alt="" />
        </figure>
        {memory.letter.map((line, i) => <p key={i}>{highlight(line, memory.highlight)}</p>)}
      </article>
    </div>
  )
}
