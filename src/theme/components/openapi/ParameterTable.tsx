import React from 'react';
import { Description } from './Description.js';

interface Parameter {
  name: string;
  in: string;
  required?: boolean;
  schema?: Record<string, any>;
  description?: string;
  deprecated?: boolean;
}

interface ParameterTableProps {
  parameters: Parameter[];
}

const LOCATION_ORDER = ['path', 'query', 'header', 'cookie'];

export function ParameterTable({ parameters }: ParameterTableProps) {
  if (!parameters || parameters.length === 0) return null;

  // Group by location
  const grouped = new Map<string, Parameter[]>();
  for (const param of parameters) {
    const loc = param.in ?? 'query';
    const existing = grouped.get(loc);
    if (existing) existing.push(param);
    else grouped.set(loc, [param]);
  }

  const sortedGroups = [...grouped.entries()].sort(
    ([a], [b]) => LOCATION_ORDER.indexOf(a) - LOCATION_ORDER.indexOf(b)
  );

  return (
    <div className="clearify-oa-block">
      {sortedGroups.map(([location, params]) => (
        <div key={location} className="clearify-oa-group">
          <div className="clearify-oa-label">{location} parameters</div>
          <div className="clearify-oa-box">
            {params.map((param) => (
              <div key={param.name} className="clearify-param-row">
                <div className="clearify-oa-row">
                  <span className={param.deprecated ? 'clearify-oa-name clearify-oa-deprecated-text' : 'clearify-oa-name'}>{param.name}</span>
                  {param.schema?.type && <span className="clearify-oa-param-type">{param.schema.type}</span>}
                  {param.required && <span className="clearify-required-badge">required</span>}
                  {param.deprecated && <span className="clearify-oa-muted">deprecated</span>}
                </div>
                <Description of={param} className="clearify-oa-desc" />
                {param.schema?.enum && (
                  <div className="clearify-oa-chips">
                    {param.schema.enum.map((val: any, j: number) => (
                      <span key={j} className="clearify-oa-enum">{String(val)}</span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
