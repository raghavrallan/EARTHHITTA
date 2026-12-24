"use client";

interface ConfirmSubmitProps {
  label: string;
  message: string;
  className: string;
  ariaLabel?: string;
}

export function ConfirmSubmit({ label, message, className, ariaLabel }: ConfirmSubmitProps) {
  return (
    <button
      type="submit"
      className={className}
      aria-label={ariaLabel}
      onClick={(event) => {
        if (!window.confirm(message)) {
          event.preventDefault();
        }
      }}
    >
      {label}
    </button>
  );
}
