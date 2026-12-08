import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { apiFetch, downloadWithAuth } from '../api.ts';

interface ReportResponse {
  title: string;
  columns: string[];
  rows: Record<string, string | number>[];
}

export function ReportsModule() {
  const [reportType, setReportType] = useState('demand_vs_production');
  const [granularity, setGranularity] = useState('weekly');
  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiFetch<ReportResponse>(`/api/reports?type=${reportType}&granularity=${granularity}`)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to generate report.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportType, granularity]);

  async function handleExport(format: 'csv' | 'xlsx') {
    setError(null);
    try {
      await downloadWithAuth(
        `/api/reports/export?type=${reportType}&granularity=${granularity}&format=${format}`,
        `trackflow_${reportType}_${granularity}.${format}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl p-5 flex flex-wrap items-end justify-between gap-4 shadow-xs">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Report Category</label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="px-3 py-2 text-sm text-[#34483F] bg-[#F7F5EF]/60 border border-[#B8CDBB] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#34483F]"
            >
              <option value="demand_vs_production">Demand vs Production Comparison</option>
              <option value="branch_performance">Branch-Wise Performance</option>
              <option value="inventory_status">Inventory &amp; Storage Report</option>
              <option value="forecasting_summary">Forecasting &amp; Production Plan Summary</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#556B60] mb-1.5">Aggregation Period</label>
            <div className="flex items-center gap-1 p-1 bg-[#E8F0E8] rounded-xl border border-[#B8CDBB]/50">
              {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setGranularity(g)}
                  disabled={reportType === 'inventory_status' || reportType === 'forecasting_summary'}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg capitalize transition-all cursor-pointer disabled:opacity-50 ${
                    granularity === g
                      ? 'bg-[#34483F] text-white shadow-xs'
                      : 'text-[#34483F] hover:bg-white/70'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => handleExport('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#34483F] bg-[#E8F0E8] hover:bg-[#B8CDBB]/60 rounded-xl cursor-pointer whitespace-nowrap transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#34483F]" />
            <span>Export CSV</span>
          </button>
          <button
            onClick={() => handleExport('xlsx')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl cursor-pointer whitespace-nowrap shadow-xs transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>
      )}

      <div className="bg-white border border-[#B8CDBB]/65 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-[#B8CDBB]/50 flex items-center justify-between bg-gradient-to-r from-[#E8F0E8]/60 via-[#F7F5EF] to-[#DFECF3]/60">
          <h3 className="text-base font-semibold text-[#34483F]">{data?.title || 'Operational Report'}</h3>
          <span className="text-xs text-[#556B60] font-mono">{data ? `${data.rows.length} rows` : ''}</span>
        </div>

        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#F7F5EF] border-b border-[#B8CDBB]/60">
              <tr className="text-xs font-medium text-[#556B60]">
                {data?.columns.map((col) => (
                  <th key={col} className="py-3 px-4 whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8F0E8] text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#556B60]">
                    Building report from SQLite data...
                  </td>
                </tr>
              ) : !data || data.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[#556B60]">
                    No records available for this report configuration.
                  </td>
                </tr>
              ) : (
                data.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#DFECF3]/30 transition-colors">
                    {data.columns.map((col) => {
                      const val = row[col];
                      const isNum = typeof val === 'number';
                      return (
                        <td
                          key={col}
                          className={`py-2.5 px-4 whitespace-nowrap ${
                            isNum ? 'font-mono tabular-nums text-[#34483F]' : 'text-[#556B60]'
                          }`}
                        >
                          {isNum ? val.toLocaleString() : String(val ?? '')}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
