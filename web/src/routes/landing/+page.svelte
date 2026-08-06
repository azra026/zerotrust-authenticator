<svelte:head>
  <title>ZTAuth · Privacy-first authenticator</title>
  <meta
    name="description"
    content="ZTAuth generates two-factor authentication codes and protects your encrypted authenticator vault."
  />
  <meta name="robots" content="index, follow" />
</svelte:head>

<div class="landing-shell">
  <header class="landing-header">
    <a class="brand" href="/" aria-label="ZTAuth home">
      <img src="/zt-auth-logo.svg" alt="" aria-hidden="true" />
      <span>ZTAuth</span>
    </a>

    <nav aria-label="Main navigation">
      <a href="#how-it-works">How it works</a>
      <a href="#data-use">Data use</a>
      <a href="/privacy">Privacy</a>
      <a class="header-cta" href="/">Open app</a>
    </nav>
  </header>

  <main>
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-copy">
        <p class="eyebrow">Privacy-first authentication</p>
        <h1 id="hero-title">Your codes.<br /><span>Your control.</span></h1>
        <p class="hero-summary">
          ZTAuth is an authenticator that generates time-based two-factor codes and protects them in an encrypted vault.
          Use a post-quantum key account or Google sign-in, with optional encrypted Google Drive sync.
        </p>
        <div class="hero-actions">
          <a class="button button-primary" href="/">Open ZTAuth</a>
          <a class="button button-secondary" href="#data-use">How your data is used</a>
        </div>
        <p class="hero-note">No login is required to read this page or our <a href="/privacy">Privacy Policy</a>.</p>
      </div>

      <div class="hero-card" aria-label="ZTAuth security summary">
        <div class="hero-card-mark">
          <img src="/zt-auth-logo.svg" alt="ZTAuth logo" />
        </div>
        <p class="card-label">ZTAuth vault</p>
        <strong>Encrypted before sync</strong>
        <div class="card-divider"></div>
        <div class="card-row">
          <span>Authentication</span>
          <span>Key or Google</span>
        </div>
        <div class="card-row">
          <span>Vault mirror</span>
          <span>Optional</span>
        </div>
        <div class="card-row">
          <span>Plaintext vault</span>
          <span>Not uploaded</span>
        </div>
      </div>
    </section>

    <section class="section feature-section" id="how-it-works" aria-labelledby="features-title">
      <div class="section-heading">
        <p class="eyebrow">Built for everyday security</p>
        <h2 id="features-title">A focused authenticator with a clear security model.</h2>
      </div>

      <div class="feature-grid">
        <article class="feature-card">
          <span class="feature-number">01</span>
          <h3>Generate codes</h3>
          <p>Import accounts by scanning an OTP QR code or entering an otpauth link and generate current TOTP codes in your browser.</p>
        </article>
        <article class="feature-card">
          <span class="feature-number">02</span>
          <h3>Protect the vault</h3>
          <p>Your authenticator entries are encrypted in the browser before the vault is saved. Categories and account management stay in one place.</p>
        </article>
        <article class="feature-card">
          <span class="feature-number">03</span>
          <h3>Recover deliberately</h3>
          <p>Key accounts use recovery credentials, while Google vaults use a recovery phrase to protect the vault key for another browser.</p>
        </article>
      </div>
    </section>

    <section class="section data-section" id="data-use" aria-labelledby="data-title">
      <div class="section-heading">
        <p class="eyebrow">Transparent data use</p>
        <h2 id="data-title">What ZTAuth requests, and why.</h2>
        <p class="section-summary">
          ZTAuth requests only the information needed to provide account access, encrypted vault storage, and optional synchronization.
        </p>
      </div>

      <div class="data-table" role="list">
        <div class="data-row data-heading" role="listitem">
          <span>Data or permission</span>
          <span>Purpose</span>
        </div>
        <div class="data-row" role="listitem">
          <strong>Google account details</strong>
          <span>Used to identify your account, create a session, and let you sign in again.</span>
        </div>
        <div class="data-row" role="listitem">
          <strong>Encrypted vault</strong>
          <span>Stored so your encrypted authenticator data can be retrieved and protected from conflicting writes.</span>
        </div>
        <div class="data-row" role="listitem">
          <strong>Google Drive app data</strong>
          <span>Used only when you opt in to sync an encrypted vault mirror in Google Drive's private app-data area.</span>
        </div>
        <div class="data-row" role="listitem">
          <strong>Technical request data</strong>
          <span>Used for operation, security monitoring, abuse prevention, troubleshooting, and audit records.</span>
        </div>
      </div>

      <p class="data-callout">
        ZTAuth does not use Google sign-in to read your general Google Drive files. Google Drive sync is optional, and the vault contents are encrypted before upload.
      </p>
    </section>

    <section class="section security-section" aria-labelledby="security-title">
      <div>
        <p class="eyebrow">Designed with boundaries in mind</p>
        <h2 id="security-title">Access and storage are separate decisions.</h2>
      </div>
      <div class="security-copy">
        <p>
          Google sign-in gives you account access; it does not by itself decrypt a wrapped Google vault in a new browser. A recovery phrase is required for that vault key, which means losing the phrase and the original browser can make recovery impossible.
        </p>
        <p>
          Keep recovery credentials offline and private. Read the full details in the <a href="/privacy">Privacy Policy</a> and <a href="/terms">Terms of Service</a>.
        </p>
      </div>
    </section>

    <section class="final-cta" aria-labelledby="cta-title">
      <p class="eyebrow">Start with ZTAuth</p>
      <h2 id="cta-title">Authentication should be simple to use and clear about trust.</h2>
      <a class="button button-primary" href="/">Open the app</a>
    </section>
  </main>

  <footer class="landing-footer">
    <div>
      <a class="brand footer-brand" href="/" aria-label="ZTAuth home">
        <img src="/zt-auth-logo.svg" alt="" aria-hidden="true" />
        <span>ZTAuth</span>
      </a>
      <p>Privacy-first two-factor authentication by Azra Labs.</p>
    </div>
    <nav aria-label="Footer navigation">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="mailto:hello@azralabs.tech">Contact</a>
      <a href="https://github.com/azra026/zerotrust-authenticator" target="_blank" rel="noopener noreferrer">GitHub</a>
    </nav>
  </footer>
</div>

<style>
  .landing-shell {
    min-height: 100dvh;
    background:
      radial-gradient(circle at 78% 9%, color-mix(in srgb, var(--surface-strong) 65%, transparent), transparent 26rem),
      var(--paper);
  }

  .landing-header,
  .landing-shell main,
  .landing-footer {
    width: min(100% - 3rem, 1120px);
    margin: 0 auto;
  }

  .landing-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 2rem;
    padding: 1.35rem 0;
    border-bottom: 1px solid var(--line);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--ink);
    font-weight: 800;
    letter-spacing: -0.03em;
    text-decoration: none;
  }

  .brand img {
    width: 2rem;
    height: 2rem;
    object-fit: contain;
  }

  .landing-header nav,
  .landing-footer nav {
    display: flex;
    align-items: center;
    gap: 1.25rem;
    color: var(--mute);
    font-size: 0.82rem;
  }

  .landing-header nav a,
  .landing-footer nav a {
    text-decoration: none;
  }

  .landing-header nav a:hover,
  .landing-footer nav a:hover,
  .hero-note a:hover,
  .security-copy a:hover {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .header-cta {
    padding: 0.6rem 0.9rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-full);
    color: var(--ink);
    font-weight: 700;
  }

  .hero {
    display: grid;
    grid-template-columns: minmax(0, 1.25fr) minmax(280px, 0.75fr);
    align-items: center;
    gap: clamp(3rem, 9vw, 8rem);
    min-height: 620px;
    padding: 6rem 0 7rem;
  }

  .eyebrow {
    margin: 0 0 1rem;
    color: var(--mute);
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }

  h1,
  h2,
  h3,
  p {
    overflow-wrap: anywhere;
  }

  h1 {
    max-width: 760px;
    margin: 0;
    font-size: clamp(3.5rem, 9vw, 7.25rem);
    line-height: 0.94;
    letter-spacing: -0.075em;
  }

  h1 span {
    color: var(--mute);
  }

  .hero-summary {
    max-width: 590px;
    margin: 2rem 0 0;
    color: var(--mute);
    font-size: clamp(1rem, 2vw, 1.2rem);
    line-height: 1.65;
  }

  .hero-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.75rem;
    margin-top: 2rem;
  }

  .button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-height: 2.9rem;
    padding: 0.8rem 1.15rem;
    border-radius: var(--r-full);
    font-size: 0.88rem;
    font-weight: 750;
    text-decoration: none;
    transition: transform 0.15s var(--ease), background 0.15s var(--ease);
  }

  .button:hover {
    transform: translateY(-1px);
  }

  .button-primary {
    background: var(--ink);
    color: var(--paper);
  }

  .button-secondary {
    border: 1px solid var(--line-strong);
    color: var(--ink);
  }

  .hero-note {
    margin: 1rem 0 0;
    color: var(--mute);
    font-size: 0.78rem;
  }

  .hero-note a,
  .security-copy a {
    color: inherit;
    text-underline-offset: 0.2em;
  }

  .hero-card {
    position: relative;
    padding: 2rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-lg);
    background: color-mix(in srgb, var(--surface) 82%, transparent);
    box-shadow: 0 1.5rem 4rem color-mix(in srgb, var(--ink) 9%, transparent);
  }

  .hero-card-mark {
    display: grid;
    place-items: center;
    width: 4.5rem;
    height: 4.5rem;
    margin-bottom: 3.5rem;
    border-radius: var(--r-md);
    background: var(--paper);
  }

  .hero-card-mark img {
    width: 3rem;
    height: 3rem;
    object-fit: contain;
  }

  .card-label {
    margin: 0 0 0.35rem;
    color: var(--mute);
    font-size: 0.76rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .hero-card strong {
    font-size: 1.35rem;
    letter-spacing: -0.03em;
  }

  .card-divider {
    height: 1px;
    margin: 2rem 0 0.25rem;
    background: var(--line-strong);
  }

  .card-row {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--line);
    color: var(--mute);
    font-size: 0.78rem;
  }

  .card-row span:last-child {
    color: var(--ink);
    font-weight: 700;
    text-align: right;
  }

  .section {
    padding: 7rem 0;
    border-top: 1px solid var(--line);
  }

  .section-heading {
    max-width: 680px;
  }

  .section h2,
  .final-cta h2 {
    max-width: 760px;
    margin: 0;
    font-size: clamp(2rem, 5vw, 4.25rem);
    line-height: 1;
    letter-spacing: -0.06em;
  }

  .section-summary {
    max-width: 580px;
    margin: 1.5rem 0 0;
    color: var(--mute);
    font-size: 1rem;
    line-height: 1.65;
  }

  .feature-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 1rem;
    margin-top: 4rem;
  }

  .feature-card {
    min-height: 230px;
    padding: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--r-md);
  }

  .feature-number {
    color: var(--mute);
    font-family: var(--font-mono);
    font-size: 0.75rem;
  }

  .feature-card h3 {
    margin: 3.5rem 0 0.65rem;
    font-size: 1.1rem;
    letter-spacing: -0.02em;
  }

  .feature-card p {
    margin: 0;
    color: var(--mute);
    font-size: 0.88rem;
    line-height: 1.6;
  }

  .data-table {
    margin-top: 4rem;
    border-top: 1px solid var(--line-strong);
  }

  .data-row {
    display: grid;
    grid-template-columns: minmax(180px, 0.6fr) minmax(0, 1.4fr);
    gap: 2rem;
    padding: 1.2rem 0;
    border-bottom: 1px solid var(--line);
    color: var(--mute);
    font-size: 0.88rem;
    line-height: 1.55;
  }

  .data-row strong {
    color: var(--ink);
    font-size: 0.9rem;
  }

  .data-heading {
    color: var(--ink);
    font-size: 0.72rem;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }

  .data-callout {
    max-width: 800px;
    margin: 2rem 0 0;
    padding: 1.1rem 1.25rem;
    border-left: 3px solid var(--ink);
    background: var(--surface);
    color: var(--ink);
    font-size: 0.88rem;
    line-height: 1.6;
  }

  .security-section {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 0.85fr);
    gap: 5rem;
  }

  .security-copy {
    color: var(--mute);
    font-size: 0.98rem;
    line-height: 1.7;
  }

  .security-copy p {
    margin: 0 0 1rem;
  }

  .final-cta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    padding: 7rem 0 8rem;
    border-top: 1px solid var(--line);
  }

  .final-cta .button {
    margin-top: 2rem;
  }

  .landing-footer {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 2rem;
    padding: 1.5rem 0 2.5rem;
    border-top: 1px solid var(--line);
    color: var(--mute);
  }

  .footer-brand {
    color: var(--ink);
    font-size: 0.9rem;
  }

  .footer-brand img {
    width: 1.5rem;
    height: 1.5rem;
  }

  .landing-footer p {
    margin: 0.75rem 0 0;
    font-size: 0.75rem;
  }

  @media (max-width: 760px) {
    .landing-header,
    .landing-shell main,
    .landing-footer {
      width: min(100% - 2rem, 1120px);
    }

    .landing-header nav a:not(.header-cta) {
      display: none;
    }

    .hero {
      grid-template-columns: 1fr;
      min-height: auto;
      gap: 3.5rem;
      padding: 5rem 0 5.5rem;
    }

    .hero-card {
      max-width: 430px;
    }

    .section {
      padding: 5rem 0;
    }

    .feature-grid,
    .security-section {
      grid-template-columns: 1fr;
    }

    .feature-card {
      min-height: 0;
    }

    .feature-card h3 {
      margin-top: 2rem;
    }

    .security-section {
      gap: 2rem;
    }

    .landing-footer {
      align-items: flex-start;
      flex-direction: column;
    }

    .landing-footer nav {
      flex-wrap: wrap;
      gap: 0.75rem 1rem;
    }
  }

  @media (max-width: 520px) {
    h1 {
      font-size: clamp(3.25rem, 17vw, 5.5rem);
    }

    .data-row {
      grid-template-columns: 1fr;
      gap: 0.35rem;
    }

    .data-heading {
      display: none;
    }
  }
</style>
