import { parseCSV } from 'utils/csv';

describe('parseCSV', () => {
  it('parses plain rows', () => {
    expect(parseCSV('a,b\n1,2\n')).toEqual([
      ['a', 'b'],
      ['1', '2']
    ]);
  });

  it('handles quotes, escaped quotes, commas and newlines inside fields', () => {
    expect(parseCSV('note,x\r\n"said ""hi"", then\nleft",2')).toEqual([
      ['note', 'x'],
      ['said "hi", then\nleft', '2']
    ]);
  });

  it('keeps empty trailing cells and strips a byte order mark', () => {
    expect(parseCSV('﻿a,b,c\n1,,')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '']
    ]);
  });
});
