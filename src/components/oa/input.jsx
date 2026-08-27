"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * OA Input & Textarea
 * Ink-derived border, squircle radius, and indigo focus ring.
 */

const INPUT_BASE =
  "w-full rounded-xl border border-input bg-card text-foreground transition-all duration-150 " +
  "placeholder:text-muted-foreground outline-none " +
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/40 " +
  "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-muted/40 " +
  "aria-[invalid=true]:border-destructive aria-[invalid=true]:focus-visible:ring-destructive/30";

const INPUT_SIZES = {
  sm: "h-8 px-2.5 text-xs",
  md: "h-9 px-3 text-sm",
  lg: "h-11 px-3.5 text-base",
};

export const Input = React.forwardRef(function Input(
  {
    className,
    type = "text",
    size = "md",
    icon: Icon,
    iconRight: IconRight,
    error,
    disabled,
    ...props
  },
  ref
) {
  if (Icon || IconRight) {
    return (
      <div className="relative flex w-full items-center">
        {Icon ? (
          <div className="pointer-events-none absolute left-3 flex items-center text-muted-foreground">
            <Icon className="size-4 shrink-0" aria-hidden="true" />
          </div>
        ) : null}
        <input
          ref={ref}
          type={type}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          className={cn(
            INPUT_BASE,
            INPUT_SIZES[size],
            Icon && "pl-9",
            IconRight && "pr-9",
            className
          )}
          {...props}
        />
        {IconRight ? (
          <div className="pointer-events-none absolute right-3 flex items-center text-muted-foreground">
            <IconRight className="size-4 shrink-0" aria-hidden="true" />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <input
      ref={ref}
      type={type}
      disabled={disabled}
      aria-invalid={Boolean(error) || undefined}
      className={cn(INPUT_BASE, INPUT_SIZES[size], className)}
      {...props}
    />
  );
});

export const Textarea = React.forwardRef(function Textarea(
  { className, rows = 3, error, disabled, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      disabled={disabled}
      aria-invalid={Boolean(error) || undefined}
      className={cn(
        INPUT_BASE,
        "min-h-[80px] p-3 text-sm resize-y leading-relaxed",
        className
      )}
      {...props}
    />
  );
});

export function Label({ className, children, required, htmlFor, ...props }) {
  return (
    <label
      htmlFor={htmlFor}
      className={cn("block text-xs font-medium text-foreground select-none", className)}
      {...props}
    >
      {children}
      {required ? <span className="ml-1 text-destructive" aria-hidden="true">*</span> : null}
    </label>
  );
}

export function FormField({
  label,
  htmlFor,
  required,
  error,
  helper,
  children,
  className,
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label ? (
        <Label htmlFor={htmlFor} required={required}>
          {label}
        </Label>
      ) : null}
      {children}
      {error ? (
        <p className="text-xs text-destructive font-medium" role="alert">
          {error}
        </p>
      ) : helper ? (
        <p className="text-xs text-muted-foreground">{helper}</p>
      ) : null}
    </div>
  );
}
