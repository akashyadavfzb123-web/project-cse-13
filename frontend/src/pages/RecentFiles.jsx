import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import UploadButton from '../components/files/UploadButton.jsx';
import FileTable from '../components/files/FileTable.jsx';
import { apiRequest } from '../lib/api.js';
import { useTenant } from '../context/TenantContext.jsx';

export default function RecentFiles() {
  const { activeTenantId, setUsage, refreshUsage } = useTenant();
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    setLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/api/files/recent?tenant_id=${activeTenantId}`);
      setFiles(data.files || []);
    } catch (err) {
      setError(err.message || 'Could not load recent files.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId]);

  useEffect(() => {
    load();
  }, [load]);

  function handleDeleted(result) {
    setFiles((list) => list.filter((f) => f.id !== result.deleted_file_id));
    if (result.usage) setUsage(result.usage);
    else refreshUsage();
  }

  return (
    <>
      <PageHeader
        title="Recent files"
        description="The 20 files that changed most recently in this organization."
        actions={<UploadButton onUploaded={load} />}
      />

      {loading ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Loading recent files</span>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : files.length === 0 ? (
        <EmptyState
          icon="🕒"
          title="No recent files"
          description="Upload a file to see it here."
          action={<UploadButton onUploaded={load} />}
        />
      ) : (
        <FileTable files={files} onDeleted={handleDeleted} />
      )}
    </>
  );
}
