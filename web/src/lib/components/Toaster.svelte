<script lang="ts">
  import { toasts, toast } from '$lib/client/toast.svelte';
  import Icon from './Icon.svelte';
</script>

{#if toasts.all.length}
  <div class="toaster" role="status" aria-live="polite">
    {#each toasts.all as item (item.id)}
      <div class="toast {item.type}">
        <Icon name={item.type === 'error' ? 'alert' : 'check'} size={16} />
        <span>{item.message}</span>
        <button class="dismiss" onclick={() => toast.dismiss(item.id)} type="button" aria-label="Dismiss">
          <Icon name="close" size={14} />
        </button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .toaster {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .toast {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.75rem 0.9rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-md);
    background: var(--surface);
    font-size: 0.85rem;
    line-height: 1.4;
    animation: toast-in 0.15s var(--ease);
  }

  .toast span {
    flex: 1 1 auto;
  }

  .toast.success {
    border-color: var(--success);
    color: var(--success);
  }

  .toast.error {
    border-color: var(--error);
    color: var(--error);
  }

  .toast.info {
    border-color: var(--info);
    color: var(--info);
  }

  .dismiss {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    border: 0;
    background: none;
    padding: 0.15rem;
    color: inherit;
    cursor: pointer;
  }

  @keyframes toast-in {
    from {
      transform: translateY(-4px);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }
</style>
