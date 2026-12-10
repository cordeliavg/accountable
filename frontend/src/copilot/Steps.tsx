/** The tools the Copilot used, as the app labels them (R58): a spinner, a check or a cross. */
import { Icon } from "../components/Icon";
import type { Step } from "./useConversation";

/** "Looked up deals: 6 found", with its count in mono. */
function Label({ text }: { text: string }) {
  const counted = /^(.*: )(\d[\d,]*)( .*)$/.exec(text);
  if (!counted) return <>{text}</>;
  return (
    <>
      {counted[1]}
      <span className="mono">{counted[2]}</span>
      {counted[3]}
    </>
  );
}

const STATES = { running: "Running", done: "Done", failed: "Failed" } as const;

export function Steps({ steps }: { steps: Step[] }) {
  if (steps.length === 0) return null;
  return (
    <ul className="copilot-steps">
      {steps.map((step) => (
        <li key={step.id} className={`step-${step.state}`}>
          <span className="step-icon" role="img" aria-label={STATES[step.state]}>
            {step.state === "running" ? (
              <span className="spinner" />
            ) : (
              <Icon name={step.state === "done" ? "check" : "close"} />
            )}
          </span>
          <span>
            <Label text={step.label} />
          </span>
        </li>
      ))}
    </ul>
  );
}
