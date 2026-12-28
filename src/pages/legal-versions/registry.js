import LegalVersion20251120 from './legal-2025-11-20.jsx'
import LegalVersion20261119 from './legal-2026-11-19.jsx'
import LegalVersion20261225 from './legal-2026-12-25.jsx'
import PrivacyVersion20251125 from './privacy-2025-11-25.jsx'
import PrivacyVersion20260903 from './privacy-2026-09-03.jsx'
import PrivacyVersion20260916 from './privacy-2026-09-16.jsx'
import PrivacyVersion20261024 from './privacy-2026-10-24.jsx'
import PrivacyVersion20261114 from './privacy-2026-11-14.jsx'
import PrivacyVersion20261116 from './privacy-2026-11-16.jsx'
import PrivacyVersion20261119 from './privacy-2026-11-19.jsx'
import PrivacyVersion20261129 from './privacy-2026-11-29.jsx'
import PrivacyVersion20261225 from './privacy-2026-12-25.jsx'
import PrivacyVersion20261228 from './privacy-2026-12-28.jsx'

// Maps a YYYY-MM-DD version date (as it appears in /legal/versions/:date and
// /privacy/versions/:date) to the frozen snapshot component for that date.
// Add an entry here whenever Legal.jsx or Privacy.jsx is revised — see the
// comment at the top of each snapshot file for the process.
export const legalVersions = {
  '2026-11-19': LegalVersion20261119,
  '2026-12-25': LegalVersion20261225,
  '2025-11-20': LegalVersion20251120,
}

export const privacyVersions = {
  '2025-11-25': PrivacyVersion20251125,
  '2026-09-03': PrivacyVersion20260903,
  '2026-09-16': PrivacyVersion20260916,
  '2026-10-24': PrivacyVersion20261024,
  '2026-11-14': PrivacyVersion20261114,
  '2026-11-16': PrivacyVersion20261116,
  '2026-11-19': PrivacyVersion20261119,
  '2026-11-29': PrivacyVersion20261129,
  '2026-12-25': PrivacyVersion20261225,
  '2026-12-28': PrivacyVersion20261228,
}
