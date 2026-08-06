<script lang="ts">
  let {
    label,
    account,
    code,
    secondsLeft,
    period
  }: {
    label: string;
    account: string;
    code: string;
    secondsLeft: number;
    period: number;
  } = $props();

  let copied = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  let offset = $derived(circumference * (1 - secondsLeft / period));

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code.replace(/\s+/g, ''));
      copied = true;
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => (copied = false), 1200);
    } catch {
      // clipboard unavailable; the code is still visible on screen
    }
  }
</script>

<button class="row" type="button" onclick={copyCode} aria-label="Copy code for {label}">
  <span class="glyph">{label.slice(0, 1).toUpperCase()}</span>
  <span class="names">
    <strong>{label}</strong>
    <span class="account">{account}</span>
  </span>
  <span class="code-wrap">
    <span class="code">{copied ? 'Copied' : code}</span>
    <svg class="ring" width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <circle class="ring-track" cx="18" cy="18" r={radius} />
      <circle
        class="ring-fill"
        cx="18"
        cy="18"
        r={radius}
        style="stroke-dasharray: {circumference}; stroke-dashoffset: {offset};"
      />
      {#if copied}
        <path class="ring-check" d="M11 18.5l4.5 4.5L27 12" />
      {/if}
    </svg>
  </span>
</button>

<style>
  .row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    padding: 0.85rem 0.9rem;
    border: 1px solid var(--line);
    border-radius: var(--r-md);
    background: var(--paper);
    text-align: left;
    cursor: pointer;
    transition: transform 0.15s var(--ease), background 0.15s var(--ease);
  }

  .row:active {
    transform: scale(0.98);
    background: var(--surface);
  }

  .glyph {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--r-full);
    background: var(--ink);
    color: var(--paper);
    font-weight: 700;
    font-size: 0.95rem;
  }

  .names {
    display: grid;
    gap: 0.15rem;
    min-width: 0;
    flex: 1 1 auto;
  }

  .names strong {
    font-size: 0.95rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .account {
    color: var(--mute);
    font-size: 0.8rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .code-wrap {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 0.6rem;
  }

  .code {
    font-family: var(--font-mono);
    font-size: 1.15rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .ring {
    flex: 0 0 auto;
    transform: rotate(-90deg);
  }

  .ring-track {
    fill: none;
    stroke: var(--line);
    stroke-width: 2.5;
  }

  .ring-fill {
    fill: none;
    stroke: var(--ink);
    stroke-width: 2.5;
    stroke-linecap: round;
    transition: stroke-dashoffset 1s linear;
  }

  .ring-check {
    transform: rotate(90deg);
    transform-origin: 18px 18px;
    fill: none;
    stroke: var(--ink);
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
