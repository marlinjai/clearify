import React, { useState } from 'react';
import { Chevron, SchemaViewer } from './SchemaViewer.js';
import { Description } from './Description.js';

interface ResponseListProps {
  responses: Record<string, any>;
}

export function ResponseList({ responses }: ResponseListProps) {
  if (!responses || Object.keys(responses).length === 0) return null;

  const entries = Object.entries(responses).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="clearify-oa-block">
      <div className="clearify-oa-label">Responses</div>
      <div className="clearify-oa-box">
        {entries.map(([statusCode, response], i) => (
          <ResponseItem
            key={statusCode}
            statusCode={statusCode}
            response={response}
            defaultExpanded={i === 0 && statusCode.startsWith('2')}
          />
        ))}
      </div>
    </div>
  );
}

function ResponseItem({
  statusCode,
  response,
  defaultExpanded,
}: {
  statusCode: string;
  response: Record<string, any>;
  defaultExpanded: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const schema = response.content?.['application/json']?.schema;
  const hasDetails = !!(schema || response.description);

  // Only 1xx to 5xx have a colour of their own.
  const statusClass = /^[1-5]/.test(statusCode) ? ` clearify-status-${statusCode.charAt(0)}xx` : '';
  return (
    <div className="clearify-oa-response">
      <button
        type="button"
        onClick={hasDetails ? () => setExpanded(!expanded) : undefined}
        className={hasDetails ? 'clearify-response-row clearify-response-row--details' : 'clearify-response-row'}
        aria-expanded={hasDetails ? expanded : undefined}
      >
        {hasDetails && <Chevron open={expanded} />}
        <span className={`clearify-oa-status${statusClass}`}>{statusCode}</span>
        <Description of={response} inline noLinks className="clearify-oa-response-desc" />
      </button>

      {expanded && hasDetails && (
        <div className="clearify-oa-response-body">
          {schema && <SchemaViewer schema={schema} />}
        </div>
      )}
    </div>
  );
}
