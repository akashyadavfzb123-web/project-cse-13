import { forwardRef } from 'react';

export const Input = forwardRef(function Input(
  { label, error, hint, id, className = '', ...props },
  ref,
) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      <input
        ref={ref}
        id={id}
        className={`input ${error ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : ''}`}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      />
      {hint && !error && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
});

export const Select = forwardRef(function Select(
  { label, error, id, className = '', children, ...props },
  ref,
) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      <select ref={ref} id={id} className="input" {...props}>
        {children}
      </select>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
});

export const Textarea = forwardRef(function Textarea(
  { label, error, id, className = '', ...props },
  ref,
) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      <textarea ref={ref} id={id} className="input min-h-[90px]" {...props} />
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
    </div>
  );
});
