import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../components/Navbar';
import SummaryText from '../components/SummaryText';
import { useConfirm } from '../components/ConfirmDialog';
import { Toast, useToast } from '../components/Toast';
import {
  DND_SESSION, deleteRecording, getRecording, getTranscript, requestNewSummary, updateRecording,
} from '../utils/recordingApi';
import { positionLabel, recordingStatusLabel, recordingTimeLabel } from '../utils/recordingLabels';
import { errorMessage } from '../utils/responseError';
import './PageStyles.css';
import '../components/Recordings.css';

/** The page that lists each type of recording. */
const LIST_PAGES = {
  [DND_SESSION]: { path: '/dnd', label: 'D&D Campaigns' },
};
const FALLBACK_LIST_PAGE = { path: '/app-selector', label: 'Apps' };

/** One recording: its summary, and for whoever manages recordings also editing, deleting and the transcript. */
export default function RecordingDetail() {
  const { recordingId } = useParams();
  const navigate = useNavigate();
  const [answer, setAnswer] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const { confirm, confirmDialog } = useConfirm();
  const { toast, show, dismiss } = useToast();

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setAnswer(await getRecording(recordingId));
    } catch (error) {
      setLoadError(errorMessage(error));
    }
  }, [recordingId]);
  useEffect(() => { load(); }, [load]);

  if (!answer) {
    return (
      <div className="page">
        <Navbar />
        <main className="lx-state" aria-busy={!loadError}>
          {loadError ? (
            <>
              <p role="alert">{loadError}</p>
              <div className="lx-state__actions">
                <button type="button" className="lx-btn lx-btn--primary" onClick={load}>Try again</button>
              </div>
            </>
          ) : (
            <>
              <div className="lx-spinner" aria-hidden="true" />
              <p>Loading…</p>
            </>
          )}
        </main>
      </div>
    );
  }

  const { canManage, recording } = answer;
  const listPage = LIST_PAGES[recording.type] || FALLBACK_LIST_PAGE;
  const hasEnded = Boolean(recording.endedAt);
  const isSummarized = recording.status === 'SUMMARIZED';

  /** Runs one change; returns whether it worked and says so when it did not. */
  const attempt = async (change) => {
    setBusy(true);
    try {
      await change();
      return true;
    } catch (error) {
      show(errorMessage(error), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const writeSummaryAgain = async () => {
    const confirmed = !recording.summary || await confirm({
      title: 'Write the summary again?',
      message: "The new summary replaces this one, including your edits. Players can't read it until it is ready.",
      confirmLabel: 'Write it again',
    });
    if (confirmed && await attempt(async () => setAnswer(await requestNewSummary(recording.id)))) {
      show('Asked for a new summary. It is written when the brain is available.');
    }
  };

  const remove = async () => {
    const confirmed = await confirm({
      title: 'Delete this recording?',
      message: hasEnded
        ? "Its summary and transcript are deleted for everyone. This can't be undone."
        : "It is still being recorded. Everything so far is deleted and the rest is thrown away. This can't be undone.",
      confirmLabel: 'Delete',
      danger: true,
    });
    if (confirmed && await attempt(() => deleteRecording(recording.id))) navigate(listPage.path);
  };

  return (
    <div className="page">
      <Navbar />
      <main className="recording-page">
        <Link className="recording-page__back" to={listPage.path}>Back to {listPage.label}</Link>
        {editing ? (
          <EditForm
            recording={recording}
            onCancel={() => setEditing(false)}
            onSaved={(savedAnswer) => {
              setAnswer(savedAnswer);
              setEditing(false);
              show('Saved.');
            }}
          />
        ) : (
          <>
            <header>
              <h1>{recording.title}</h1>
              <p className="recording-muted">{recordingTimeLabel(recording)}</p>
            </header>
            {!isSummarized && (recording.summaryError
              ? <div className="lx-alert lx-alert--error">{recording.summaryError}</div>
              : <div className="lx-alert lx-alert--success">{recordingStatusLabel(recording)}.</div>)}
            {recording.summary && <SummaryText summary={recording.summary} />}
            {canManage && (
              <>
                <div className="recording-page__actions">
                  {isSummarized && (
                    <button type="button" className="lx-btn lx-btn--secondary" disabled={busy} onClick={() => setEditing(true)}>
                      Edit
                    </button>
                  )}
                  {(isSummarized || (hasEnded && recording.summaryError)) && (
                    <button type="button" className="lx-btn lx-btn--secondary" disabled={busy} onClick={writeSummaryAgain}>
                      Write the summary again
                    </button>
                  )}
                  <button type="button" className="lx-btn lx-btn--danger" disabled={busy} onClick={remove}>Delete</button>
                </div>
                <Transcript recordingId={recording.id} />
              </>
            )}
          </>
        )}
      </main>
      {confirmDialog}
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}

function EditForm({ recording, onCancel, onSaved }) {
  const [title, setTitle] = useState(recording.title);
  const [summary, setSummary] = useState(recording.summary);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(null);

  const save = async (event) => {
    event.preventDefault();
    setSaving(true);
    setSaveError(null);
    try {
      onSaved(await updateRecording(recording.id, title, summary));
    } catch (error) {
      setSaveError(errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <form className="recording-page__form" onSubmit={save}>
      <div className="lx-field">
        <label htmlFor="recording-title">Title</label>
        <input id="recording-title" value={title} onChange={(event) => setTitle(event.target.value)} />
      </div>
      <div className="lx-field">
        <label htmlFor="recording-summary">Summary</label>
        <textarea id="recording-summary" value={summary} onChange={(event) => setSummary(event.target.value)} />
      </div>
      <p className="recording-muted">Start a line with ## for a heading or with - for a bullet.</p>
      {saveError && <div className="lx-alert lx-alert--error" role="alert">{saveError}</div>}
      <div className="recording-page__actions">
        <button type="submit" className="lx-btn lx-btn--primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="lx-btn lx-btn--secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

/** Loaded only when asked for: hours of talking is a lot of text. */
function Transcript({ recordingId }) {
  const [segments, setSegments] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const load = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setSegments((await getTranscript(recordingId)).transcript);
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <section aria-labelledby="recording-transcript-heading">
      <h2 id="recording-transcript-heading" className="page-section-title">Transcript</h2>
      {loadError && <div className="lx-alert lx-alert--error" role="alert">{loadError}</div>}
      {!segments && (
        <button type="button" className="lx-btn lx-btn--secondary" disabled={loading} onClick={load}>
          {loading ? 'Loading…' : 'Show transcript'}
        </button>
      )}
      {segments && segments.length === 0 && <p className="recording-muted">Nothing has been transcribed yet.</p>}
      {segments && segments.length > 0 && (
        <ol className="recording-transcript">
          {segments.map((segment) => (
            <li key={segment.sequenceNumber}>
              <time>{positionLabel(segment.secondsFromStart)}</time>
              <span>{segment.text}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
