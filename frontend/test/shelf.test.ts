import { describe, expect, it } from 'vitest';
import { citation, cssString, exhibitName, printPageCss } from '../src/lib/shelf';

const d = {
  doc_type: 'EX-10.1',
  form_type: '8-K',
  accession: '0001213900-26-132626',
  filing_url: 'https://www.sec.gov/Archives/edgar/data/1/ex10-1.htm',
  filed_at: '20261205172400',
  filing: { company_name: 'Acme, Inc.', filing_date: '20261204' },
};

describe('citation', () => {
  it('names filer, title, exhibit, form, date, accession and the SEC address', () => {
    expect(citation(d, 'Credit Agreement')).toBe(
      'Acme, Inc., Credit Agreement, Exhibit 10.1 to Form 8-K (filed December 5, 2026), SEC Accession No. 0001213900-26-132626, https://www.sec.gov/Archives/edgar/data/1/ex10-1.htm',
    );
  });
  it('falls back to the header date when the acceptance time is missing', () => {
    expect(citation({ ...d, filed_at: '' }, 'X')).toContain('(filed December 4, 2026)');
  });
  it('leaves out what the filing does not say, and never prints "undefined"', () => {
    const c = citation({ ...d, filed_at: undefined, filing: undefined }, 'Lease');
    expect(c).toMatch(/^Lease, Exhibit 10\.1 to Form 8-K, SEC Accession/);
    expect(c).not.toMatch(/undefined|filed|\(\)/);
  });
  it('does not turn an impossible date into another one', () => {
    expect(citation({ ...d, filed_at: '20261399', filing: undefined }, 'X')).not.toContain('filed');
  });
});

describe('exhibitName', () => {
  it.each([
    ['EX-10.1', 'Exhibit 10.1'],
    ['EX-10', 'Exhibit 10'],
    ['ex-10.12(a)', 'Exhibit 10.12(a)'],
  ])('%s is %s', (a, b) => expect(exhibitName(a)).toBe(b));
});

describe('print footer', () => {
  it('cannot be broken out of by a title', () => {
    const css = printPageCss('A "B" \\ </style><script>x</script>\n}');
    expect(css).not.toMatch(/<|\\ <|\n}\s*$/);
    expect(css).not.toContain('</style');
  });
  it('escapes every character that is not plain text, and keeps the text', () => {
    expect(cssString('A "B"')).toBe('"A \\22 B\\22 "');
    expect(cssString('Açaí')).toBe('"A\\e7 a\\ed "');
  });
  it('has margins and page numbers', () => {
    expect(printPageCss('x')).toMatch(/margin:.*counter\(page\).*counter\(pages\)/s);
  });
});
