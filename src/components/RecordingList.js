import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Dialog from './Dialog';
import { Toast, useToast } from './Toast';
import { listRecordings, saveVocabulary } from '../utils/recordingApi';
import { recordingStatusLabel, recordingTimeLabel } from '../utils/recordingLabels';
import { errorMessage } from '../utils/responseError';
import '../pages/PageStyles.css';
import './Recordings.css';

/**
 * Every recording of one type, newest first. Lexicon decides what is in it: a player gets the finished ones, whoever
 * manages recordings also gets the unfinished ones and the vocabulary.
 */
export default function RecordingList({ type, emptyText, howToRecord }) {
  const [answer, setAnswer] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [editingVocabulary, setEditingVocabulary] = useState(false);
  const { toast, show, dismiss } = useToast();

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setAnswer(await listRecordings(type));
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [type]);
  useEffect(() => { load(); }, [load]);

  if (loadError) {
    return (
      <div className="lx-alert lx-alert--error" role="alert">
        <p>{loadError}</p>
        <button type="button" className="lx-btn lx-btn--secondary" onClick={load}>Try again</button>
      </div>
    );
  }
  if (!answer) return <p className="recording-muted" aria-busy="true">Loading…</p>;

  const { canManage, recordings, vocabulary } = answer;
  return (
    <>
      {canManage && (
        <div className="recording-list__header">
          <p className="recording-muted">{howToRecord}</p>
          <button type="button" className="lx-btn lx-btn--secondary" onClick={() => setEditingVocabulary(true)}>
            Names and words
          </button>
        </div>
      )}
      {recordings.length === 0 ? <p className="recording-muted">{emptyText}</p> : (
        <ul className="recording-list">
          {recordings.map((recording) => (
            <li key={recording.id}>
              <Link className="recording-list__link" to={`/recordings/${recording.id}`}>
                <span>
                  <span className="recording-list__title">{recording.title}</span>
                  <span className="recording-muted">{recordingTimeLabel(recording)}</span>
                </span>
                {canManage && <span className="recording-status">{recordingStatusLabel(recording)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {editingVocabulary && (
        <VocabularyDialog
          type={type}
          vocabulary={vocabulary || ''}
          onClose={() => setEditingVocabulary(false)}
          onSaved={(savedVocabulary) => {
            setAnswer({ ...answer, vocabulary: savedVocabulary });
            setEditingVocabulary(false);
            show('Saved. The next recording will use it.');
          }}
        />
      )}
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

function VocabularyDialog({ type, vocabulary, onClose, onSaved }) {
  const [text, setText] = useState(vocabulary);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      onSaved((await saveVocabulary(type, text)).vocabulary);
    } catch (error) {
      setSaveError(errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <Dialog title="Names and words" onClose={onClose}>
      <form onSubmit={save}>
        <div className="lx-field">
          <label htmlFor="recording-vocabulary">
            Characters, places and other names Lexi should spell correctly, separated by commas
          </label>
          <textarea
            id="recording-vocabulary"
            rows={6}
            maxLength={1000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        {saveError && <div className="lx-alert lx-alert--error" role="alert">{saveError}</div>}
        <div className="lx-dialog__actions">
          <button type="button" className="lx-btn lx-btn--secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="lx-btn lx-btn--primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Dialog>
  );
}
