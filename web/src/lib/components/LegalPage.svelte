<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    title,
    summary,
    updated,
    children
  }: {
    title: string;
    summary: string;
    updated: string;
    children: Snippet;
  } = $props();
</script>

<div class="legal-shell">
  <header class="legal-header">
    <a class="legal-brand" href="/">ZTAuth</a>
    <nav aria-label="Legal pages">
      <a href="/privacy" aria-current={title === 'Privacy Policy' ? 'page' : undefined}>Privacy</a>
      <a href="/terms" aria-current={title === 'Terms of Service' ? 'page' : undefined}>Terms</a>
    </nav>
  </header>

  <main class="legal-content">
    <p class="legal-eyebrow">ZTAuth</p>
    <h1>{title}</h1>
    <p class="legal-meta">Last updated: {updated}</p>
    <p class="legal-summary">{summary}</p>

    <article class="legal-body">
      {@render children()}
    </article>

    <a class="legal-back" href="/">Back to ZTAuth</a>
  </main>

  <footer class="legal-footer">
    Questions about these terms or your data? <a href="mailto:hello@azralabs.tech">hello@azralabs.tech</a>
  </footer>
</div>

<style>
  .legal-shell {
    min-height: 100dvh;
    background: var(--paper);
  }

  .legal-header,
  .legal-content,
  .legal-footer {
    width: min(100% - 2.5rem, 760px);
    margin: 0 auto;
  }

  .legal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 1.25rem 0;
    border-bottom: 1px solid var(--line);
  }

  .legal-header nav {
    display: flex;
    gap: 1rem;
    color: var(--mute);
    font-size: 0.82rem;
  }

  .legal-header a,
  .legal-back,
  .legal-footer a {
    text-decoration: none;
  }

  .legal-header nav a:hover,
  .legal-header nav a[aria-current='page'],
  .legal-back:hover,
  .legal-footer a:hover {
    color: var(--ink);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }

  .legal-brand {
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .legal-content {
    padding: 4.5rem 0 5rem;
  }

  .legal-eyebrow {
    margin: 0 0 0.5rem;
    color: var(--mute);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }

  .legal-content h1 {
    margin: 0;
    font-size: clamp(2rem, 6vw, 3.5rem);
    letter-spacing: -0.04em;
  }

  .legal-meta {
    margin: 0.75rem 0 0;
    color: var(--mute);
    font-size: 0.82rem;
  }

  .legal-summary {
    max-width: 620px;
    margin: 2rem 0 0;
    color: var(--mute);
    font-size: 1.1rem;
    line-height: 1.6;
  }

  .legal-body {
    margin-top: 3.5rem;
    color: var(--ink);
    font-size: 0.98rem;
    line-height: 1.75;
  }

  .legal-body :global(h2) {
    margin: 2.5rem 0 0.7rem;
    font-size: 1.2rem;
    line-height: 1.3;
  }

  .legal-body :global(h2:first-child) {
    margin-top: 0;
  }

  .legal-body :global(p) {
    margin: 0 0 1rem;
  }

  .legal-body :global(ul) {
    margin: 0 0 1rem;
    padding-left: 1.25rem;
  }

  .legal-body :global(li + li) {
    margin-top: 0.45rem;
  }

  .legal-body :global(a) {
    color: inherit;
    text-underline-offset: 0.2em;
  }

  .legal-back {
    display: inline-block;
    margin-top: 3rem;
    font-weight: 700;
  }

  .legal-footer {
    padding: 1.25rem 0 2rem;
    border-top: 1px solid var(--line);
    color: var(--mute);
    font-size: 0.78rem;
  }

  @media (max-width: 520px) {
    .legal-header,
    .legal-content,
    .legal-footer {
      width: min(100% - 2rem, 760px);
    }

    .legal-content {
      padding-top: 3rem;
    }
  }
</style>
