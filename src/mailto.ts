export const CONTACT_EMAIL = 'melix.elec@gmail.com';

export interface QuoteFields {
  entreprise: string;
  contact: string;
  type: string;
  dimensions: string;
  quantite: string;
  modele: string;
  finition: string;
  utilisation: string;
  date: string;
  adresse: string;
  fichiers: string;
}

const LABELS: [keyof QuoteFields, string][] = [
  ['entreprise', 'Entreprise'],
  ['contact', 'Contact'],
  ['type', 'Type de pièce'],
  ['dimensions', 'Dimensions approximatives'],
  ['quantite', 'Quantité'],
  ['modele', 'Modèle 3D'],
  ['finition', 'Couleur et finition'],
  ['utilisation', 'Utilisation'],
  ['date', 'Date de livraison souhaitée'],
  ['adresse', 'Adresse de livraison'],
  ['fichiers', 'Fichiers ou visuels de référence'],
];

const MAX_MAILTO_LENGTH = 2000;
const TRUNCATION_SUFFIX = '… (à compléter)';

type CleanFields = Record<keyof QuoteFields, string>;
type FieldChars = Record<keyof QuoteFields, string[]>;

function cleanField(value: string): string {
  return value.replace(/\r\n|\r|\n/g, '\r\n').trim();
}

function cleanFields(f: QuoteFields): CleanFields {
  const fields = {} as CleanFields;
  for (const [key] of LABELS) {
    fields[key] = cleanField(f[key]);
  }
  return fields;
}

function bodyFromValues(fields: CleanFields): string {
  const lines = LABELS.map(([key, label]) => `${label} : ${fields[key] || '—'}`);
  return [
    'Bonjour,',
    '',
    'Voici ma demande de devis professionnel :',
    '',
    ...lines,
    '',
    'Merci de joindre à cet e-mail vos fichiers (STL, OBJ, images) avant l’envoi : ils ne sont pas transmis automatiquement.',
    '',
    'Cordialement,',
    fields.contact,
  ].join('\r\n');
}

function mailtoFromValues(fields: CleanFields): string {
  const subject = `Demande de devis professionnel${fields.entreprise ? ' – ' + fields.entreprise : ''}`;
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyFromValues(fields))}`;
}

function valueWithLimit(chars: string[], limit: number): string {
  if (limit >= chars.length) return chars.join('');
  let prefix = chars.slice(0, Math.max(0, limit)).join('');
  if (prefix.endsWith('\r') && chars[limit] === '\n') {
    prefix = prefix.slice(0, -1);
  }
  return prefix + TRUNCATION_SUFFIX;
}

export function buildQuoteBody(f: QuoteFields): string {
  return bodyFromValues(cleanFields(f));
}

export function buildMailto(f: QuoteFields): string {
  const clean = cleanFields(f);
  const chars = {} as FieldChars;
  let maxLength = 0;
  for (const [key] of LABELS) {
    chars[key] = Array.from(clean[key]);
    maxLength = Math.max(maxLength, chars[key].length);
  }

  const url = mailtoFromValues(clean);
  if (url.length <= MAX_MAILTO_LENGTH) return url;

  const buildWithLimit = (limit: number) => {
    const fields = {} as CleanFields;
    for (const [key] of LABELS) {
      fields[key] = valueWithLimit(chars[key], limit);
    }
    return mailtoFromValues(fields);
  };

  let low = 0;
  let high = maxLength;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (buildWithLimit(mid).length <= MAX_MAILTO_LENGTH) {
      low = mid;
    } else {
      high = mid - 1;
    }
  }
  return buildWithLimit(low);
}
