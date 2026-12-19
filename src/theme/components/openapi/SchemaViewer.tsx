import React, { useState } from 'react';
import { Description } from './Description.js';

interface SchemaViewerProps {
  schema: Record<string, any>;
  name?: string;
  required?: boolean;
  defaultExpanded?: boolean;
  depth?: number;
}

export function SchemaViewer({
  schema,
  name,
  required = false,
  defaultExpanded = true,
  depth = 0,
}: SchemaViewerProps) {
  if (!schema || typeof schema !== 'object') return null;

  // A schema that contains itself is shown once; the repeat names it.
  const recursive = schema['x-clearify-recursive'];
  if (recursive) {
    const target = typeof recursive === 'string' ? recursive : 'the enclosing schema';
    const note = `Recursive: the same ${target} as above.`;
    const own = typeof schema.description === 'string' && schema.description.trim() ? schema.description : '';
    const marked: Record<string, any> = { ...schema, description: own ? `${own} ${note}` : note };
    // The Markdown of a description beside the reference, then the note.
    const html = schema['x-clearify-description-html'];
    if (own && typeof html === 'string') marked['x-clearify-description-html'] = `${html}<p>${escapeHtml(note)}</p>`;
    else if (!own) marked['x-clearify-description-html'] = `<p>${escapeHtml(note)}</p>`;
    else delete marked['x-clearify-description-html']; // plain text: the combined description
    if (name) return <SchemaProperty name={name} schema={marked} required={required} depth={depth} />;
    return (
      <div data-clearify-recursive={target} className="clearify-oa-schema-note">
        <TypeBadge type={marked.type} /> <Description of={marked} inline className="clearify-oa-inline-desc" />
      </div>
    );
  }

  // Handle oneOf / anyOf
  const variants = schema.oneOf ?? schema.anyOf;
  if (variants && Array.isArray(variants)) {
    return (
      <SchemaVariants
        variants={variants}
        label={schema.oneOf ? 'oneOf' : 'anyOf'}
        name={name}
        required={required}
        depth={depth}
      />
    );
  }

  // Handle array type
  if (schema.type === 'array' && schema.items) {
    return (
      <SchemaProperty name={name} schema={schema} required={required} depth={depth}>
        <SchemaViewer schema={schema.items} depth={depth + 1} defaultExpanded={depth < 2} />
      </SchemaProperty>
    );
  }

  // Handle object type (or object with properties)
  if (schema.type === 'object' || schema.properties) {
    const properties = schema.properties ?? {};
    const requiredProps: string[] = schema.required ?? [];

    if (Object.keys(properties).length === 0 && !name) {
      return (
        <div className="clearify-oa-empty">
          No properties defined
        </div>
      );
    }

    const propertyEntries = Object.entries(properties);

    // If this is a named property (nested object), wrap in collapsible
    if (name) {
      return (
        <SchemaProperty name={name} schema={schema} required={required} depth={depth}>
          <div className="clearify-oa-nest">
            {propertyEntries.map(([propName, propSchema]) => (
              <SchemaViewer
                key={propName}
                schema={propSchema as Record<string, any>}
                name={propName}
                required={requiredProps.includes(propName)}
                depth={depth + 1}
                defaultExpanded={depth < 1}
              />
            ))}
          </div>
        </SchemaProperty>
      );
    }

    // Top-level object — render properties directly
    return (
      <div>
        {propertyEntries.map(([propName, propSchema]) => (
          <SchemaViewer
            key={propName}
            schema={propSchema as Record<string, any>}
            name={propName}
            required={requiredProps.includes(propName)}
            depth={depth}
            defaultExpanded={depth < 2}
          />
        ))}
      </div>
    );
  }

  // Primitive type — render as leaf property
  if (name) {
    return <SchemaProperty name={name} schema={schema} required={required} depth={depth} />;
  }

  // Unnamed primitive (e.g., array items that are strings)
  return (
    <div className="clearify-oa-schema-note">
      <TypeBadge type={schema.type} format={schema.format} />
      {schema.description && (
        <Description of={schema} inline className="clearify-oa-inline-desc" />
      )}
    </div>
  );
}

/** A single property row with name, type, required badge, constraints, description */
function SchemaProperty({
  name,
  schema,
  required,
  depth,
  children,
}: {
  name?: string;
  schema: Record<string, any>;
  required: boolean;
  depth: number;
  children?: React.ReactNode;
}) {
  const hasChildren = !!children;
  const [expanded, setExpanded] = useState(depth < 2);

  return (
    <div className={depth === 0 ? 'clearify-oa-prop clearify-oa-prop--top' : 'clearify-oa-prop'}>
      <div
        className={hasChildren ? 'clearify-oa-prop-head clearify-oa-prop-head--toggle' : 'clearify-oa-prop-head'}
        onClick={hasChildren ? () => setExpanded(!expanded) : undefined}
      >
        {hasChildren && <Chevron open={expanded} offset />}
        <div className="clearify-oa-prop-main">
          <div className="clearify-oa-row">
            {name && <span className="clearify-oa-name">{name}</span>}
            <TypeBadge
              type={schema.type === 'array' ? `${schema.items?.type ?? 'any'}[]` : schema.type}
              format={schema.format}
            />
            {required && <span className="clearify-required-badge">required</span>}
            {schema.nullable && <span className="clearify-oa-muted">nullable</span>}
          </div>

          <Description of={schema} className="clearify-oa-desc" />

          {/* Constraints */}
          <SchemaConstraints schema={schema} />

          {/* Enum values */}
          {schema.enum && (
            <div className="clearify-oa-chips">
              {schema.enum.map((val: any, i: number) => (
                <span key={i} className="clearify-oa-enum">{String(val)}</span>
              ))}
            </div>
          )}

          {/* Example */}
          {schema.example !== undefined && (
            <div className="clearify-oa-example">
              Example: <code>{JSON.stringify(schema.example)}</code>
            </div>
          )}
        </div>
      </div>

      {/* Nested children */}
      {hasChildren && expanded && <div className="clearify-oa-children">{children}</div>}
    </div>
  );
}

/** The chevron of something that opens and closes. */
export function Chevron({ open, offset, size = 14, tag }: { open: boolean; offset?: boolean; size?: number; tag?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`clearify-oa-chevron${offset ? ' clearify-oa-chevron--offset' : ''}${tag ? ' clearify-oa-chevron--tag' : ''}`}
      data-open={open}
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function TypeBadge({ type, format }: { type?: string; format?: string }) {
  if (!type) return null;
  const label = format ? `${type}<${format}>` : type;
  return (
    <span className="clearify-oa-type">{label}</span>
  );
}

function SchemaConstraints({ schema }: { schema: Record<string, any> }) {
  const constraints: string[] = [];
  if (schema.minLength !== undefined) constraints.push(`minLength: ${schema.minLength}`);
  if (schema.maxLength !== undefined) constraints.push(`maxLength: ${schema.maxLength}`);
  if (schema.minimum !== undefined) constraints.push(`min: ${schema.minimum}`);
  if (schema.maximum !== undefined) constraints.push(`max: ${schema.maximum}`);
  if (schema.pattern !== undefined) constraints.push(`pattern: ${schema.pattern}`);
  if (schema.minItems !== undefined) constraints.push(`minItems: ${schema.minItems}`);
  if (schema.maxItems !== undefined) constraints.push(`maxItems: ${schema.maxItems}`);
  if (schema.uniqueItems) constraints.push('uniqueItems');
  if (schema.default !== undefined) constraints.push(`default: ${JSON.stringify(schema.default)}`);

  if (constraints.length === 0) return null;

  return (
    <div className="clearify-oa-chips clearify-oa-chips--tight">
      {constraints.map((c, i) => (
        <span key={i} className="clearify-oa-constraint">{c}</span>
      ))}
    </div>
  );
}

function SchemaVariants({
  variants,
  label,
  name,
  required,
  depth,
}: {
  variants: Record<string, any>[];
  label: string;
  name?: string;
  required: boolean;
  depth: number;
}) {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <div className={depth === 0 ? 'clearify-oa-prop clearify-oa-prop--top' : 'clearify-oa-prop'}>
      {name && (
        <div className="clearify-oa-variant-head">
          <span className="clearify-oa-name">{name}</span>
          <span className="clearify-oa-muted">{label}</span>
          {required && <span className="clearify-required-badge">required</span>}
        </div>
      )}
      <div className="clearify-oa-variant-tabs">
        {variants.map((v, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setActiveIndex(i)}
            className="clearify-oa-variant-tab"
            aria-pressed={i === activeIndex}
          >
            {v.title ?? v.type ?? `Option ${i + 1}`}
          </button>
        ))}
      </div>
      <div className="clearify-oa-nest">
        <SchemaViewer schema={variants[activeIndex]} depth={depth + 1} />
      </div>
    </div>
  );
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
