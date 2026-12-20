import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import PageHeader from '../components/ui/PageHeader.jsx';
import Card from '../components/ui/Card.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import Button from '../components/ui/Button.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import FileIcon from '../components/files/FileIcon.jsx';
import UploadButton from '../components/files/UploadButton.jsx';
import ShareDialog from '../components/files/ShareDialog.jsx';
import { apiRequest, apiDownload, saveBlob } from '../lib/api.js';
import { formatBytes, formatDate, formatRelative } from '../lib/format.js';
import { useTenant } from '../context/TenantContext.jsx';
import { useToast } from '../context/ToastContext.jsx';

function Row({ label, children }) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 py-3 sm:flex-row sm:items-center">
      <dt className="w-40 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="min-w-0 break-words text-sm text-slate-800">{children}</dd>
    </div>
  );
}

export default function FileDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { setUsage, refreshUsage } = useTenant();

  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/api/files/${id}`);
      setFile(data.file);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Free the browser object URL when the preview closes or the page changes.
  useEffect(() => {
    return () => {
      if (preview?.url) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  async function togglePreview() {
    if (preview) {
      setPreview(null);
      return;
    }
    if (!file) return;
    setPreviewLoading(true);
    try {
      const res = await apiRequest(`/api/files/${file.id}/download`, {
        responseType: 'blob',
      });
      const blob = await res.blob();
      setPreview({ url: URL.createObjectURL(blob), ext: file.ext });
    } catch (err) {
      toast.error(err.message || 'Could not load the preview.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleDownload() {
    if (!file) return;
    setDownloading(true);
    try {
      const { blob, fileName } = await apiDownload(`/api/files/${file.id}/download`, file.name);
      saveBlob(blob, fileName);
      toast.success(`Downloaded ${file.name}.`);
    } catch (err) {
      toast.error(err.message || 'Download failed.');
    } finally {
      setDownloading(false);
    }
  }

  async function handleDelete() {
    if (!file) return;
    setDeleting(true);
    try {
      const result = await apiRequest(`/api/files/${file.id}`, { method: 'DELETE' });
      toast.success(`${result.deleted_name || file.name} was deleted.`);
      if (result.usage) setUsage(result.usage);
      else refreshUsage();
      setConfirmDelete(false);
      navigate('/app/files', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16 text-blue-600">
        <Spinner className="h-7 w-7" />
        <span className="sr-only">Loading file</span>
      </div>
    );
  }

  if (error || !file) {
    return (
      <>
        <PageHeader title="File details" />
        <ErrorState
          title={error?.status === 404 ? 'File not found' : 'Could not load the file'}
          message={
            error?.status === 404
              ? 'This file does not exist in this organization or was deleted.'
              : error?.message || 'Please try again.'
          }
          onRetry={error?.status === 404 ? undefined : load}
        />
        <div className="mt-4">
          <Link to="/app/files" className="link text-sm">
            ← Back to all files
          </Link>
        </div>
      </>
    );
  }

  const canPreview = ['pdf', 'png', 'jpg'].includes(file.ext);

  return (
    <>
      <PageHeader
        title="File details"
        description="Metadata and actions for this file."
        actions={
          <>
            <Button variant="secondary" onClick={handleDownload} loading={downloading}>
              Download
            </Button>
            <Button
              variant="danger"
              onClick={() => setConfirmDelete(true)}
            >
              Delete
            </Button>
          </>
        }
      />

      <div className="mb-4">
        <Link to="/app/files" className="link text-sm">
          ← Back to all files
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-start gap-3">
            <FileIcon ext={file.ext} className="h-11 w-14 text-xs" />
            <div className="min-w-0">
              <h2 className="break-all text-lg font-semibold text-slate-900">{file.name}</h2>
              <p className="text-xs text-slate-500">
                {file.ext?.toUpperCase()} · {formatBytes(file.size_bytes)}
              </p>
            </div>
          </div>

          <dl className="mt-5">
            <Row label="File type">{file.ext?.toUpperCase()} ({file.mime_type})</Row>
            <Row label="Size">{formatBytes(file.size_bytes)}</Row>
            <Row label="Uploaded by">{file.uploaded_by_name || 'Unknown user'}</Row>
            <Row label="Created">{formatDate(file.created_at)}</Row>
            <Row label="Last updated">
              {formatDate(file.updated_at)} ({formatRelative(file.updated_at)})
            </Row>
            <Row label="SHA-256">
              <span className="break-all font-mono text-xs">{file.latest_sha256 || '—'}</span>
            </Row>
          </dl>
        </Card>

        <Card className="h-fit p-5">
          <h2 className="text-sm font-semibold text-slate-900">Actions</h2>
          <div className="mt-4 space-y-2">
            <Button className="w-full" onClick={handleDownload} loading={downloading}>
              Download current version
            </Button>
            {canPreview ? (
              <Button
                variant="secondary"
                className="w-full"
                onClick={togglePreview}
                loading={previewLoading}
              >
                {preview ? 'Hide preview' : 'Preview file'}
              </Button>
            ) : (
              <p className="text-xs text-slate-500">
                Preview is available for PDF, PNG and JPG files.
              </p>
            )}
            <Button variant="secondary" className="w-full" onClick={() => setShareOpen(true)}>
              Share link
            </Button>
            <Link
              to={`/app/files/${file.id}/versions`}
              className="block w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-center text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Version history
            </Link>
            <UploadButton
              tenantId={file.tenant_id}
              label="Upload new file"
              onUploaded={() => load()}
            />
          </div>
          <p className="mt-4 text-xs text-slate-500">
            Uploading a file with the same name makes a new version of this file.
          </p>
        </Card>
      </div>

      {preview && (
        <Card className="mt-6 p-5">
          <h2 className="text-sm font-semibold text-slate-900">Preview</h2>
          {preview.ext === 'pdf' ? (
            <iframe
              title={`Preview of ${file.name}`}
              src={preview.url}
              className="mt-3 h-[480px] w-full rounded-lg border border-slate-200 bg-white"
            />
          ) : (
            <div className="mt-3 flex justify-center rounded-lg border border-slate-200 bg-slate-50 p-4">
              <img
                src={preview.url}
                alt={`Preview of ${file.name}`}
                className="max-h-[480px] w-auto max-w-full rounded"
              />
            </div>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Preview shows the current version of this file.
          </p>
        </Card>
      )}

      <ShareDialog open={shareOpen} onClose={() => setShareOpen(false)} file={file} />

      <ConfirmDialog
        open={confirmDelete}
        title="Delete file"
        message={`Delete ${file.name}? All versions and stored data will be removed. This cannot be undone.`}
        confirmLabel="Delete file"
        loading={deleting}
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </>
  );
}
