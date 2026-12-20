const STYLES = {
  pdf: 'bg-red-100 text-red-700',
  png: 'bg-emerald-100 text-emerald-700',
  jpg: 'bg-amber-100 text-amber-800',
  docx: 'bg-blue-100 text-blue-700',
};

export default function FileIcon({ ext, className = '' }) {
  const key = String(ext || '').toLowerCase();
  return (
    <span
      className={`inline-flex h-8 w-10 shrink-0 items-center justify-center rounded-md text-[10px] font-bold uppercase ${STYLES[key] || 'bg-slate-100 text-slate-600'} ${className}`}
      aria-hidden="true"
    >
      {key || 'FILE'}
    </span>
  );
}
