/**
 * The short forms members search by (ex: "MechE") and every spelling of that major we have seen in the
 * alumni spreadsheet. The Major column is free text typed over many years, so the same major shows up as
 * "Mechanical Engineering", "Mechanical Engineeering" and "Mech E". Matching on a loose key (see `toKey`)
 * absorbs case, punctuation and "&" vs "and"; the aliases cover the rest.
 *
 * `department` groups majors under one search term, so searching "ECE" also finds EE and CompE alumni.
 *
 * To support a new spelling, add it to `aliases`. To add a major, add an entry. The apps show this table
 * to members so they know what to type.
 */
export const MAJORS = [
  {
    code: 'AE',
    name: 'Aerospace Engineering',
    aliases: ['Aerospace', 'Aeronautical & Astronautical Engineering', 'Aerospacel Engineering']
  },
  {
    code: 'ABE',
    name: 'Agricultural & Biological Engineering',
    aliases: [
      'Agricultural Engineering',
      'Agricultural and Biological Engineering Student',
      'Agricultural and Bio Engineering'
    ]
  },
  {
    code: 'BioE',
    name: 'Bioengineering',
    aliases: ['Bio Engineering', 'Biomedical Engineering']
  },
  {
    code: 'ChemE',
    name: 'Chemical Engineering',
    aliases: [
      'Chemical Engineer',
      'Chemical & Biomolecular Engineering',
      'Chemcial and Biomolecular Engineering',
      'Biochemical Engineering'
    ]
  },
  {
    code: 'CEE',
    name: 'Civil & Environmental Engineering',
    aliases: ['Civil Engineering', 'Civil', 'Environmental Engineering']
  },
  {
    code: 'CompE',
    name: 'Computer Engineering',
    department: 'ECE',
    aliases: ['Computer Engineer']
  },
  {
    code: 'CS',
    name: 'Computer Science',
    aliases: ['Computer Science (Engineering)']
  },
  {
    code: 'CS+X',
    name: 'Computer Science + X',
    aliases: ['CS + Econ', 'CS + Linguistics', 'Computer Science + Philosophy']
  },
  {
    code: 'ECE',
    name: 'Electrical & Computer Engineering',
    department: 'ECE',
    aliases: []
  },
  {
    code: 'EE',
    name: 'Electrical Engineering',
    department: 'ECE',
    aliases: ['Electrical and Electronics Engineering']
  },
  {
    code: 'EM',
    name: 'Engineering Mechanics',
    aliases: []
  },
  {
    code: 'EP',
    name: 'Engineering Physics',
    aliases: ['Applied Physics/Engineering Physics']
  },
  {
    code: 'IE',
    name: 'Industrial Engineering',
    aliases: ['Industrial & Systems Engineering', 'Industrical Engineering']
  },
  {
    code: 'Math+CS',
    name: 'Mathematics & Computer Science',
    aliases: ['Math & CS', 'Computer Science + Math']
  },
  {
    code: 'MatSE',
    name: 'Materials Science & Engineering',
    aliases: ['Material Science and Engineering', 'Materials Science Engineering']
  },
  {
    code: 'MechE',
    name: 'Mechanical Engineering',
    aliases: ['Mechanical Engineeering', 'Mech E']
  },
  {
    code: 'NeuralE',
    name: 'Neural Engineering',
    aliases: ['Neural']
  },
  {
    code: 'NPRE',
    name: 'Nuclear, Plasma & Radiological Engineering',
    aliases: ['Nuclear Engineering']
  },
  {
    code: 'Stat+CS',
    name: 'Statistics & Computer Science',
    aliases: ['Computer Science + Stats', 'BS CS and BS Statistics']
  },
  {
    code: 'SED',
    name: 'Systems Engineering & Design (formerly General Engineering)',
    aliases: [
      'General Engineering',
      'Systems Engineering',
      'Systems Engineering and Design',
      'Systems Engineering (Minor in EE)',
      'Systems And entrepenuerial'
    ]
  }
];

/**
 * Reduce a major to a loose comparison key: lowercase letters, digits and "+" only, with "&" read as "and".
 */
export const toKey = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9+]/g, '');

const KEY_TO_MAJOR = new Map();

for (const major of MAJORS) {
  for (const spelling of [major.code, major.name, ...major.aliases]) {
    KEY_TO_MAJOR.set(toKey(spelling), major);
  }
}

/**
 * Map a free-text major from the spreadsheet onto its short form. Majors we don't recognize (ex: "Architecture")
 * keep their original text with no code, so they still display and can be found by name.
 */
export const normalizeMajor = (raw) => {
  const trimmed = String(raw || '').trim();

  if (trimmed === '') {
    return null;
  }

  // fall back to the major itself, without a trailing specialization or minor:
  // "Civil Engineering (Structural)" or "Computer Engineering, Hoeft Technology and Management Minor"
  const withoutExtras = trimmed.replace(/\(.*?\)/g, '').split(',')[0];

  const major = KEY_TO_MAJOR.get(toKey(trimmed)) || KEY_TO_MAJOR.get(toKey(withoutExtras));

  if (!major) {
    return {
      code: null,
      name: trimmed,
      department: null
    };
  }

  return {
    code: major.code,
    name: major.name,
    department: major.department || null
  };
};

/**
 * The table shown to members, without the alias lists.
 */
export const getMajorTable = () =>
  MAJORS.map((major) => ({
    code: major.code,
    name: major.name,
    department: major.department || null
  }));
