// Sign-in lives on the shared StudyStyle sign-in page, not in this app. Signed-out visitors are
// sent there with ?next=<this page>, and it sends them straight back (see apps/studystyle/src/redirect.js,
// which only accepts same-site paths). The page address keeps any invite code, so they land on it again.
// Signed in, the same page is the StudyStyle home screen that lists every app.
export const HOME = import.meta.env.VITE_STUDYSTYLE_SIGNIN_URL || '/signin/'

export function signInUrl() {
  const here = window.location.pathname + window.location.search + window.location.hash
  return HOME + '?next=' + encodeURIComponent(here)
}
