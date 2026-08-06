<script lang="ts">
  import { navigating } from '$app/state';
  import type { Snippet } from 'svelte';
  import '../app.css';

  let { children }: { children: Snippet } = $props();
</script>

<div class="page-shell" aria-busy={navigating.to !== null}>
  {@render children()}

  {#if navigating.to}
    <div class="navigation-overlay" role="status" aria-live="polite" aria-label="Loading page">
      <div class="navigation-spinner" aria-hidden="true"></div>
      <span>Loading</span>
    </div>
  {/if}
</div>
