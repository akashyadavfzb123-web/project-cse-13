import { useRef, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import { apiRequest } from '../../lib/api.js';
import { useConfig } from '../../lib/useConfig.js';
import { useToast } from '../../context/ToastContext.jsx';
import { useTenant } from '../../context/TenantContext.jsx';
import { formatBytes } from '../../lib/format.js';

export default function UploadButton({ tenantId: tenantIdProp, onUploaded, label = 'Upload file' }) {
  const tenantCtx = useTenant();
  const tenantId = tenantIdProp || tenantCtx.activeTenantId;
  const toast = useToast();
  const config = useConfig();
  const { setUsage } = tenantCtx;

  const [open, setOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef(null);

  const accept = config?.allowedExtensions?.map((e) => `.${e}`).join(',') || undefined;
  const typesLabel = config?.allowedExtensions
    ? config.allowedExtensions.map((e) => e.toUpperCase()).join(', ')
    : 'PDF, PNG, JPG, DOCX';

  function reset() {
    setFile(null);
    setError('');
    if (inputRef.current) inputRef.current.value = '';
  }

  function close() {
    if (uploading) return;
    setOpen(false);
    reset();
  }

  async function handleUpload(event) {
    event.preventDefault();
    if (!file) {
      setError('Choose a file first.');
      return;
    }
    setError('');
    setUploading(true);
    try {
      const form = new FormData();
      form.append('tenant_id', tenantId);
      form.append('file', file);
      const result = await apiRequest('/api/files', { method: 'POST', body: form });
      if (result.usage) setUsage(result.usage);
      const baseMessage = result.is_new_version
        ? `New version of ${result.file.name} uploaded.`
        : `${result.file.name} uploaded.`;
      toast.success(
        result.deduplicated
          ? `${baseMessage} Same content was already stored, so no extra space was used.`
          : baseMessage,
      );
      setOpen(false);
      reset();
      onUploaded?.(result);
    } catch (err) {
      if (err.code === 'QUOTA_EXCEEDED') {
        setError(
          `${err.message} You tried to upload ${formatBytes(err.details.requested_bytes)}.`,
        );
      } else {
        setError(err.message || 'Upload failed. Please try again.');
      }
    } finally {
      setUploading(false);
    }
  }

  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      <Modal
        open={open}
        onClose={close}
        title="Upload a file"
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={uploading}>
              Cancel
            </Button>
            <Button onClick={handleUpload} loading={uploading}>
              Upload
            </Button>
          </>
        }
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label htmlFor="upload-file" className="label">
              Choose a file
            </label>
            <input
              ref={inputRef}
              id="upload-file"
              type="file"
              accept={accept}
              onChange={(e) => {
                setFile(e.target.files?.[0] || null);
                setError('');
              }}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-blue-700 hover:file:bg-blue-100"
            />
            <p className="mt-2 text-xs text-slate-500">
              Allowed types: {typesLabel}. Maximum size: {config ? formatBytes(config.storageQuotaBytes) : 'the plan quota'}.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Uploading a file with the same name makes a new version. The oldest version is removed when there are more than {config?.maxVersionsPerFile ?? 3} versions.
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          )}
        </form>
      </Modal>
    </>
  );
}
