import fs from 'fs';
import path from 'path';

import { parseCSV } from 'utils/csv';
import { buildAlumni, hasGraduated, normalizeJobType, toCompanyKey, compareJobs } from 'utils/alumniSheet';

const FIXTURES = path.join(__dirname, '..', '..', 'scripts', 'fixtures', 'alumni');

const readFixture = (name) => parseCSV(fs.readFileSync(path.join(FIXTURES, name), 'utf8'));

const NOW = new Date('2026-11-08T12:00:00Z');

const buildSample = () =>
  buildAlumni({
    masterValues: readFixture('master.csv'),
    employmentValues: readFixture('employment.csv'),
    now: NOW
  });

const findAlum = (alumni, recordId) => alumni.find((alum) => alum.recordId === recordId);

describe('hasGraduated', () => {
  it('counts spring grads from June of their grad year', () => {
    expect(hasGraduated('2026', 'Spring', new Date('2026-05-20T00:00:00Z'))).toBe(false);
    expect(hasGraduated('2026', 'Spring', new Date('2026-06-01T00:00:00Z'))).toBe(true);
  });

  it('counts fall grads from the following January', () => {
    expect(hasGraduated('2026', 'Fall', NOW)).toBe(false);
    expect(hasGraduated('2025', 'Fall', NOW)).toBe(true);
  });

  it('treats a missing term as spring and a missing year as not graduated', () => {
    expect(hasGraduated('2026', '', NOW)).toBe(true);
    expect(hasGraduated('', 'Spring', NOW)).toBe(false);
  });
});

describe('helpers', () => {
  it('normalizes job types from the dropdown and close variants', () => {
    expect(normalizeJobType('Internship')).toBe('Internship');
    expect(normalizeJobType('full time')).toBe('Full-time');
    expect(normalizeJobType('Co-op')).toBe('Co-op');
    expect(normalizeJobType('')).toBeNull();
    expect(normalizeJobType('Volunteer')).toBeNull();
  });

  it('gives the same company key to spelling variants', () => {
    expect(toCompanyKey('Burns & McDonnell')).toBe(toCompanyKey('burns and mcdonnell'));
  });

  it('orders current jobs first, then by most recent end', () => {
    const jobs = [
      { current: false, start: '2019-05', end: '2019-08' },
      { current: true, start: '2022-01', end: '' },
      { current: false, start: '2020-05', end: '2021-12' }
    ];

    expect(jobs.sort(compareJobs).map((job) => job.start)).toEqual(['2022-01', '2020-05', '2019-05']);
  });
});

describe('buildAlumni', () => {
  it('only includes people who have graduated', () => {
    const { alumni, stats } = buildSample();

    expect(findAlum(alumni, 'TT-9007')).toBeUndefined();
    expect(stats.skippedNotGraduated).toBe(1);
    expect(stats.included).toBe(7);
  });

  it('uses Employment rows, skipping the blank placeholder rows, and marks open-ended jobs current', () => {
    const avery = findAlum(buildSample().alumni, 'TT-9001');

    expect(avery.jobs).toEqual([
      expect.objectContaining({ company: 'Google', type: 'Full-time', start: '2022-08', end: '', current: true }),
      expect.objectContaining({ company: 'Texas Instruments', type: 'Internship', end: '2020-08', current: false })
    ]);
  });

  it('falls back to the master columns when someone has no Employment rows', () => {
    const casey = findAlum(buildSample().alumni, 'TT-9004');

    expect(casey.jobs.map((job) => [job.company, job.title, job.current])).toEqual([
      ['Burns & McDonnell', 'Staff Civil Engineer', true],
      ['AECOM', 'Project Engineer', false],
      ['Illinois Department of Transportation', 'Civil Engineering Intern', false]
    ]);
  });

  it('never includes contact details for Do_Not_Contact alumni', () => {
    const morgan = findAlum(buildSample().alumni, 'TT-9005');

    expect(morgan.doNotContact).toBe(true);
    expect(morgan.contact).toBeNull();
    expect(JSON.stringify(morgan)).not.toContain('morgan.hidden@example.com');
  });

  it('formats contact info and falls back to the Illinois email', () => {
    const { alumni } = buildSample();

    expect(findAlum(alumni, 'TT-9001').contact).toEqual({
      email: 'avery.sample@example.com',
      phone: '(217) 555-0101',
      linkedIn: 'https://www.linkedin.com/in/avery-sample'
    });
    expect(findAlum(alumni, 'TT-9006').contact.email).toBe('taylor.school@example.com');
  });

  it('normalizes majors', () => {
    const { alumni } = buildSample();

    expect(findAlum(alumni, 'TT-9002').major.code).toBe('MechE');
    expect(findAlum(alumni, 'TT-9008').major).toEqual({ code: null, name: 'Architecture', department: null });
  });

  it('does not store fields the app has no use for', () => {
    const avery = findAlum(buildSample().alumni, 'TT-9001');

    expect(Object.keys(avery).sort()).toEqual(
      [
        'contact',
        'doNotContact',
        'gradTerm',
        'gradYear',
        'jobs',
        'location',
        'major',
        'name',
        'pledgeClass',
        'recordId'
      ].sort()
    );
  });

  it('finds the header row below instruction rows, like on the Solange_Work tab', () => {
    const master = readFixture('master.csv');
    const withInstructions = [[], ['', 'Schedule with Deadlines', '', 'Due (EOD)'], ['', 'Fall 2017 (7)'], ...master];

    const { alumni } = buildAlumni({
      masterValues: withInstructions,
      employmentValues: readFixture('employment.csv'),
      now: NOW
    });

    expect(alumni).toHaveLength(7);
    expect(findAlum(alumni, 'TT-9001').name).toBe('Avery Sample');
  });

  it('fails loudly when a required column is renamed', () => {
    const master = readFixture('master.csv');
    master[0] = master[0].map((column) => (column === 'Grad_Year' ? 'Graduation Year' : column));

    expect(() =>
      buildAlumni({ masterValues: master, employmentValues: readFixture('employment.csv'), now: NOW })
    ).toThrow('The master tab is missing column(s): Grad_Year');
  });
});
