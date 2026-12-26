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
type FieldLimits = Record<keyof QuoteFields, number>;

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

function valuesWithLimits(chars: FieldChars, limits: FieldLimits): CleanFields {
  const fields = {} as CleanFields;
  for (const [key] of LABELS) {
    fields[key] = valueWithLimit(chars[key], limits[key]);
  }
  return fields;
}

export function buildQuoteBody(f: QuoteFields): string {
  return bodyFromValues(cleanFields(f));
}

export function buildMailto(f: QuoteFields): string {
  const clean = cleanFields(f);
  const chars = {} as FieldChars;
  const limits = {} as FieldLimits;
  for (const [key] of LABELS) {
    chars[key] = Array.from(clean[key]);
    limits[key] = chars[key].length;
  }

  const buildWithLimits = () => mailtoFromValues(valuesWithLimits(chars, limits));
  let url = buildWithLimits();
  if (url.length <= MAX_MAILTO_LENGTH) return url;

  const shortened = new Set<keyof QuoteFields>();
  while (url.length > MAX_MAILTO_LENGTH) {
    let target: keyof QuoteFields | undefined;
    let longest = 0;
    for (const [key] of LABELS) {
      if (!shortened.has(key) && limits[key] > longest) {
        target = key;
        longest = limits[key];
      }
    }
    if (!target) return url;

    shortened.add(target);
    const previousLimit = limits[target];
    limits[target] = 0;
    const urlWithoutTarget = buildWithLimits();
    if (urlWithoutTarget.length <= MAX_MAILTO_LENGTH) {
      let low = 0;
      let high = previousLimit;
      while (low + 1 < high) {
        const mid = Math.floor((low + high) / 2);
        limits[target] = mid;
        if (buildWithLimits().length <= MAX_MAILTO_LENGTH) {
          low = mid;
        } else {
          high = mid;
        }
      }
      limits[target] = low;
      return buildWithLimits();
    }
    if (urlWithoutTarget.length < url.length) {
      url = urlWithoutTarget;
    } else {
      limits[target] = previousLimit;
    }
  }
  return url;
}
