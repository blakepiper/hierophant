'use client';
import { useState } from 'react';
import { FolderOpen } from 'lucide-react';
export default function Project({ share }: { share: (text: string) => void }) {
  const [files, setFiles] = useState<File[]>([]),
    [chosen, setChosen] = useState(''),
    [source, setSource] = useState(''),
    [notice, setNotice] = useState('');
  function reset() {
    setFiles([]);
    setSource('');
    setChosen('');
    setNotice('');
  }
  return (
    <div className="project">
      <FolderOpen />
      <h2>Read a project</h2>
      <p>
        Choose a folder to browse locally. Only supported text files under 100 KB are listed. Check
        for secrets before sharing.
      </p>
      <label className="pill">
        Choose folder
        <input
          hidden
          type="file"
          {...{ webkitdirectory: '' }}
          multiple
          onChange={(e) => {
            reset();
            const found = Array.from(e.target.files || []).filter(
              (f) =>
                f.size <= 100000 &&
                !f.webkitRelativePath
                  .split('/')
                  .some(
                    (p) =>
                      p.startsWith('.') || ['node_modules', 'dist', 'build', 'vendor'].includes(p),
                  ) &&
                /\.(tsx?|jsx?|py|rs|md|txt|css|html|sql|go|java|c|cpp|rb)$/i.test(f.name),
            );
            setFiles(found);
            setNotice(found.length + ' readable files');
            e.target.value = '';
          }}
        />
      </label>
      {!!files.length && (
        <button className="pill" onClick={reset}>
          Revoke access
        </button>
      )}
      <p>{notice}</p>
      {!!files.length && (
        <select
          aria-label="Project file"
          value={chosen}
          onChange={(e) => {
            setSource('');
            setChosen(e.target.value);
          }}
        >
          <option value="">Select a file</option>
          {files.map((f, i) => (
            <option key={i} value={i}>
              {f.webkitRelativePath}
            </option>
          ))}
        </select>
      )}
      {chosen !== '' && (
        <button className="pill" onClick={async () => setSource(await files[+chosen].text())}>
          Read locally
        </button>
      )}
      {chosen !== '' && source && (
        <>
          <pre>{source}</pre>
          <button
            className="solid"
            disabled={source.length > 56000}
            onClick={() => share('File: ' + files[+chosen].webkitRelativePath + '\n\n' + source)}
          >
            Add to draft
          </button>
          <p>
            {source.length > 56000
              ? 'Too large. Copy a selection instead.'
              : 'Revoking access clears the viewer. Copies added to drafts or sent messages remain.'}
          </p>
        </>
      )}
    </div>
  );
}
