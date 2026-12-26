import { describe, expect, it } from 'vitest';
import { buildMailto, buildQuoteBody, type QuoteFields } from '../src/mailto';

const sample: QuoteFields = {
  entreprise: 'Décors Exemple & Cie',
  contact: 'Alex Test, alex@example.test',
  type: 'Mascotte',
  dimensions: '1,5 m de haut',
  quantite: '2',
  modele: 'À concevoir',
  finition: 'Blanc, prêt à peindre',
  utilisation: 'ERP',
  date: '12/01/2027',
  adresse: 'Chambéry 73000',
  fichiers: 'maquette.stl',
};

describe('buildMailto', () => {
  const url = buildMailto(sample);
  const query = new URLSearchParams(url.split('?')[1]);

  it('cible l’adresse de l’atelier', () => {
    expect(url.startsWith('mailto:melix.elec@gmail.com?')).toBe(true);
  });
  it('pré-remplit l’objet avec l’entreprise', () => {
    expect(query.get('subject')).toBe('Demande de devis professionnel – Décors Exemple & Cie');
  });
  it('pré-remplit tous les champs dans le corps', () => {
    const body = query.get('body')!;
    expect(body).toContain('Entreprise : Décors Exemple & Cie');
    expect(body).toContain('Dimensions approximatives : 1,5 m de haut');
    expect(body).toContain('Utilisation : ERP');
    expect(body).toContain('Adresse de livraison : Chambéry 73000');
  });
  it('invite à joindre les fichiers', () => {
    expect(query.get('body')).toContain('joindre');
  });
  it('encode les caractères réservés', () => {
    expect(url).not.toMatch(/ |&body=.*&.*Cie/);
  });
});

describe('buildQuoteBody', () => {
  it('remplace les champs vides par un tiret', () => {
    const empty = Object.fromEntries(Object.keys(sample).map((k) => [k, ''])) as unknown as QuoteFields;
    expect(buildQuoteBody(empty)).toContain('Quantité : —');
  });

  it('normalise tous les sauts de ligne d’un champ en CRLF', () => {
    const body = buildQuoteBody({ ...sample, fichiers: 'a\nb\r\nc\rd\r\r\ne' });
    expect(body).toContain('Fichiers ou visuels de référence : a\r\nb\r\nc\r\nd\r\n\r\ne');
    expect(body.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
  });

  it('ne raccourcit jamais les valeurs', () => {
    const body = buildQuoteBody({ ...sample, fichiers: 'x'.repeat(5000) });
    expect(body).toContain('x'.repeat(5000));
    expect(body).not.toContain('… (à compléter)');
  });
});

const ALL_LABELS = [
  'Entreprise',
  'Contact',
  'Type de pièce',
  'Dimensions approximatives',
  'Quantité',
  'Modèle 3D',
  'Couleur et finition',
  'Utilisation',
  'Date de livraison souhaitée',
  'Adresse de livraison',
  'Fichiers ou visuels de référence',
];

const ATTACH_SENTENCE =
  'Merci de joindre à cet e-mail vos fichiers (STL, OBJ, images) avant l’envoi : ils ne sont pas transmis automatiquement.';

describe('longueur et robustesse du lien mailto', () => {
  it('normalise les sauts de ligne dans le corps du lien', () => {
    const url = buildMailto({ ...sample, fichiers: 'a\nb\r\nc\rd' });
    const body = new URLSearchParams(url.split('?')[1]).get('body')!;
    expect(body).toContain('Fichiers ou visuels de référence : a\r\nb\r\nc\r\nd');
    expect(body.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/);
    expect(url).toContain('%0D%0A');
    expect(url).not.toMatch(/(?<!%0D)%0A/);
  });

  it('ne raccourcit rien quand le lien tient dans 2000 caractères', () => {
    const url = buildMailto(sample);
    expect(url.length).toBeLessThanOrEqual(2000);
    expect(new URLSearchParams(url.split('?')[1]).get('body')).toBe(buildQuoteBody(sample));
  });

  it('ne raccourcit que fichiers quand seul fichiers est très long', () => {
    const url = buildMailto({ ...sample, fichiers: 'x'.repeat(2000) });
    expect(url.length).toBeLessThanOrEqual(2000);
    expect(() => decodeURIComponent(url)).not.toThrow();
    const body = new URLSearchParams(url.split('?')[1]).get('body')!;

    for (const label of ALL_LABELS) expect(body).toContain(`${label} : `);
    for (const [key, value] of Object.entries(sample)) {
      if (key !== 'fichiers') expect(body).toContain(value);
    }
    expect(body).toContain(ATTACH_SENTENCE);
    expect(body).toContain('Cordialement,\r\nAlex Test, alex@example.test');

    const filesLine = body.split('\r\n').find((line) => line.startsWith('Fichiers ou visuels de référence : '))!;
    expect(filesLine.endsWith('… (à compléter)')).toBe(true);
  });

  it('raccourcit plusieurs champs très longs sans casser les textes fixes', () => {
    const long = 'é😀'.repeat(1000);
    const fields = Object.fromEntries(Object.keys(sample).map((k) => [k, long])) as unknown as QuoteFields;
    const url = buildMailto(fields);
    expect(url.length).toBeLessThanOrEqual(2000);
    expect(() => decodeURIComponent(url)).not.toThrow();
    const body = new URLSearchParams(url.split('?')[1]).get('body')!;

    for (const label of ALL_LABELS) {
      const line = body.split('\r\n').find((candidate) => candidate.startsWith(`${label} : `))!;
      expect(line.endsWith('… (à compléter)')).toBe(true);
    }
    expect(body).toContain(ATTACH_SENTENCE);
    expect(body).toContain('Cordialement,');
  });

  for (const key of Object.keys(sample) as (keyof QuoteFields)[]) {
    it(`reste sous 2000 caractères avec le champ ${key} très long`, () => {
      const url = buildMailto({ ...sample, [key]: 'x'.repeat(5000) });
      expect(url.length).toBeLessThanOrEqual(2000);
      expect(() => decodeURIComponent(url)).not.toThrow();
      const body = new URLSearchParams(url.split('?')[1]).get('body')!;

      for (const label of ALL_LABELS) expect(body).toContain(`${label} : `);
      expect(body).toContain(ATTACH_SENTENCE);
      expect(body).toContain('Cordialement,');
      expect(body).toContain('… (à compléter)');
    });
  }
});

const HEAVILY_ENCODED_CASES = [
  { name: '14 caractères CJK', value: '漢'.repeat(14) },
  { name: '12 emoji', value: '😀'.repeat(12) },
  { name: '5 emoji famille ZWJ', value: '👨‍👩‍👧‍👦'.repeat(5) },
  { name: '20 caractères CJK', value: '漢'.repeat(20) },
];

describe('valeurs courtes fortement encodées dans tous les champs', () => {
  for (const { name, value } of HEAVILY_ENCODED_CASES) {
    it(`${name} dans tous les champs restent sous 2000 caractères`, () => {
      const fields = Object.fromEntries(Object.keys(sample).map((k) => [k, value])) as unknown as QuoteFields;
      const url = buildMailto(fields);
      expect(url.length).toBeLessThanOrEqual(2000);
      expect(() => decodeURIComponent(url)).not.toThrow();

      const query = new URLSearchParams(url.split('?')[1]);
      const body = query.get('body')!;
      for (const label of ALL_LABELS) expect(body).toContain(`${label} : `);
      expect(query.get('subject')).toContain('Demande de devis professionnel');
      expect(body).toContain('Bonjour,');
      expect(body).toContain('Voici ma demande de devis professionnel :');
      expect(body).toContain(ATTACH_SENTENCE);
      expect(body).toContain('Cordialement,');
    });
  }
});

const FIELD_LABELS: Record<keyof QuoteFields, string> = {
  entreprise: 'Entreprise',
  contact: 'Contact',
  type: 'Type de pièce',
  dimensions: 'Dimensions approximatives',
  quantite: 'Quantité',
  modele: 'Modèle 3D',
  finition: 'Couleur et finition',
  utilisation: 'Utilisation',
  date: 'Date de livraison souhaitée',
  adresse: 'Adresse de livraison',
  fichiers: 'Fichiers ou visuels de référence',
};

describe('limite commune de raccourcissement', () => {
  it('partage la limite entre fichiers et adresse sans toucher aux champs courts', () => {
    const url = buildMailto({ ...sample, fichiers: 'f'.repeat(1400), adresse: 'a'.repeat(1300) });
    expect(url.length).toBeLessThanOrEqual(2000);
    const body = new URLSearchParams(url.split('?')[1]).get('body')!;
    const lineFor = (key: keyof QuoteFields) =>
      body.split('\r\n').find((line) => line.startsWith(`${FIELD_LABELS[key]} : `))!;

    expect(lineFor('fichiers')).toContain('f'.repeat(200));
    expect(lineFor('adresse')).toContain('a'.repeat(200));
    for (const [key, value] of Object.entries(sample) as [keyof QuoteFields, string][]) {
      if (key === 'fichiers' || key === 'adresse') continue;
      expect(lineFor(key)).toBe(`${FIELD_LABELS[key]} : ${value}`);
    }
  });

  it('garde au moins 700 caractères de fichiers quand seul fichiers est long', () => {
    const url = buildMailto({ ...sample, fichiers: 'x'.repeat(2000) });
    expect(url.length).toBeLessThanOrEqual(2000);
    const body = new URLSearchParams(url.split('?')[1]).get('body')!;
    const filesLine = body
      .split('\r\n')
      .find((line) => line.startsWith(`${FIELD_LABELS.fichiers} : `))!;
    expect(filesLine).toContain('x'.repeat(700));
  });
});
