/** The parts of the shelf that need no browser: the citation and the printed page's footer. */
export interface Citable {
  doc_type: string;
  form_type: string;
  accession: string;
  filing_url: string;
  filed_at?: string; // YYYYMMDDHHMMSS (ET)
  filing?: { company_name?: string; filing_date?: string };
}

export function exhibitName(docType: string): string {
  return docType.replace(/^ex-?/i, 'Exhibit ');
}

/** "20261205…" as "December 5, 2026"; '' for a missing or impossible date. */
function longDate(stamp: string | undefined): string {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(stamp ?? '');
  if (!m) return '';
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.getUTCDate() !== Number(m[3])) return '';
  return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' }).format(d);
}

export function citation(d: Citable, title: string): string {
  const filed = longDate(d.filed_at) || longDate(d.filing?.filing_date);
  const source = `${exhibitName(d.doc_type)} to Form ${d.form_type}${filed ? ` (filed ${filed})` : ''}`;
  return [d.filing?.company_name, title, source, d.accession && `SEC Accession No. ${d.accession}`, d.filing_url]
    .filter(Boolean)
    .join(', ');
}

/** A CSS string literal that is also safe inside <style>: all but plain text is escaped. */
export function cssString(s: string): string {
  return `"${s.replace(/[^A-Za-z0-9 .,:;()/_-]/gu, (c) => `\\${c.codePointAt(0)!.toString(16)} `)}"`;
}

/**
 * Page margins, with the citation and page number at the foot of every printed page.
 * A browser without @page margin boxes still prints the citation on the first page.
 */
export function printPageCss(cite: string): string {
  const font = 'font: 8pt/1.35 "Libre Franklin", sans-serif; color: #444; vertical-align: top; padding-top: 4mm;';
  return `@page { margin: 24mm 22mm 28mm; @bottom-left { content: ${cssString(cite)}; width: 82%; text-align: left; ${font} } @bottom-right { content: counter(page) " / " counter(pages); text-align: right; ${font} } }`;
}
