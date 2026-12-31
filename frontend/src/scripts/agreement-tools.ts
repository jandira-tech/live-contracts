/** Shared by an agreement's page and its saved copy: a citation on every copy, and a PDF. */

/** Whatever is copied from the agreement goes to the clipboard with its citation. */
export function citeCopies(doc: HTMLElement, cite: string, toast: HTMLElement): void {
  let timer = 0;
  document.addEventListener('copy', (e) => {
    const sel = getSelection();
    if (!e.clipboardData || !sel?.rangeCount || sel.isCollapsed) return;
    const chosen = sel.getRangeAt(0);
    if (!chosen.intersectsNode(doc)) return;

    // "Select all" takes in the menus too: keep only the part inside the agreement.
    const part = chosen.cloneRange();
    if (!doc.contains(part.startContainer)) part.setStart(doc, 0);
    if (!doc.contains(part.endContainer)) part.setEnd(doc, doc.childNodes.length);
    // Selection.toString() keeps the line breaks of the page; Range.toString() would not.
    sel.removeAllRanges();
    sel.addRange(part);
    const text = sel.toString().trim();
    sel.removeAllRanges();
    sel.addRange(chosen);
    if (!text) return;

    const rich = document.createElement('div');
    rich.appendChild(part.cloneContents());
    const source = document.createElement('p');
    source.textContent = cite;
    rich.appendChild(source);

    e.clipboardData.setData('text/plain', `${text}\n\n${cite}\n`);
    e.clipboardData.setData('text/html', rich.innerHTML);
    e.preventDefault();

    toast.textContent = 'Copied with its citation';
    toast.classList.add('on');
    clearTimeout(timer);
    timer = window.setTimeout(() => toast.classList.remove('on'), 2400);
  });
}

export function wireActions(doc: HTMLElement, cite: () => string): void {
  document.querySelectorAll<HTMLButtonElement>('[data-print]').forEach((b) =>
    b.addEventListener('click', async () => {
      // Scanned pages load lazily: fetch them all first, or the PDF has blanks.
      const imgs = [...doc.querySelectorAll('img')];
      for (const i of imgs) i.loading = 'eager';
      b.disabled = true;
      await Promise.allSettled(imgs.map((i) => i.decode()));
      b.disabled = false;
      print();
    }),
  );
  document.querySelectorAll<HTMLButtonElement>('[data-cite]').forEach((b) => {
    const label = b.textContent;
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(cite());
        b.textContent = 'Citation copied';
      } catch {
        b.textContent = 'Could not copy';
      }
      setTimeout(() => (b.textContent = label), 2000);
    });
  });
}
