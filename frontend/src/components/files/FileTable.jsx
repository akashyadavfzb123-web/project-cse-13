import { useState } from 'react';
import { Link } from 'react-router-dom';
import FileIcon from './FileIcon.jsx';
import Button from '../ui/Button.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import ShareDialog from './ShareDialog.jsx';
import { apiRequest, apiDownload, saveBlob } from '../../lib/api.js';
import { formatBytes, formatRelative } from '../../lib/format.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useTenant } from '../../context/TenantContext.jsx';

export default function FileTable({ files, onDeleted }) {
  const toast = useToast();
  const { activeTenantId } = useTenant();
  const [downloadingId, setDownloadingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [shareTarget, setShareTarget] = useState(null);

  async function handleDownload(file) {
    setDownloadingId(file.id);
    try {
      const { blob, fileName } = await apiDownload(`/api/files/${file.id}/download`, file.name);
      saveBlob(blob, fileName);
      toast.success(`Downloaded ${file.name}.`);
    } catch (err) {
      toast.error(err.message || 'Download failed.');
    } finally {
      setDownloadingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await apiRequest(`/api/files/${deleteTarget.id}`, { method: 'DELETE' });
      toast.success(`${deleteTarget.name} was deleted.`);
      setDeleteTarget(null);
      onDeleted?.(result, deleteTarget);
    } catch (err) {
      toast.error(err.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  }

  if (!files || files.length === 0) return null;

  return (
    <>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50">
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Size</th>
                <th className="hidden px-4 py-3 md:table-cell">Uploaded by</th>
                <th className="hidden px-4 py-3 sm:table-cell">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {files.map((file) => (
                <tr key={file.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <FileIcon ext={file.ext} />
                      <div className="min-w-0">
                        <Link
                          to={`/app/files/${file.id}`}
                          state={{ tenantId: activeTenantId }}
                          className="block max-w-[220px] truncate font-medium text-slate-900 hover:text-blue-700 hover:underline sm:max-w-xs"
                          title={file.name}
                        >
                          {file.name}
                        </Link>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 uppercase text-slate-600">{file.ext}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                    {formatBytes(file.size_bytes)}
                  </td>
                  <td className="hidden px-4 py-3 text-slate-600 md:table-cell">
                    {file.uploaded_by_name || '—'}
                  </td>
                  <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 sm:table-cell">
                    {formatRelative(file.updated_at)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleDownload(file)}
                        loading={downloadingId === file.id}
                      >
                        Download
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setShareTarget(file)}
                      >
                        Share
                      </Button>
                      {onDeleted && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => setDeleteTarget(file)}
                        >
                          Delete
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

      <ShareDialog
        open={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        file={shareTarget}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete file"
        message={
          deleteTarget
            ? `Delete ${deleteTarget.name}? All versions and stored data will be removed. This cannot be undone.`
            : ''
        }
        confirmLabel="Delete file"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
}
