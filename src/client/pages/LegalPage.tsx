import { Link } from 'react-router-dom';
import { Icon } from '../components/Icons';
import { useMeta, useTitle } from '../state';

export function LegalPage() {
  const { meta } = useMeta();
  useTitle(`Policy & Content | ${meta?.siteName ?? 'Loda Store'}`);

  return (
    <div className="container">
      <div className="page-head">
        <span className="eyebrow">Transparency first</span>
        <h1>Policy & Content</h1>
        <p>
          This page explains what is published on Loda Store, how we validate files, how to request removal, and what data we collect to improve the service.
        </p>
      </div>

      <div className="legal stack" style={{ gap: 18, paddingBottom: 20 }}>
        <div className="notice-box">
          <Icon name="shieldCheck" size={19} />
          <div>
            <strong>Core principle:</strong>{' '}
            {meta?.legalNotice ??
              'Only apps with redistribution permission or explicit authorization from the rights holder are published on Loda Store. All app names and logos belong to their respective developers, and all rights are reserved by their owners.'}
          </div>
        </div>

        <section className="card card-pad" id="policy">
          <h2 style={{ marginTop: 0 }}>Content Policy</h2>
          <p>
            {meta?.sourcePolicy ??
              'Loda Store does not host pirated, cracked, or modified apps without permission and does not generate links to unauthorized sources. Any IPA that fails structural validation or infringes copyright is rejected. To report content or request removal, contact the store administrator.'}
          </p>
          <ul>
            <li>We do not publish paid, cracked, or modified (Cracked / Modded / Patched) apps without written permission from the rights holder.</li>
            <li>We do not generate links to IPA files hosted on unauthorized external sources; distribution is served from store storage after upload and validation.</li>
            <li>The app must be owned by the developer or licensed for redistribution, and this must be stated in the license field.</li>
            <li>We reserve the right to reject or remove any app or release that violates this policy without prior notice.</li>
            <li>App names, logos, and trademarks belong to their owners; publishing them on Loda does not transfer any ownership rights.</li>
          </ul>
        </section>

        <section className="card card-pad" id="publish">
          <h2 style={{ marginTop: 0 }}>How is an app published on Loda?</h2>
          <p>
            Publishing is managed through the protected admin panel. Files are accepted only after passing technical checks, and no app is shown publicly until it is explicitly published.
          </p>
          <ul>
            <li><strong>Structural validation:</strong> The file must be a valid ZIP archive with a <span className="mono">.ipa</span> extension containing <span className="mono">Payload/&lt;Name&gt;.app/Info.plist</span>, within the allowed total size.</li>
            <li><strong>Bundle match:</strong> The bundle ID inside Info.plist must match the ID registered on the app page (CFBundleIdentifier).</li>
            <li><strong>File integrity:</strong> A SHA-256 hash is computed during upload and re-verified on the server for small files; the hash is recorded with the release.</li>
            <li><strong>Assets:</strong> The icon and screenshots (PNG/JPEG/WebP only) are uploaded through the admin panel and stored in R2.</li>
            <li><strong>Publishing:</strong> Publishing requires an icon and at least one published release. Apps can be unpublished or archived at any time.</li>
          </ul>
          <div className="notice-box" style={{ marginTop: 14 }}>
            <Icon name="key" size={18} />
            <div>
              <strong>Own an app and want to publish it?</strong> Contact the store administrator
              {meta?.contactUrl ? (
                <>
                  {' '}via <a href={meta.contactUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>contact channel</a>
                </>
              ) : (
                ' via the published contact channel'
              )}{' '}
              with proof of ownership or licensing. Requests are reviewed manually before the app page is created.
            </div>
          </div>
        </section>

        <section className="card card-pad" id="takedown">
          <h2 style={{ marginTop: 0 }}>Reporting Content & Takedown Requests</h2>
          <p>
            If you are a rights holder or authorized representative and believe an app, release, or image infringes your rights, you can request removal. We prioritize complete requests and take down disputed content within a reasonable time after verification.
          </p>
          <ul>
            <li>Identify the app name and page URL, or the release ID if available.</li>
            <li>State your capacity (owner / legal representative) and include supporting proof.</li>
            <li>Describe the right infringed (copyright, trademark, or other IP right) with enough detail to verify.</li>
            <li>Provide valid contact details and a good-faith statement that the use is unauthorized.</li>
          </ul>
          <p style={{ marginTop: 10 }}>
            {meta?.contactUrl ? (
              <>
                Send your request via{' '}
                <a href={meta.contactUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
                  official contact channel
                </a>
                . We keep a record of actions in the admin audit log.
              </>
            ) : (
              "Requests are sent through the store's official contact channel. We keep a record of actions in the admin audit log."
            )}
          </p>
        </section>

        <section className="card card-pad" id="privacy">
          <h2 style={{ marginTop: 0 }}>Privacy & Data</h2>
          <p>
            Loda Store is designed to use minimal data and does not use tracking, ads, or external scripts.
          </p>
          <ul>
            <li><strong>Public interface:</strong> No account is needed to browse the store or download apps, and we do not set tracking cookies.</li>
            <li><strong>Download stats:</strong> When a download starts, we record a timestamp, app and release IDs, country (from network headers), browser type, referrer, and a salted IP hash (SHA-256) solely for abuse prevention and analytics.</li>
            <li><strong>Admin panel:</strong> Uses a single secure <span className="mono">HttpOnly</span> session cookie, with session tokens stored salted on the server and a limited lifetime. Admin actions are recorded in an audit log.</li>
            <li><strong>Local preferences:</strong> Your dark/light theme choice is saved only in your browser's local storage.</li>
            <li><strong>Retention:</strong> Old download records and login attempts are cleaned up periodically according to the daily maintenance schedule.</li>
          </ul>
        </section>

        <section className="card card-pad" id="disclaimer">
          <h2 style={{ marginTop: 0 }}>Disclaimer</h2>
          <p>
            Loda Store is an independent distribution service and is not affiliated with Apple Inc. or the AltStore, SideStore, Feather, or ESign teams.
            Those tool names and marks belong to their owners. Sideloading may require periodic re-signing depending on the tool
            and certificate used, and compatibility depends on your device's OS version. You are responsible for using sideloading tools in accordance with
            applicable laws and terms of service.
          </p>
          <div className="row" style={{ marginTop: 16 }}>
            <Link to="/feeds" className="btn btn-primary">
              <Icon name="rss" size={17} />
              Go to Feeds
            </Link>
            <Link to="/apps" className="btn btn-ghost">
              <Icon name="grid" size={17} />
              Browse Apps
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
