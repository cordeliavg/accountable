import type { FieldErrors, FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError, errorMessage } from "../../api/client";

/**
 * Puts the server's errors beside the fields they name. `names` maps an API field to
 * the form's field where they differ (value_cents is typed as "value").
 * Returns a message for anything that isn't about a field.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldsInForm: string[],
  names: Record<string, string> = {},
): string | null {
  if (!(error instanceof ApiError) || Object.keys(error.fields).length === 0) return errorMessage(error);
  let other: string | null = null;
  let first = true;
  for (const [apiField, message] of Object.entries(error.fields)) {
    const formField = names[apiField] ?? apiField;
    if (fieldsInForm.includes(formField)) {
      setError(formField as Path<T>, { type: "server", message }, { shouldFocus: first });
      first = false;
    } else {
      other = message;
    }
  }
  return other;
}

/**
 * Shows a failed save: the server's errors beside their fields, and anything else as the
 * form's own error (`root.server`, read with `formError`). Opening the form again resets
 * it, which clears both.
 */
export function showServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fieldsInForm: string[],
  names: Record<string, string> = {},
): void {
  const message = applyServerErrors(error, setError, fieldsInForm, names);
  if (message !== null) setError("root.server", { type: "server", message });
}

/** The form's own error from the last save, if any. */
export const formError = (errors: FieldErrors): string | undefined => errors.root?.server?.message;

/** An optional text field: blank means no value. */
export const blankToNull = (value: string | undefined | null) => {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
};

/** A "YYYY-MM-DDTHH:mm" value for a datetime-local input, in local time. */
export function toLocalInput(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** The same rule as the backend's email check, close enough for the browser. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
