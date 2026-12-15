// The little Markdown a summary uses: headings, "- " bullets, paragraphs and **bold**.
//
// The text was written by a language model from what a microphone heard, so it is never turned into HTML. It becomes
// plain data here and React elements in SummaryText, where any markup shows up as the characters it is.

/** [{ kind: 'heading', text }, { kind: 'list', items: [text] }, { kind: 'paragraph', text }] */
export function summaryBlocks(summary) {
  const blocks = [];
  let continuesPrevious = false;
  for (const line of (summary || '').split(/\r?\n/)) {
    const text = line.trim();
    const heading = /^#{1,6}\s+(.+)$/.exec(text);
    const bullet = /^[-*•]\s+(.+)$/.exec(text);
    const previous = blocks[blocks.length - 1];
    if (!text) {
      continuesPrevious = false;
    } else if (heading) {
      blocks.push({ kind: 'heading', text: heading[1] });
      continuesPrevious = false;
    } else if (bullet) {
      // Bullets stay one list even when the model puts blank lines between them
      if (previous && previous.kind === 'list') previous.items.push(bullet[1]);
      else blocks.push({ kind: 'list', items: [bullet[1]] });
      continuesPrevious = true;
    } else if (continuesPrevious && previous.kind === 'list') {
      previous.items[previous.items.length - 1] += ` ${text}`;
    } else if (continuesPrevious) {
      previous.text += ` ${text}`;
    } else {
      blocks.push({ kind: 'paragraph', text });
      continuesPrevious = true;
    }
  }
  return blocks;
}

/** "a **b** c" as [{ text: 'a ', bold: false }, { text: 'b', bold: true }, { text: ' c', bold: false }]. */
export function boldSegments(text) {
  return text.split(/\*\*(.+?)\*\*/)
    .map((segment, index) => ({ text: segment, bold: index % 2 === 1 }))
    .filter((segment) => segment.text);
}
