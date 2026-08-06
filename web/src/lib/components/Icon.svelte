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
    | 'google'
    | 'github';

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
{:else if name === 'github'}
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.084-.73.084-.73 1.205.084 1.84 1.237 1.84 1.237 1.07 1.835 2.809 1.305 3.495.998.108-.776.418-1.305.762-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.4 3-.405 1.02.005 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
  </svg>
{:else}
  {@const LucideIcon = icons[name]}
  <LucideIcon size={size} strokeWidth={2} aria-hidden="true" />
{/if}
