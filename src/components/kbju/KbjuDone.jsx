export default function KbjuDone({ title, text }) {
  return (
    <div className="kbju-done" role="status">
      <p className="kbju-done__title">{title}</p>
      {text && <p className="kbju-done__text">{text}</p>}
    </div>
  )
}
