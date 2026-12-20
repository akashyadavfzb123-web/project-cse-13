import { useCallback, useEffect, useState } from 'react';
import PageHeader from '../components/ui/PageHeader.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import Button from '../components/ui/Button.jsx';
import UploadButton from '../components/files/UploadButton.jsx';
import FileTable from '../components/files/FileTable.jsx';
import { apiRequest } from '../lib/api.js';
import { useConfig } from '../lib/useConfig.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

const SORT_OPTIONS = [
  { value: 'recent', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'name', label: 'Name (A to Z)' },
  { value: 'size', label: 'Largest first' },
];

export default function AllFiles() {
  const { activeTenantId, setUsage, refreshUsage } = useTenant();
  const config = useConfig();
  const toast = useToast();

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('recent');

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setType('');
    setSort('recent');
    setSearch('');
    setDebouncedSearch('');
  }, [activeTenantId]);

  const load = useCallback(async () => {
    if (!activeTenantId) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ tenant_id: activeTenantId, sort });
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (type) params.set('type', type);
      const data = await apiRequest(`/api/files?${params.toString()}`);
      setFiles(data.files || []);
    } catch (err) {
      setError(err.message || 'Could not load files.');
    } finally {
      setLoading(false);
    }
  }, [activeTenantId, debouncedSearch, type, sort]);

  useEffect(() => {
    load();
  }, [load]);

  function handleDeleted(result) {
    setFiles((list) => list.filter((f) => f.id !== result.deleted_file_id));
    if (result.usage) setUsage(result.usage);
    else refreshUsage();
  }

  const hasFilters = Boolean(debouncedSearch || type);

  function clearFilters() {
    setSearch('');
    setDebouncedSearch('');
    setType('');
    setSort('recent');
  }

  return (
    <>
      <PageHeader
        title="All files"
        description="Search, filter and manage files in this organization."
        actions={<UploadButton onUploaded={load} />}
      />

      <div className="card mb-4 p-4">
        <div className="grid gap-3 md:grid-cols-12">
          <div className="md:col-span-6">
            <label htmlFor="search-files" className="label">
              Search by file name
            </label>
            <input
              id="search-files"
              type="search"
              className="input"
              placeholder="Search files…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="md:col-span-3">
            <label htmlFor="filter-type" className="label">
              File type
            </label>
            <select
              id="filter-type"
              className="input"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All types</option>
              {(config?.allowedExtensions || ['pdf', 'png', 'jpg', 'docx']).map((ext) => (
                <option key={ext} value={ext}>
                  {ext.toUpperCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <label htmlFor="sort-files" className="label">
              Sort
            </label>
            <select
              id="sort-files"
              className="input"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <Button size="sm" variant="ghost" onClick={clearFilters}>
              Clear filters
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-blue-600">
          <Spinner className="h-7 w-7" />
          <span className="sr-only">Loading files</span>
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : files.length === 0 ? (
        hasFilters ? (
          <EmptyState
            icon="🔍"
            title="No files match your search"
            description="Try a different name, file type or sort order."
            action={
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon="📁"
            title="This organization has no files yet"
            description="Upload a PDF, PNG, JPG or DOCX file to get started."
            action={<UploadButton onUploaded={load} />}
          />
        )
      ) : (
        <>
          <FileTable files={files} onDeleted={handleDeleted} />
          <p className="mt-3 text-xs text-slate-500">
            {files.length} file{files.length === 1 ? '' : 's'} shown
            {debouncedSearch ? ` for "${debouncedSearch}"` : ''}.
          </p>
        </>
      )}
    </>
  );
}
