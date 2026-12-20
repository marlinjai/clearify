import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { OVERVIEW_SECTION_IDS, inlineParts, type Overview } from '../core/overview.js';

interface ModuleOverviewProps {
  overview: Overview;
  /** Written address to page address, resolved by the build. */
  links?: Record<string, string>;
}

type AnchorProps = { href: string; className: string; children: React.ReactNode } & React.AriaAttributes;

function Anchor({ href, className, children, ...aria }: AnchorProps) {
  if (href.startsWith('/') && !href.startsWith('//')) return <Link to={href} className={className} {...aria}>{children}</Link>;
  return <a href={href} className={className} {...aria}>{children}</a>;
}

/** A feature card: named by its title, its description read as a description. */
function FeatureCard({ title, description, href }: { title: string; description?: string; href: string }) {
  const id = useId();
  return (
    <Anchor href={href} className="clearify-overview-feature" aria-labelledby={`${id}-t`} aria-describedby={description ? `${id}-d` : undefined}>
      <span id={`${id}-t`} className="clearify-overview-feature-title">{title}</span>
      {description && <span id={`${id}-d`} className="clearify-overview-feature-description">{description}</span>}
    </Anchor>
  );
}

/** Empty targets for a section's older ids, so `#getting-access` still lands on Get access. */
function Aliases({ ids }: { ids: string[] }) {
  return (
    <>
      {ids.map((id) => (
        <span key={id} id={id} className="clearify-anchor-alias" />
      ))}
    </>
  );
}

/**
 * The fixed top of a product's overview page (`layout: overview`): what it
 * is, who it is for, where to start, what it does, and how to get it. The
 * page's own Markdown follows.
 */
export function ModuleOverview({ overview, links }: ModuleOverviewProps) {
  const to = (href: string) => links?.[href] ?? href;
  return (
    <div className="clearify-overview">
      <h1>{overview.title}</h1>
      <p className="clearify-overview-summary">{overview.summary}</p>
      <p className="clearify-overview-audience">
        <span className="clearify-overview-label">For</span> {overview.audience}
      </p>
      <div className="clearify-overview-actions">
        <Anchor href={to(overview.quickstart)} className="clearify-overview-action clearify-overview-action--primary">
          Quickstart
        </Anchor>
        <Anchor href={to(overview.reference)} className="clearify-overview-action">
          Reference
        </Anchor>
      </div>

      <h2 id={OVERVIEW_SECTION_IDS.features}>
        <Aliases ids={overview.anchors.features} />
        Features
      </h2>
      <ul className="clearify-overview-features">
        {overview.features.map((feature, i) => (
          <li key={`${i} ${feature.title}`}>
            <FeatureCard title={feature.title} description={feature.description} href={to(feature.href)} />
          </li>
        ))}
      </ul>

      <h2 id={OVERVIEW_SECTION_IDS.access}>
        <Aliases ids={overview.anchors.access} />
        Get access
      </h2>
      {overview.access.split(/\n\s*\n/).map((paragraph, i) => (
        <p key={i}>
          {inlineParts(paragraph).map((part, j) =>
            part.kind === 'link' ? (
              <Anchor key={j} href={to(part.href)} className="clearify-overview-access-link">
                {part.text}
              </Anchor>
            ) : part.kind === 'code' ? (
              <code key={j}>{part.value}</code>
            ) : (
              <React.Fragment key={j}>{part.value}</React.Fragment>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
