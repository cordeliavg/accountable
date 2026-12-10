import { Link } from "react-router";

import { PageHeader } from "./PageHeader";

export function MissingRecord({ word, to, section }: { word: string; to: string; section: string }) {
  return (
    <>
      <PageHeader title={`This ${word} doesn't exist`} />
      <div>
        <Link to={to} className="link">
          Back to {section}
        </Link>
      </div>
    </>
  );
}
