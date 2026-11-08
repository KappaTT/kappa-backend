import { normalizeMajor, getMajorTable, MAJORS } from 'utils/majors';

describe('normalizeMajor', () => {
  it.each([
    ['Mechanical Engineering', 'MechE'],
    ['Mechanical Engineeering', 'MechE'],
    ['Mech E', 'MechE'],
    ['mechanical engineering ', 'MechE'],
    ['Electrical and Computer Engineering', 'ECE'],
    ['Computer Engineer', 'CompE'],
    ['Civil and Environmental engineering', 'CEE'],
    ['Civil Engineering', 'CEE'],
    ['Materials Science & Engineering', 'MatSE'],
    ['MatSE', 'MatSE'],
    ['Aeronautical & Astronautical Engineering', 'AE'],
    ['Nuclear, Plasma, and Radiological Engineering', 'NPRE'],
    ['Cs + Econ', 'CS+X'],
    ['Math & CS', 'Math+CS'],
    ['Statistics & Computer Science', 'Stat+CS'],
    ['General Engineering', 'SED'],
    ['Bio Engineering', 'BioE'],
    ['Civil Engineering (Structural)', 'CEE'],
    ['Computer Engineering, Hoeft Technology and Management Minor', 'CompE'],
    ['Aerospacel Engineering, Minor in CS, Hoeft Tech and Management', 'AE'],
    ['Systems Engineering (Minor in EE)', 'SED']
  ])('maps %p to %p', (raw, code) => {
    expect(normalizeMajor(raw).code).toBe(code);
  });

  it('groups EE and CompE under the ECE department', () => {
    expect(normalizeMajor('Electrical Engineering').department).toBe('ECE');
    expect(normalizeMajor('Computer Engineering').department).toBe('ECE');
  });

  it('keeps unrecognized majors as typed', () => {
    expect(normalizeMajor(' Architecture ')).toEqual({ code: null, name: 'Architecture', department: null });
  });

  it('returns null for a blank major', () => {
    expect(normalizeMajor('')).toBeNull();
    expect(normalizeMajor(undefined)).toBeNull();
  });
});

describe('MAJORS', () => {
  it('has unique codes', () => {
    const codes = MAJORS.map((major) => major.code);

    expect(new Set(codes).size).toBe(codes.length);
  });

  it('exposes a table without aliases', () => {
    expect(getMajorTable()[0]).not.toHaveProperty('aliases');
  });
});
