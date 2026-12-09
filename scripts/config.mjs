// Central configuration for the disputes portal build.
//
// Everything that is environment- or portal-specific lives here so the rest of
// the build code stays generic. Values can be overridden with environment
// variables (injected by Doppler in CI) without editing code.

const env = process.env;

/** Read an env var with a default. */
const str = (name, fallback) => (env[name] ?? '').trim() || fallback;
/** Read a boolean env var ("true"/"1"/"yes" => true). */
const bool = (name, fallback) => {
  const v = (env[name] ?? '').trim().toLowerCase();
  if (!v) return fallback;
  return v === 'true' || v === '1' || v === 'yes' || v === 'on';
};

export const config = {
  // --- Data source -----------------------------------------------------------
  // The list of matters is a JSON document stored as one Doppler secret and
  // injected into the environment by `doppler run`. See scripts/source.mjs for
  // the format. When absent, the build uses mock/disputes.sample.json.
  data: {
    secretName: str('DISPUTES_SECRET_NAME', 'DISPUTES_DATA'),
    get secretValue() {
      return (env[this.secretName] ?? '').trim();
    },
  },

  // --- Publication control (IMPORTANT: this is a PUBLIC website) --------------
  publish: {
    // Whether to publish each matter's free-text `description`. Defaults to
    // FALSE so internal working notes never reach the public page by accident.
    includeDescriptions: bool('PUBLISH_DESCRIPTIONS', false),

    // Whether to publish each matter's `amount` as a claimed/disputed sum.
    // Defaults to FALSE — money figures invite misreading as judgments owed.
    includeAmounts: bool('PUBLISH_AMOUNTS', false),

    // Public reference numbers are derived from each matter's `id`.
    referencePrefix: str('REFERENCE_PREFIX', 'MS'),
  },

  // --- Site metadata ---------------------------------------------------------
  site: {
    brand: str('SITE_BRAND', 'Matt Schober'),
    title: str('SITE_TITLE', 'Legal Disputes Portal'),
    domain: str('SITE_DOMAIN', 'disputes.matt-schober.com'),
    tagline: str(
      'SITE_TAGLINE',
      'A public record of legal matters and disputes, maintained for transparency.'
    ),
    contactEmail: str('SITE_CONTACT_EMAIL', 'legal@matt-schober.com'),
  },
};

// Status labels that are deliberately NOT shown verbatim (matched without
// regard to case). "Closed Won"/"Closed Lost" are sales-funnel words; on a
// public legal record they read as a claim about the outcome, so both surface
// as a neutral "Closed".
export const STATUS_LABEL_OVERRIDES = {
  'closed won': 'Closed',
  'closed lost': 'Closed',
};

// Map a free-text status label to a semantic state used for badge styling, so
// new or renamed statuses keep working without code changes.
export function stateForStageLabel(label = '') {
  const l = label.toLowerCase();
  if (/closed|resolved|settled|dismissed|withdrawn|judgment/.test(l)) return 'closed';
  if (/hold|waiting|await|stayed|paused/.test(l)) return 'waiting';
  if (/court|review|progress|active|sent|filed|hearing/.test(l)) return 'active';
  return 'open';
}
