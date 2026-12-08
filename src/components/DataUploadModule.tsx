import { useState, type ChangeEvent } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, RotateCcw, Upload } from 'lucide-react';
import { apiFetch, downloadWithAuth } from '../api.ts';
import type { AuthUser, MetaResponse, ValidationPreview } from '../types.ts';

interface DataUploadModuleProps {
  user: AuthUser;
  datasetInfo: MetaResponse['datasetInfo'];
  onDataCommitted: () => void;
}

export function DataUploadModule({ user, datasetInfo, onDataCommitted }: DataUploadModuleProps) {
  const [fileName, setFileName] = useState<string>('');
  const [contentBase64, setContentBase64] = useState<string>('');
  const [preview, setPreview] = useState<ValidationPreview | null>(null);
  const [missingStrategy, setMissingStrategy] = useState<'reject' | 'impute'>('reject');
  const [duplicateStrategy, setDuplicateStrategy] = useState<'skip' | 'overwrite'>('skip');
  const [validating, setValidating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  async function handleDownloadSample(format: 'csv' | 'xlsx') {
    setError(null);
    try {
      await downloadWithAuth(`/api/data/sample?format=${format}`, `trackflow_sample_dataset.${format}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed.');
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setError(null);
    setFeedback(null);
    setPreview(null);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setContentBase64(base64);
      setValidating(true);
      try {
        const res = await apiFetch<ValidationPreview>('/api/data/validate', {
          method: 'POST',
          body: JSON.stringify({ fileName: file.name, contentBase64: base64 }),
        });
        setPreview(res);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'File validation failed.');
      } finally {
        setValidating(false);
      }
    };
    reader.onerror = () => {
      setError('Unable to read the selected file.');
    };
    reader.readAsDataURL(file);
  }

  async function handleCommit() {
    if (!preview || !contentBase64) return;
    setCommitting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ success: boolean; inserted: number; updated: number; skipped: number }>(
        '/api/data/commit',
        {
          method: 'POST',
          body: JSON.stringify({
            fileName,
            contentBase64,
            missingStrategy,
            duplicateStrategy,
          }),
        }
      );
      setFeedback(
        `Import complete: ${res.inserted} new rows inserted, ${res.updated} existing rows updated, ${res.skipped} rows skipped.`
      );
      setPreview(null);
      setContentBase64('');
      setFileName('');
      onDataCommitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit dataset.');
    } finally {
      setCommitting(false);
    }
  }

  async function handleResetDemo() {
    setResetting(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/data/reset-demo', { method: 'POST' });
      setFeedback('Demonstration dataset restored (5 branches, 6 products, 90 days of operational history).');
      onDataCommitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not restore demo data.');
    } finally {
      setResetting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div data-tour="data-upload-zone" className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
        <div>
          <h3 className="text-base font-semibold text-[#34483F]">Dataset Status &amp; Sample Templates</h3>
          <p className="text-xs text-[#556B60] mt-0.5">
            Active SQLite store: <strong className="font-mono text-[#34483F]">{datasetInfo.demoRecords.toLocaleString()}</strong> demo records ·{' '}
            <strong className="font-mono text-[#34483F]">{datasetInfo.uploadedRecords.toLocaleString()}</strong> user-uploaded records
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleDownloadSample('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#34483F] bg-[#E8F0E8] hover:bg-[#B8CDBB]/60 rounded-xl cursor-pointer whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#34483F]" />
            <span>Sample CSV</span>
          </button>
          <button
            onClick={() => handleDownloadSample('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#34483F] bg-[#DFECF3] hover:bg-[#B8CDBB]/60 rounded-xl cursor-pointer whitespace-nowrap transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#34483F]" />
            <span>Sample Excel (.xlsx)</span>
          </button>
          {user.role === 'admin' && (
            <button
              onClick={handleResetDemo}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl cursor-pointer whitespace-nowrap shadow-xs transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{resetting ? 'Restoring...' : 'Restore Demo Data'}</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-[#E8F0E8] border border-[#B8CDBB] text-sm text-[#25352E]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#34483F]" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2.5 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-6 shadow-xs">
        <h4 className="text-sm font-semibold text-[#34483F]">Upload Operations Spreadsheet (CSV or Excel)</h4>
        <p className="text-xs text-[#556B60] mt-1 mb-4">
          Required columns: Date, Branch Name, Product Name, Sales Quantity, Demand Quantity, Production Quantity, Available Inventory, Storage Capacity.
        </p>

        <label className="flex flex-col items-center justify-center border-2 border-dashed border-[#B8CDBB] hover:border-[#34483F] rounded-2xl p-8 cursor-pointer transition-all bg-gradient-to-br from-[#F7F5EF] via-[#E8F0E8]/45 to-[#DFECF3]/55">
          <div className="w-12 h-12 rounded-2xl bg-[#34483F] text-white flex items-center justify-center mb-3 shadow-md shadow-[#34483F]/20">
            <Upload className="w-5 h-5" />
          </div>
          <span className="text-sm font-semibold text-[#34483F]">
            {validating ? 'Validating file...' : fileName ? `Selected: ${fileName}` : 'Choose a .csv, .xlsx, or .xls file'}
          </span>
          <span className="text-xs text-[#556B60] mt-1">Maximum file size 5 MB · Up to 10,000 rows</span>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>
      </div>

      {preview && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs text-[#556B60]">Total Rows</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#34483F] mt-1">
                {preview.totalRows.toLocaleString()}
              </div>
            </div>
            <div className="tf-card bg-[#E8F0E8]/60 border border-[#B8CDBB] rounded-2xl p-4">
              <div className="text-xs text-[#556B60]">Valid Rows</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#34483F] mt-1">
                {preview.validRowsCount.toLocaleString()}
              </div>
            </div>
            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs text-[#556B60]">Rows With Issues</div>
              <div className="text-xl font-bold font-mono tabular-nums text-rose-700 mt-1">
                {preview.invalidRowsCount.toLocaleString()}
              </div>
            </div>
            <div className="tf-card bg-white border border-[#B8CDBB]/65 rounded-2xl p-4">
              <div className="text-xs text-[#556B60]">Missing Values</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
                {preview.missingNumericRowsCount.toLocaleString()}
              </div>
            </div>
            <div className="tf-card bg-[#DFECF3]/55 border border-[#B8CDBB]/70 rounded-2xl p-4">
              <div className="text-xs text-[#556B60]">Duplicates (File / DB)</div>
              <div className="text-xl font-bold font-mono tabular-nums text-[#34483F] mt-1">
                {preview.duplicateInFileCount} / {preview.duplicateInDbCount}
              </div>
            </div>
          </div>

          {preview.errorsSample.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
              <div className="text-xs font-semibold text-amber-900 mb-2">
                Validation Findings (showing up to 20 rows):
              </div>
              <ul className="space-y-1 text-xs text-amber-800">
                {preview.errorsSample.map((e) => (
                  <li key={e.rowNumber}>
                    Row {e.rowNumber}: {e.issues.join('; ')}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="block text-xs font-medium text-[#556B60] mb-1">Missing Numeric Values Policy</label>
                <select
                  value={missingStrategy}
                  onChange={(e) => setMissingStrategy(e.target.value as 'reject' | 'impute')}
                  className="px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
                >
                  <option value="reject">Reject rows with missing values (Strict)</option>
                  <option value="impute">Impute missing sales/demand/production with column average</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#556B60] mb-1">Duplicate Date + Branch + Product</label>
                <select
                  value={duplicateStrategy}
                  onChange={(e) => setDuplicateStrategy(e.target.value as 'skip' | 'overwrite')}
                  className="px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl"
                >
                  <option value="skip">Skip duplicate records</option>
                  <option value="overwrite">Update existing records with uploaded values</option>
                </select>
              </div>
            </div>

            <button
              disabled={committing}
              onClick={handleCommit}
              className="px-5 py-2.5 text-sm font-semibold bg-[#34483F] hover:bg-[#25352E] disabled:opacity-60 text-white rounded-xl cursor-pointer whitespace-nowrap shadow-xs transition-colors"
            >
              {committing ? 'Importing...' : 'Commit Validated Data to SQLite'}
            </button>
          </div>

          <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#B8CDBB]/50 bg-[#E8F0E8]/55">
              <h4 className="text-sm font-semibold text-[#34483F]">Data Preview (First 50 Rows)</h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#B8CDBB]/60 bg-[#F7F5EF] text-[#556B60] font-medium">
                    <th className="py-2.5 px-3">Row</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3 text-right">Sales</th>
                    <th className="py-2.5 px-3 text-right">Demand</th>
                    <th className="py-2.5 px-3 text-right">Production</th>
                    <th className="py-2.5 px-3 text-right">Inventory</th>
                    <th className="py-2.5 px-3 text-right">Capacity</th>
                    <th className="py-2.5 px-3">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8F0E8]">
                  {preview.previewRows.map((r) => (
                    <tr key={r.rowNumber} className={r.issues.length > 0 ? 'bg-rose-50/50' : 'hover:bg-[#DFECF3]/30'}>
                      <td className="py-2 px-3 font-mono text-[#556B60]">{r.rowNumber}</td>
                      <td className="py-2 px-3 font-mono text-[#34483F]">{r.date || '—'}</td>
                      <td className="py-2 px-3 text-[#34483F]">{r.branchName || '—'}</td>
                      <td className="py-2 px-3 text-[#34483F]">{r.productName || '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#34483F]">{r.salesQty ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#34483F]">{r.demandQty ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#34483F]">{r.productionQty ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#34483F]">{r.availableInventory ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#34483F]">{r.storageCapacity ?? '—'}</td>
                      <td className="py-2 px-3">
                        {r.issues.length > 0 ? (
                          <span className="text-rose-700 font-medium">{r.issues[0]}</span>
                        ) : r.isDuplicateInDb || r.isDuplicateInFile ? (
                          <span className="text-amber-700 font-medium">Duplicate</span>
                        ) : (
                          <span className="text-[#34483F] font-medium">Valid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
