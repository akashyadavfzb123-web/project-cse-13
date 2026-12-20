// Storage bar: blue, orange above 80 percent, red at 100 percent.
export default function ProgressBar({ percent = 0, className = '' }) {
  const value = Math.max(0, Math.min(100, Number(percent) || 0));
  const color =
    value >= 100 ? 'bg-red-500' : value > 80 ? 'bg-orange-500' : 'bg-blue-600';
  return (
    <div
      className={`h-2.5 w-full overflow-hidden rounded-full bg-slate-200 ${className}`}
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Storage used"
    >
      <div
        className={`h-full rounded-full transition-all ${color}`}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}
