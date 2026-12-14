import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, X } from 'lucide-react';
import type { FindOptions, FindStatus } from '@shared/types';

interface FindBarProps {
  open: boolean;
  status: FindStatus;
  onFind: (options: FindOptions, forward: boolean) => void;
  onClose: () => void;
}

export const FindBar: React.FC<FindBarProps> = ({ open, status, onFind, onClose }) => {
  const [query, setQuery] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
  const [regex, setRegex] = useState(false);
  const [highlightAll, setHighlightAll] = useState(true);

  useEffect(() => {
    if (!open) return;
    onFind({ query, matchCase, wholeWord, regex, highlightAll }, true);
  }, [open, query, matchCase, wholeWord, regex, highlightAll, onFind]);

  if (!open) return null;

  return (
    <div className="find-bar no-drag">
      <input
        type="text"
        value={query}
        autoFocus
        placeholder="Find in page..."
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'Enter') {
            onFind({ query, matchCase, wholeWord, regex, highlightAll }, !e.shiftKey);
          }
        }}
      />
      <span style={{ fontSize: 11.5, color: 'var(--text-muted)', minWidth: 52, textAlign: 'center' }}>
        {status.matches > 0 ? `${status.activeMatchOrdinal}/${status.matches}` : '0/0'}
      </span>
      <button
        className="icon-btn"
        onClick={() => onFind({ query, matchCase, wholeWord, regex, highlightAll }, false)}
        title="Previous Match (Shift+Enter)"
      >
        <ChevronUp size={14} />
      </button>
      <button
        className="icon-btn"
        onClick={() => onFind({ query, matchCase, wholeWord, regex, highlightAll }, true)}
        title="Next Match (Enter)"
      >
        <ChevronDown size={14} />
      </button>
      <button
        className={`icon-btn ${matchCase ? 'active' : ''}`}
        onClick={() => setMatchCase((v) => !v)}
        title="Match Case"
      >
        Aa
      </button>
      <button
        className={`icon-btn ${wholeWord ? 'active' : ''}`}
        onClick={() => setWholeWord((v) => !v)}
        title="Whole Word"
      >
        \b
      </button>
      <button
        className={`icon-btn ${regex ? 'active' : ''}`}
        onClick={() => setRegex((v) => !v)}
        title="Regular Expression"
      >
        .*
      </button>
      <button
        className={`icon-btn ${highlightAll ? 'active' : ''}`}
        onClick={() => setHighlightAll((v) => !v)}
        title="Highlight All"
      >
        All
      </button>
      <button className="icon-btn" onClick={onClose} title="Close Find">
        <X size={14} />
      </button>
    </div>
  );
};
