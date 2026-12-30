import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type MouseEvent,
} from 'react';
import {
  CircleAlert,
  ClipboardPaste,
  RotateCcw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { MAX_FILE_BYTES } from '../constants';
import { formatBytes } from '../lib/format';
import type { StoryBuildResult } from '../types/filing';

interface LoadPanelProps {
  open: boolean;
  isSample: boolean;
  onClose: () => void;
  onLoad: (text: string, label?: string) => StoryBuildResult;
  onReset: () => void;
}

interface PanelError {
  code: string;
  title: string;
  message: string;
  details: string[];
}

function scrollToTop(): void {
  window.requestAnimationFrame(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  });
}

export function LoadPanel({ open, isSample, onClose, onLoad, onReset }: LoadPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const [pasted, setPasted] = useState('');
  const [panelError, setPanelError] = useState<PanelError | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);

  // Open and close the native dialog so focus trapping and Escape work for free.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function' && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  // Every time the panel opens it starts clean; a failed attempt never lingers.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) {
      setPanelError(null);
      setPasted('');
      setSelectedFile(null);
      setDragging(false);
    }
  }

  useEffect(() => {
    if (!panelError) return;
    errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [panelError]);

  const finishSuccess = (): void => {
    setPanelError(null);
    onClose();
    scrollToTop();
  };

  const handlePasteSubmit = (): void => {
    const result = onLoad(pasted, 'Pasted JSON');
    if (result.ok) {
      finishSuccess();
    } else {
      setPanelError(result.error);
    }
  };

  const processFile = async (file: File): Promise<void> => {
    setSelectedFile(file.name);
    setPanelError(null);
    if (file.size > MAX_FILE_BYTES) {
      setPanelError({
        code: 'too-large',
        title: 'That file is too large',
        message: `${file.name} is ${formatBytes(file.size)}. The limit is ${formatBytes(MAX_FILE_BYTES)}.`,
        details: ['Choose a smaller JSON file, or paste only the filings JSON into the box below.'],
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setReading(true);
    try {
      const text = await file.text();
      const result = onLoad(text, file.name);
      if (result.ok) {
        finishSuccess();
      } else {
        setPanelError(result.error);
      }
    } catch {
      setPanelError({
        code: 'read-error',
        title: 'That file could not be read',
        message: `${file.name} could not be opened by this browser.`,
        details: ['Try choosing the file again, or paste its contents into the box below.'],
      });
    } finally {
      setReading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (file) void processFile(file);
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>): void => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) void processFile(file);
  };

  const handleReset = (): void => {
    onReset();
    setPanelError(null);
    onClose();
    scrollToTop();
  };

  const handleBackdrop = (event: MouseEvent<HTMLDialogElement>): void => {
    if (event.target === event.currentTarget) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="load-dialog"
      aria-labelledby="load-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onMouseDown={handleBackdrop}
    >
      <div className="load-panel">
        <header className="load-head">
          <div>
            <p className="eyebrow eyebrow--tight">Your own file</p>
            <h2 id="load-title" className="load-title">
              Turn another filing file into a story.
            </h2>
          </div>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
        </header>

        <p className="load-intro">
          Paste the JSON or choose a file up to 2 MB. It is read in this browser and never uploaded.
          If a new file cannot be read, the story already on screen stays put.
        </p>

        <label
          className={`drop-zone${dragging ? ' is-dragging' : ''}${reading ? ' is-reading' : ''}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json,text/json"
            className="sr-only"
            onChange={handleFileChange}
            disabled={reading}
          />
          <span className="drop-icon" aria-hidden="true">
            <Upload size={22} strokeWidth={2} />
          </span>
          <span className="drop-copy">
            <strong>{reading ? 'Reading file…' : 'Choose a JSON file, or drop it here'}</strong>
            <span>
              {selectedFile ? `${selectedFile} · ` : ''}Up to {formatBytes(MAX_FILE_BYTES)} · .json
            </span>
          </span>
        </label>

        <div className="load-divider">
          <span>or paste the JSON</span>
        </div>

        <label className="field-label" htmlFor="filings-paste">
          Filings JSON
        </label>
        <textarea
          id="filings-paste"
          className="paste-area"
          rows={7}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder={'{\n  "company": "Your Company Private Limited",\n  "note": "…",\n  "filings": [ … ]\n}'}
          value={pasted}
          onChange={(event) => setPasted(event.target.value)}
        />

        {panelError ? (
          <div ref={errorRef} className="panel-error" role="alert">
            <CircleAlert size={20} strokeWidth={2.2} aria-hidden="true" />
            <div>
              <p className="panel-error-title">{panelError.title}</p>
              <p className="panel-error-message">{panelError.message}</p>
              {panelError.details.length > 0 ? (
                <ul className="panel-error-list">
                  {panelError.details.map((detail, index) => (
                    <li key={index}>{detail}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="load-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={handlePasteSubmit}
            disabled={reading}
          >
            <ClipboardPaste size={17} strokeWidth={2.1} aria-hidden="true" />
            <span>Read pasted JSON</span>
          </button>
          <button type="button" className="btn btn-outline" onClick={handleReset}>
            <RotateCcw size={16} strokeWidth={2.1} aria-hidden="true" />
            <span>Reset to sample{isSample ? ' (already showing)' : ''}</span>
          </button>
        </div>

        <p className="load-privacy">
          <ShieldCheck size={16} strokeWidth={2} aria-hidden="true" />
          <span>
            Files stay in this browser. Nothing is sent to a server, and nothing is stored after you
            close this tab.
          </span>
        </p>
      </div>
    </dialog>
  );
}
