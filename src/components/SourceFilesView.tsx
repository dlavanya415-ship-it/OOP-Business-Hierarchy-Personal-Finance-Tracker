import { useState } from 'react';
import { Copy, Check, Download, FileCode2 } from 'lucide-react';
import { REPO_FILES, type RepoFile } from '../data/repoFiles';

interface SourceFilesViewProps {
  activePath: string;
  onSelectPath: (path: string) => void;
}

const GROUPS: RepoFile['group'][] = [
  'Build & Config',
  'Domain Hierarchy',
  'Engine & CLI',
  'Tests & CI',
  'Documentation',
];

export function SourceFilesView({ activePath, onSelectPath }: SourceFilesViewProps) {
  const [copied, setCopied] = useState(false);

  const file = REPO_FILES.find((f) => f.path === activePath) ?? REPO_FILES[0];
  const lineCount = file.content.split('\n').length;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures in restricted iframes
    }
  };

  const handleDownload = () => {
    const filename = file.path.split('/').pop() || 'file.txt';
    const blob = new Blob([file.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111827]">Repository Source Files</h1>
          <p className="text-sm text-[#4B5563] mt-1">
            Live read-only view of all {REPO_FILES.length} Java 21, Maven, configuration, JUnit 5, CI, and documentation files in this project.
          </p>
        </div>
        <div className="text-xs font-mono text-[#4B5563]">
          Run locally with <span className="text-[#111827] font-semibold">./run.sh</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* File Tree */}
        <aside className="lg:col-span-4 bg-white border border-[#E2E6EC] rounded-lg p-4 space-y-4">
          {GROUPS.map((group) => {
            const items = REPO_FILES.filter((f) => f.group === group);
            return (
              <div key={group} className="space-y-1">
                <div className="px-2 text-[11px] font-semibold text-[#6B7280]">{group}</div>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const selected = item.path === file.path;
                    const shortName = item.path.split('/').pop() ?? item.path;
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => onSelectPath(item.path)}
                        className={`w-full px-2.5 py-2 text-left rounded-md transition-colors cursor-pointer flex items-center gap-2 ${
                          selected
                            ? 'bg-[#ECFDF5] text-[#0F6A52] font-medium'
                            : 'text-[#374151] hover:bg-[#F8FAFB]'
                        }`}
                      >
                        <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" />
                        <span className="font-mono text-xs truncate">{shortName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </aside>

        {/* Code Viewer */}
        <section className="lg:col-span-8 bg-white border border-[#E2E6EC] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E2E6EC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-[#111827] truncate">{file.path}</div>
              <div className="text-xs text-[#6B7280] mt-0.5">
                {file.summary} · {lineCount} lines
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="px-3 py-1.5 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F8FAFB] rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#0F6A52]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="px-3 py-1.5 text-xs font-medium text-[#111827] border border-[#D1D5DB] hover:bg-[#F8FAFB] rounded-md inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <div className="bg-[#111827] overflow-x-auto max-h-[680px]">
            <pre className="p-5 text-xs leading-6 font-mono text-[#E5E7EB] tabular-nums">
              {file.content.split('\n').map((line, i) => (
                <div key={i} className="table-row">
                  <span className="table-cell pr-4 text-right select-none text-[#6B7280] w-10">
                    {i + 1}
                  </span>
                  <span className="table-cell whitespace-pre">{line || ' '}</span>
                </div>
              ))}
            </pre>
          </div>
        </section>
      </div>
    </div>
  );
}
