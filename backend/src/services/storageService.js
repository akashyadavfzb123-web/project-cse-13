import { env } from '../config/env.js';
import { supabaseAdmin } from '../lib/supabase.js';
import { internalError } from '../lib/httpError.js';

function bucket() {
  return supabaseAdmin.storage.from(env.storageBucket);
}

// Object path: <tenant_id>/<file_id>/<version_id>.<ext>
export async function uploadObject(storagePath, buffer, contentType) {
  const { error } = await bucket().upload(storagePath, buffer, {
    contentType,
    upsert: false,
    cacheControl: 'no-store',
  });
  if (error) {
    throw internalError('Could not store the file. Please try again.');
  }
}

export async function removeObjects(storagePaths) {
  if (!storagePaths || storagePaths.length === 0) return;
  for (let i = 0; i < storagePaths.length; i += 100) {
    const batch = storagePaths.slice(i, i + 100);
    const { error } = await bucket().remove(batch);
    if (error) {
      throw internalError('Could not delete the stored file. Please try again.');
    }
  }
}

export async function downloadObject(storagePath) {
  const { data, error } = await bucket().download(storagePath);
  if (error || !data) {
    throw internalError('Could not read the stored file. Please try again.');
  }
  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
