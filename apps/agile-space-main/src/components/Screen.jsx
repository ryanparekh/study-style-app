import { StudyStyleMark } from './icons.jsx'
import { HOME } from '../lib/signin.js'

// A full page with one card on it: used before a project is open.
export default function Screen({ title, children }) {
  return (
    <main className="ag-msg">
      <div className="ag-msg-in">
        <a className="ag-home" href={HOME} aria-label="StudyStyle: all your apps"><StudyStyleMark />StudyStyle</a>
        <div className="ag-msg-card"><h1>{title}</h1>{children}</div>
      </div>
    </main>
  )
}
