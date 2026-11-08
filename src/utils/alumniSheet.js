import { normalizeMajor } from './majors';

/**
 * Turns the raw alumni spreadsheet (the `master` and `Employment` tabs) into the documents stored in the
 * `alumni` collection. Everything here is pure so it can be unit tested without a database or the network.
 *
 * Input values are what the Google Sheets API returns: an array of rows, the first row being the header.
 */

const JOB_TYPES = ['Internship', 'Co-op', 'Full-time', 'Part-time', 'Research'];

export const MASTER_COLUMNS = [
  'Record_ID',
  'Full_Name',
  'Personal_Email',
  'Illinois_Email',
  'Phone',
  'LinkedIn',
  'Do_Not_Contact',
  'Pledge_Class',
  'Grad_Year',
  'Grad_Term',
  'Major',
  'Current_Company',
  'Current_Job_Title',
  'Past_Companies',
  'Past_Job_Titles',
  'City',
  'State'
];

export const EMPLOYMENT_COLUMNS = ['Record_ID', 'Company', 'Title', 'Type', 'Start', 'End'];

// placeholders the data team has been told not to use, but older rows still contain
const PLACEHOLDER_COMPANIES = new Set(['', 'n/a', 'na', 'none', 'missing', 'unknown', '???', '-']);

const clean = (value) => (value === undefined || value === null ? '' : String(value).trim());

/**
 * Convert sheet rows into objects keyed by the header row. Rows shorter than the header (the API drops
 * trailing empty cells) get empty strings for the missing columns.
 */
/**
 * Index of the header row: the first row with a Record_ID column. Usually row 0, but working tabs like
 * Solange_Work keep instructions above the table.
 */
const findHeaderIndex = (values) =>
  Array.isArray(values) ? values.findIndex((row) => Array.isArray(row) && row.map(clean).includes('Record_ID')) : -1;

export const rowsToObjects = (values) => {
  const headerIndex = findHeaderIndex(values);

  if (headerIndex === -1) {
    return [];
  }

  const header = values[headerIndex].map(clean);

  return values.slice(headerIndex + 1).map((row) => {
    const obj = {};

    header.forEach((column, index) => {
      if (column !== '') {
        obj[column] = clean(row[index]);
      }
    });

    return obj;
  });
};

/**
 * Throw if a tab is missing a column we read. A renamed column would otherwise silently blank out that field
 * for every alum, and the daily sync would overwrite good data with it.
 */
export const assertColumns = (values, required, tabName) => {
  const headerIndex = findHeaderIndex(values);
  const header = headerIndex === -1 ? [] : values[headerIndex].map(clean);
  const missing = required.filter((column) => !header.includes(column));

  if (missing.length > 0) {
    throw new Error(`The ${tabName} tab is missing column(s): ${missing.join(', ')}`);
  }
};

/**
 * Whether someone has graduated by `now`. Spring grads count from June, fall grads from the next January,
 * and a missing term is treated as spring since that is when most of the chapter graduates.
 */
export const hasGraduated = (gradYear, gradTerm, now) => {
  const year = parseInt(gradYear, 10);

  if (isNaN(year)) {
    return false;
  }

  const graduationDate =
    clean(gradTerm).toLowerCase() === 'fall' ? new Date(Date.UTC(year + 1, 0, 1)) : new Date(Date.UTC(year, 5, 1));

  return now.getTime() >= graduationDate.getTime();
};

/**
 * Loose key used to group the same company across rows: "Burns & McDonnell" and "burns and mcdonnell" match.
 */
export const toCompanyKey = (company) =>
  clean(company)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');

const isRealCompany = (company) => !PLACEHOLDER_COMPANIES.has(clean(company).toLowerCase());

export const normalizeJobType = (type) => {
  const key = clean(type)
    .toLowerCase()
    .replace(/[^a-z]/g, '');

  return JOB_TYPES.find((jobType) => jobType.toLowerCase().replace(/[^a-z]/g, '') === key) || null;
};

const formatPhone = (phone) => {
  const digits = clean(phone).replace(/\D/g, '');

  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }

  if (digits.length === 11 && digits.startsWith('1')) {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  }

  return clean(phone);
};

const formatLinkedIn = (url) => {
  const trimmed = clean(url);

  if (trimmed === '') {
    return '';
  }

  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
};

const makeJob = ({ company, title, type, start, end, current }) => ({
  company: clean(company),
  companyKey: toCompanyKey(company),
  title: clean(title),
  type: normalizeJobType(type),
  start: clean(start),
  end: clean(end),
  current
});

/**
 * Current jobs first, then most recently ended, then most recently started. Dates are "YYYY-MM" or "YYYY"
 * strings, which sort correctly as text.
 */
export const compareJobs = (a, b) => {
  if (a.current !== b.current) {
    return a.current ? -1 : 1;
  }

  if (a.end !== b.end) {
    return a.end < b.end ? 1 : -1;
  }

  if (a.start !== b.start) {
    return a.start < b.start ? 1 : -1;
  }

  return 0;
};

/**
 * Jobs from the Employment tab, where each row is one position and a blank End means they still hold it.
 * Rows without a company are the blank placeholder rows waiting to be filled in, so they are skipped.
 */
const jobsFromEmployment = (rows) =>
  rows
    .filter((row) => isRealCompany(row.Company))
    .map((row) =>
      makeJob({
        company: row.Company,
        title: row.Title,
        type: row.Type,
        start: row.Start,
        end: row.End,
        current: row.End === ''
      })
    );

const splitList = (text) =>
  clean(text)
    .split(';')
    .map((item) => item.trim());

/**
 * Fallback for people the data team hasn't reached on the Employment tab yet: build what we can from the
 * summary columns on `master`. These have no dates or job type.
 */
const jobsFromMaster = (person) => {
  const jobs = [];

  if (isRealCompany(person.Current_Company)) {
    jobs.push(makeJob({ company: person.Current_Company, title: person.Current_Job_Title, current: true }));
  }

  const pastCompanies = splitList(person.Past_Companies);
  const pastTitles = splitList(person.Past_Job_Titles);

  // only pair titles with companies when the lists line up, otherwise we'd attach titles to the wrong job
  const titlesAlign = pastCompanies.length === pastTitles.length;

  pastCompanies.forEach((company, index) => {
    if (isRealCompany(company)) {
      jobs.push(makeJob({ company, title: titlesAlign ? pastTitles[index] : '', current: false }));
    }
  });

  return jobs;
};

const joinLocation = (person) =>
  [person.City, person.State]
    .map(clean)
    .filter((part) => part !== '')
    .join(', ');

/**
 * Build the alumni documents from both tabs.
 *
 * Only people who have graduated are included (the site launches with alumni only). People marked
 * Do_Not_Contact are still searchable, but their contact details are never stored.
 */
export const buildAlumni = ({ masterValues, employmentValues, masterTabName = 'master', now = new Date() }) => {
  assertColumns(masterValues, MASTER_COLUMNS, masterTabName);
  assertColumns(employmentValues, EMPLOYMENT_COLUMNS, 'Employment');

  const people = rowsToObjects(masterValues);
  const employmentRows = rowsToObjects(employmentValues);

  const employmentByRecordId = new Map();

  for (const row of employmentRows) {
    if (row.Record_ID === '') continue;

    if (!employmentByRecordId.has(row.Record_ID)) {
      employmentByRecordId.set(row.Record_ID, []);
    }

    employmentByRecordId.get(row.Record_ID).push(row);
  }

  const stats = {
    rows: people.length,
    included: 0,
    skippedMissingId: 0,
    skippedNotGraduated: 0,
    duplicateIds: [],
    jobsFromEmployment: 0,
    jobsFromMaster: 0
  };

  const alumniById = new Map();

  for (const person of people) {
    if (person.Record_ID === '' || person.Full_Name === '') {
      stats.skippedMissingId++;
      continue;
    }

    if (!hasGraduated(person.Grad_Year, person.Grad_Term, now)) {
      stats.skippedNotGraduated++;
      continue;
    }

    if (alumniById.has(person.Record_ID)) {
      stats.duplicateIds.push(person.Record_ID);
    }

    let jobs = jobsFromEmployment(employmentByRecordId.get(person.Record_ID) || []);

    if (jobs.length > 0) {
      stats.jobsFromEmployment++;
    } else {
      jobs = jobsFromMaster(person);

      if (jobs.length > 0) {
        stats.jobsFromMaster++;
      }
    }

    const doNotContact = person.Do_Not_Contact.toUpperCase() === 'TRUE';

    alumniById.set(person.Record_ID, {
      recordId: person.Record_ID,
      name: person.Full_Name,
      gradYear: person.Grad_Year,
      gradTerm: person.Grad_Term,
      pledgeClass: person.Pledge_Class,
      major: normalizeMajor(person.Major),
      location: joinLocation(person),
      doNotContact,
      contact: doNotContact
        ? null
        : {
            email: person.Personal_Email || person.Illinois_Email,
            phone: formatPhone(person.Phone),
            linkedIn: formatLinkedIn(person.LinkedIn)
          },
      jobs: jobs.sort(compareJobs)
    });
  }

  const alumni = Array.from(alumniById.values());

  stats.included = alumni.length;

  return {
    alumni,
    stats
  };
};
