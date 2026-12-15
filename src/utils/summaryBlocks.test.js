import { boldSegments, summaryBlocks } from './summaryBlocks';

describe('summaryBlocks', () => {
  it('reads headings, bullets and paragraphs', () => {
    const summary = '## Story\nThe party left\nat dawn.\n\nIt rained.\n## Loot\n- 3 gold\n\n- a map\n  of Barovia';
    expect(summaryBlocks(summary)).toEqual([
      { kind: 'heading', text: 'Story' },
      { kind: 'paragraph', text: 'The party left at dawn.' },
      { kind: 'paragraph', text: 'It rained.' },
      { kind: 'heading', text: 'Loot' },
      { kind: 'list', items: ['3 gold', 'a map of Barovia'] },
    ]);
  });

  it('starts a new paragraph after a list and a blank line', () => {
    expect(summaryBlocks('- one\n\nAfter the list.')).toEqual([
      { kind: 'list', items: ['one'] },
      { kind: 'paragraph', text: 'After the list.' },
    ]);
  });

  it('copes with nothing', () => {
    expect(summaryBlocks('')).toEqual([]);
    expect(summaryBlocks(null)).toEqual([]);
  });
});

test('boldSegments splits out the bold words', () => {
  expect(boldSegments('**Thorgrim**: a tired dwarf')).toEqual([
    { text: 'Thorgrim', bold: true }, { text: ': a tired dwarf', bold: false },
  ]);
  expect(boldSegments('2 ** 3')).toEqual([{ text: '2 ** 3', bold: false }]);
});
