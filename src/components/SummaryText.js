import React from 'react';
import { boldSegments, summaryBlocks } from '../utils/summaryBlocks';

const withBold = (text) => boldSegments(text).map((segment, index) => (
  segment.bold ? <strong key={index}>{segment.text}</strong> : segment.text));

/** A recording's summary. See summaryBlocks for why this never uses HTML from the text. */
export default function SummaryText({ summary }) {
  return (
    <div className="recording-summary">
      {summaryBlocks(summary).map((block, blockIndex) => {
        if (block.kind === 'heading') return <h2 key={blockIndex}>{withBold(block.text)}</h2>;
        if (block.kind === 'paragraph') return <p key={blockIndex}>{withBold(block.text)}</p>;
        return (
          <ul key={blockIndex}>
            {block.items.map((item, itemIndex) => <li key={itemIndex}>{withBold(item)}</li>)}
          </ul>
        );
      })}
    </div>
  );
}
