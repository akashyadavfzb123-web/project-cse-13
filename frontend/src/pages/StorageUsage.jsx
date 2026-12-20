import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import ProgressBar from '../components/ui/ProgressBar.jsx';
import Button from '../components/ui/Button.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import { apiRequest } from '../lib/api.js';
import { formatBytes } from '../lib/format.js';
import { useConfig } from '../lib/useConfig.js';
import { useTenant } from '../context/TenantContext.jsx';

const TYPE_COLORS = {
  pdf: 'bg-red-500',
  png: 'bg-emerald-500',
  jpg: 'bg-amber-500',
  docx: 'bg-blue-600',
};

export default function StorageUsage() {
  const { activeTenant, usage, usageLoading, refreshUsage } = useTenant();
  const config = useConfig();
  const [breakdown, setBreakdown] = useState(null);
  const [breakdownError, setBreakdownError] = useState(null);

  const loadBreakdown = useCallback(async () => {
    if (!activeTenant?.id) return;
    setBreakdownError(null);
    try {
      const data = await apiRequest(`/api/tenants/${activeTenant.id}/usage/breakdown`);
      setBreakdown(data.breakdown);
    } catch (err) {
      setBreakdownError(err);
    }
  }, [activeTenant?.id]);

  useEffect(() => {
    loadBreakdown();
  }, [loadBreakdown]);

  function refreshAll() {
    refreshUsage();
    loadBreakdown();
  }

  const percent = usage?.percentUsed ?? 0;

  return (
    <>
      <PageHeader
        title="Storage usage"
        description="Storage used by this organization across all files and versions."
        actions={
          <Button variant="secondary" onClick={refreshAll} loading={usageLoading}>
            Refresh
          </Button>
        }
      />

      {!usage && usageLoading ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Loading storage usage</span>
        </div>
      ) : !usage ? (
        <ErrorState
          title="Could not load storage usage"
          message="Please try again."
          onRetry={refreshUsage}
        />
      ) : (
        <div className="space-y-6">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {activeTenant?.name || 'Organization'} storage
                </p>
                <p className="mt-1 text-3xl font-bold text-slate-900">
                  {formatBytes(usage.usedBytes)}{' '}
                  <span className="text-base font-medium text-slate-500">
                    of {formatBytes(usage.limitBytes)}
                  </span>
                </p>
              </div>
              <p className="text-2xl font-bold text-slate-900">{usage.percentUsed}%</p>
            </div>
            <ProgressBar percent={percent} className="mt-4 h-3" />
            <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
              <span>Used: {formatBytes(usage.usedBytes)}</span>
              <span>Remaining: {formatBytes(usage.remainingBytes)}</span>
            </div>
            {percent >= 100 ? (
              <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                Storage is full. Delete files or old versions to free space before uploading more.
              </p>
            ) : percent > 80 ? (
              <p className="mt-3 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">
                Storage is above 80 percent. Delete files you no longer need to make room.
              </p>
            ) : null}
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Limit</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {formatBytes(usage.limitBytes)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Used</p>
              <p className="mt-1 text-xl font-bold text-slate-900">
                {formatBytes(usage.usedBytes)}
              </p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Files</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{usage.filesCount}</p>
            </Card>
            <Card className="p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Stored versions
              </p>
              <p className="mt-1 text-xl font-bold text-slate-900">{usage.versionsCount}</p>
            </Card>
          </div>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">Storage by file type</h2>
            {breakdownError ? (
              <p role="alert" className="mt-2 text-sm text-red-600">
                Could not load the chart. {breakdownError.message}
              </p>
            ) : !breakdown ? (
              <div className="mt-4 flex items-center gap-2 text-sm text-slate-500">
                <Spinner className="h-4 w-4" />
                Loading chart…
              </div>
            ) : breakdown.totalBytes === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No files stored yet.</p>
            ) : (
              <>
                <div className="mt-4 space-y-3">
                  {breakdown.byType.map((row) => {
                    const pct = (row.bytes / breakdown.totalBytes) * 100;
                    return (
                      <div key={row.ext}>
                        <div className="flex justify-between gap-2 text-xs text-slate-600">
                          <span className="font-semibold uppercase tracking-wide text-slate-700">
                            {row.ext}
                          </span>
                          <span>
                            {formatBytes(row.bytes)} · {row.versions}{' '}
                            version{row.versions === 1 ? '' : 's'}
                          </span>
                        </div>
                        <div
                          className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
                          role="img"
                          aria-label={`${row.ext.toUpperCase()}: ${formatBytes(row.bytes)}`}
                        >
                          <div
                            className={`h-full rounded-full ${TYPE_COLORS[row.ext] || 'bg-slate-400'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {breakdown.topFiles.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Top files by stored size
                    </h3>
                    <div className="mt-3 space-y-2">
                      {breakdown.topFiles.map((f) => {
                        const pct = (f.bytes / breakdown.totalBytes) * 100;
                        return (
                          <div key={f.file_id} className="flex items-center gap-3 text-sm">
                            <span
                              className="w-36 shrink-0 truncate text-slate-700"
                              title={f.name}
                            >
                              {f.name}
                            </span>
                            <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-slate-100">
                              <div
                                className="h-full rounded-full bg-blue-500"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-20 shrink-0 text-right text-xs text-slate-500">
                              {formatBytes(f.bytes)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold text-slate-900">How storage is counted</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
              <li>Every stored version of every file counts toward the quota.</li>
              <li>
                A file keeps up to {config?.maxVersionsPerFile ?? 3} versions. Older versions
                are removed when a new one is added, and their space is freed.
              </li>
              <li>Deleting a file frees all of its versions right away.</li>
              <li>Uploads that do not fit are rejected with the exact used and remaining space.</li>
            </ul>
            <div className="mt-4">
              <Link to="/app/files" className="link text-sm">
                Manage files
              </Link>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
