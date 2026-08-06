<script lang="ts">
  import {
    AlertTriangle,
    Camera,
    Check,
    ChevronDown,
    ChevronLeft,
    KeyRound,
    Lock,
    LogOut,
    Moon,
    Plus,
    Settings,
    ShieldCheck,
    Sun,
    X
  } from '@lucide/svelte';

  type IconName =
    | 'plus'
    | 'close'
    | 'camera'
    | 'check'
    | 'alert'
    | 'signout'
    | 'settings'
    | 'chevron-down'
    | 'chevron-left'
    | 'lock'
    | 'key'
    | 'sun'
    | 'moon'
    | 'shield-check'
    | 'google';

  let { name, size = 20 }: { name: IconName; size?: number } = $props();

  const icons = {
    plus: Plus,
    close: X,
    camera: Camera,
    check: Check,
    alert: AlertTriangle,
    signout: LogOut,
    settings: Settings,
    'chevron-down': ChevronDown,
    'chevron-left': ChevronLeft,
    lock: Lock,
    key: KeyRound,
    sun: Sun,
    moon: Moon,
    'shield-check': ShieldCheck
  };
</script>

{#if name === 'google'}
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    <path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-1.99 3.02v2.51h3.23c1.89-1.74 2.98-4.31 2.98-7.36Z" />
    <path fill="#34A853" d="M12 22c2.7 0 4.96-.89 6.62-2.41l-3.23-2.51c-.9.6-2.05.96-3.39.96-2.61 0-4.82-1.76-5.61-4.12H3.05v2.59A10 10 0 0 0 12 22Z" />
    <path fill="#FBBC05" d="M6.39 13.92A6 6 0 0 1 6.08 12c0-.67.11-1.32.31-1.92V7.49H3.05A10 10 0 0 0 2 12c0 1.62.39 3.15 1.05 4.51l3.34-2.59Z" />
    <path fill="#EA4335" d="M12 5.96c1.47 0 2.79.51 3.83 1.51l2.87-2.87C16.96 2.96 14.7 2 12 2a10 10 0 0 0-8.95 5.49l3.34 2.59C7.18 7.72 9.39 5.96 12 5.96Z" />
  </svg>
{:else}
  {@const LucideIcon = icons[name]}
  <LucideIcon size={size} strokeWidth={2} aria-hidden="true" />
{/if}
