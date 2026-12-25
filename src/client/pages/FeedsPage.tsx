import { Link } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icons';
import { QrSvg } from '../lib/qr';
import { CopyButton, LoadingBlock } from '../components/ui';
import { useMeta, useTitle } from '../state';

interface ToolFeed {
  id: string;
  name: string;
  nameEn: string;
  icon: IconName;
  feedKind: 'altstore' | 'feather' | 'master';
  description: string;
  scheme?: (url: string) => string;
  schemeLabel?: string;
  note: string;
}

const TOOLS: ToolFeed[] = [
  {
    id: 'altstore',
    name: 'AltStore',
    nameEn: 'AltStore Classic',
    icon: 'shieldCheck',
    feedKind: 'altstore',
    description: 'Add the Loda Store source to AltStore to browse published apps and install them on your device.',
    scheme: (url) => `altstore://source?url=${encodeURIComponent(url)}`,
    schemeLabel: 'Add to AltStore',
    note: 'Open the link on an iPhone or iPad with AltStore installed. Make sure AltServer is set up on your computer.',
  },
  {
    id: 'sidestore',
    name: 'SideStore',
    nameEn: 'SideStore',
    icon: 'smartphone',
    feedKind: 'altstore',
    description: 'SideStore uses the same AltStore feed; use the same link to add the source.',
    scheme: (url) => `sidestore://source?url=${encodeURIComponent(url)}`,
    schemeLabel: 'Add to SideStore',
    note: 'Open the link in Safari on the device with SideStore installed.',
  },
  {
    id: 'feather',
    name: 'Feather',
    nameEn: 'Feather',
    icon: 'sparkles',
    feedKind: 'feather',
    description: 'The Feather/ESign-compatible feed shows Loda apps and their versions inside Feather.',
    scheme: (url) => `feather://source/${url}`,
    schemeLabel: 'Add to Feather',
    note: 'You can also copy the link and add it from the Sources tab in the app, or scan the QR code.',
  },
  {
    id: 'esign',
    name: 'ESign',
    nameEn: 'ESign',
    icon: 'package',
    feedKind: 'feather',
    description: 'Use the same Feather/ESign feed inside ESign to add Loda Store.',
    note: 'ESign has no documented URL scheme, so copy the link or scan the QR code and add it manually from the Sources menu in the app.',
  },
];

const STEPS = [
  {
    title: 'Choose your tool',
    text: 'AltStore, SideStore, Feather, and ESign all support standard JSON sources.',
  },
  {
    title: 'Add the source URL',
    text: 'Tap the quick-add button, copy the link, or scan the QR code from within the tool.',
  },
  {
    title: 'Browse Loda apps',
    text: 'Only published apps appear, with their latest version, compatibility info, and size.',
  },
  {
    title: 'Install the app',
    text: 'Select the app in your tool and start installing. Signing happens locally according to your tool settings.',
  },
];

export function FeedsPage() {
  const { meta, loading, error, refresh } = useMeta();
  useTitle(`Feeds | ${meta?.siteName ?? 'Loda Store'}`);

  const feeds = meta?.feeds;
  const feedUrl = (kind: ToolFeed['feedKind']) => (feeds ? feeds[kind] : '');
  const rawJson = (kind: ToolFeed['feedKind']) =>
    kind === 'master' ? feeds?.master ?? '' : kind === 'feather' ? feeds?.feather ?? '' : feeds?.altstore ?? '';

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">Sources ready for sideloading</span>
        <h1>Loda Store Feeds</h1>
        <p>
          AltStore, SideStore, Feather, and ESign feeds are generated directly from the published Loda catalog and update automatically whenever new releases are added.
          Choose your tool and add the source in one tap.
        </p>
      </div>

      {loading && !meta ? (
        <LoadingBlock label="Loading feeds…" />
      ) : error && !meta ? (
        <div className="empty" role="alert">
          <span className="empty-icon">
            <Icon name="alertTriangle" size={28} />
          </span>
          <h3>Failed to load feeds</h3>
          <p>{error}</p>
          <button type="button" className="btn btn-ghost" onClick={refresh}>
            <Icon name="refresh" size={16} />
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="notice-box" style={{ marginTop: 20 }}>
            <Icon name="shieldCheck" size={18} />
            <div>
              <strong>Trusted, up-to-date sources:</strong> All links below use HTTPS and are built from the current store domain
              {meta?.publicUrl ? <span className="mono"> ({meta.publicUrl})</span> : null}. No API keys or extra setup are needed on your device.
            </div>
          </div>

          <div className="feed-grid" style={{ marginTop: 20 }}>
            {TOOLS.map((tool) => {
              const url = feedUrl(tool.feedKind);
              const scheme = tool.scheme && url ? tool.scheme(url) : '';
              return (
                <article key={tool.id} id={tool.id} className="card card-pad feed-card">
                  <div className="feed-card-head">
                    <span className="feed-pill-icon">
                      <Icon name={tool.icon} size={22} />
                    </span>
                    <div>
                      <h2>{tool.name}</h2>
                      <p className="ltr" style={{ textAlign: 'right' }}>{tool.nameEn}</p>
                    </div>
                  </div>
                  <p className="feed-desc">{tool.description}</p>

                  <div className="feed-layout">
                    <div className="feed-main">
                      <div className="url-box">
                        <code title={url}>{url || '—'}</code>
                        {url ? <CopyButton value={url} className="btn btn-soft btn-sm" label="Copy link" /> : null}
                      </div>
                      <div className="feed-actions">
                        {scheme ? (
                          <a href={scheme} className="btn btn-primary btn-sm">
                            <Icon name="plus" size={16} />
                            {tool.schemeLabel}
                          </a>
                        ) : null}
                        {url ? (
                          <a
                            href={rawJson(tool.feedKind)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost btn-sm"
                          >
                            <Icon name="external" size={15} />
                            View JSON
                          </a>
                        ) : null}
                      </div>
                    </div>
                    {url ? (
                      <figure className="qr-box" style={{ margin: 0 }}>
                        <QrSvg value={url} label={`QR code for ${tool.name} link`} />
                        <figcaption>Scan to add the source</figcaption>
                      </figure>
                    ) : null}
                  </div>
                  <p className="field-hint">{tool.note}</p>
                </article>
              );
            })}
          </div>

          <section className="card card-pad" style={{ marginTop: 20 }}>
            <div className="row-between" style={{ marginBottom: 8 }}>
              <div>
                <span className="eyebrow">For developers & tools</span>
                <h2 style={{ fontSize: '1.2rem', marginTop: 2 }}>Unified Catalog (Master JSON)</h2>
              </div>
              <div className="row">
                {feeds?.master ? (
                  <>
                    <CopyButton value={feeds.master} className="btn btn-soft btn-sm" label="Copy catalog link" />
                    <a href={feeds.master} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
                      <Icon name="external" size={15} />
                      Open file
                    </a>
                  </>
                ) : null}
              </div>
            </div>
            <p className="feed-desc" style={{ marginTop: 4 }}>
              A single JSON file containing store metadata, apps, versions, download links, and license information, for custom integrations or auditing.
              Direct IPA download links go through the store download paths and count toward download stats.
            </p>
            {feeds?.master ? (
              <div className="url-box" style={{ marginTop: 12 }}>
                <code title={feeds.master}>{feeds.master}</code>
                <CopyButton value={feeds.master} className="btn btn-soft btn-sm" label="Copy" />
              </div>
            ) : null}
          </section>

          <section className="card card-pad" style={{ marginTop: 20 }}>
            <div className="editor-section-title">
              <Icon name="list" size={18} />
              How do you add the store to your tool?
            </div>
            <div className="steps">
              {STEPS.map((step) => (
                <div key={step.title} className="step">
                  <div>
                    <strong>{step.title}</strong>
                    <p>{step.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="notice-box" style={{ marginTop: 20, marginBottom: 12 }}>
            <Icon name="info" size={18} />
            <div>
              <strong>Important:</strong> Loda Store only distributes authorized apps and does not provide signing certificates or bypass Apple restrictions.
              Sideloading is your responsibility and takes place on your device; you may need to re-sign every 7 days depending on your tool.
              {meta?.compatibilityNotice ? ` ${meta.compatibilityNotice}` : ''}{' '}
              <Link to="/legal" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
                Read the full policy
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
