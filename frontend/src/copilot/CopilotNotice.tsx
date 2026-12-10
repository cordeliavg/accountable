/**
 * What's wrong, and warnings before the model runs out (R64, R65), above the message box: the
 * latest question's problem and the key's, once each, then the warnings.
 */
import type { CopilotProblem, CopilotStatus } from "../api/types";

export function CopilotNotice({ status, latest }: { status: CopilotStatus | undefined; latest?: CopilotProblem }) {
  const errors = [...new Set([latest?.message, status?.error?.message].filter((m): m is string => Boolean(m)))];
  return (
    <>
      {errors.map((error) => (
        <p key={error} className="formerror copilot-notice" role="alert">
          {error}
        </p>
      ))}
      {status?.warnings.map((warning) => (
        <p key={warning} className="copilot-warning copilot-notice">
          {warning}
        </p>
      ))}
    </>
  );
}
