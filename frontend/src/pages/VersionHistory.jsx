import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import FileIcon from '../components/files/FileIcon.jsx';
import { apiRequest } from '../lib/api.js';
import { formatBytes, formatDate } from '../lib/format.js';
import { useConfig } from '../lib/useConfig.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

export default function VersionHistory() {
  const { id } = useParams();
  const config = useConfig();
  const toast = useToast();
  const { setUsage, refreshUsage } = useTenant();
  const [file, setFile] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [restoreTarget, setRestoreTarget] = useState(null);
  const [restoring, setRestoring] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [fileRes, versionsRes] = await Promise.all([
        apiRequest(`/api/files/${id}`),
        apiRequest(`/api/files/${id}/versions`),
      ]);
      setFile(fileRes.file);
      setVersions(versionsRes.versions || []);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleRestore() {
    if (!restoreTarget) return;
    setRestoring(true);
    try {
      const result = await apiRequest(
        `/api/files/${id}/versions/${restoreTarget.id}/restore`,
        { method: 'POST' },
      );
      toast.success(`Version v${restoreTarget.version_no} is now the current version.`);
      if (result.usage) setUsage(result.usage);
      else refreshUsage();
      setRestoreTarget(null);
      await load();
    } catch (err) {
      toast.error(err.message || 'Restore failed.');
    } finally {
      setRestoring(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-blue-600">
        <Spinner className="h-7 w-7" />
        <span className="sr-only">Loading versions</span>
      </div>
    );
  }

  if (error) {
    return (
      <>
        <PageHeader title="Version history" />
        <ErrorState
          title={error.status === 404 ? 'File not found' : 'Could not load version history'}
          message={
            error.status === 404
              ? 'This file does not exist in this organization or was deleted.'
              : error.message
          }
          onRetry={error.status === 404 ? undefined : load}
        />
        <div className="mt-4">
          <Link to="/app/files" className="link text-sm">
            ← Back to all files
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Version history"
        description={
          file
            ? `${file.name} keeps up to ${config?.maxVersionsPerFile ?? 3} versions. The oldest is removed when a new one is added.`
            : ''
        }
      />

      <div className="mb-4 flex flex-wrap gap-4 text-sm">
        <Link to={`/app/files/${id}`} className="link">
          ← Back to file details
        </Link>
        <Link to="/app/files" className="link">
          All files
        </Link>
      </div>

      <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
        Restoring an older version makes it the current version again. The version
        list and stored data stay the same.
      </div>

      {versions.length === 0 ? (
        <EmptyState
          icon="🕘"
          title="No versions found"
          description="This file has no stored versions."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="hidden px-4 py-3 md:table-cell">Uploaded by</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Uploaded</th>
                  <th className="hidden px-4 py-3 lg:table-cell">SHA-256</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {versions.map((version) => (
                  <tr key={version.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FileIcon ext={version.ext} />
                        <span className="font-medium text-slate-900">
                          v{version.version_no}
                        </span>
                        {version.is_current && <Badge variant="green">Current</Badge>}
                      </div>
                    </td>
                    <td className="px-4 py-3 uppercase text-slate-600">{version.ext}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {formatBytes(version.size_bytes)}
                    </td>
                    <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                      {version.uploaded_by_name || '—'}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 sm:table-cell">
                      {formatDate(version.created_at)}
                    </td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <span
                        className="font-mono text-xs text-slate-600"
                        title={version.sha256}
                      >
                        {version.sha256 ? `${version.sha256.slice(0, 12)}…` : '—'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end">
                        {version.is_current ? (
                          <span className="text-xs text-slate-400">Current</span>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setRestoreTarget(version)}
                          >
                            Restore
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore version"
        variant="primary"
        message={
          restoreTarget && file
            ? `Restore version v${restoreTarget.version_no} of ${file.name}? It becomes the current version right away.`
            : ''
        }
        confirmLabel="Restore version"
        loading={restoring}
        onConfirm={handleRestore}
        onClose={() => setRestoreTarget(null)}
      />
    </>
  );
}
