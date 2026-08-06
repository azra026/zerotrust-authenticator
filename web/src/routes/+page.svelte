<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import { browser } from '$app/environment';
  import { PUBLIC_DEPLOYED_WITH_NETLIFY } from '$env/static/public';
  import type { IScannerControls } from '@zxing/browser';
  import Icon from '$lib/components/Icon.svelte';
  import AccountRow from '$lib/components/AccountRow.svelte';
  import {
    deriveKeyIdentity,
    deriveKeyIdentityFromCredential,
    signChallenge,
    signPqChallenge,
    type KeyIdentity
  } from '$lib/client/identity';
  import {
    decryptVault,
    encryptVault,
    generateRecoveryPhrase,
    generateVaultKey,
    normalizeRecoveryPhrase,
    unwrapVaultKey,
    wrapVaultKey
  } from '$lib/client/crypto';
  import {
    createEmptyVault,
    DEFAULT_VAULT_CATEGORIES,
    type EncryptedVaultEnvelope,
    type VaultDocument,
    type VaultEntry
  } from '$lib/shared/types';
  import { parseOtpAuthCode, type OtpEntryDraft } from '$lib/client/otpauth';
  import { generateTotpCode } from '$lib/client/totp';
  import { getLocalVaultKey, saveLocalVaultKey } from '$lib/client/local-vault-key';
  import {
    GOOGLE_DRIVE_SCOPE,
    readGoogleDriveVault,
    writeGoogleDriveVault,
    type GoogleDriveVault
  } from '$lib/client/google-drive';
  import { theme } from '$lib/client/theme.svelte';
  import { toast } from '$lib/client/toast.svelte';
  import Toaster from '$lib/components/Toaster.svelte';
  import { formatVaultRevision } from '$lib/shared/vault-revision';

  type User = {
    userId: string;
    email: string | null;
    displayName: string | null;
    authProvider: 'key' | 'oauth';
    publicKey: string | null;
  };
  type VaultSummary = {
    revision: number;
    updatedAt: string;
    envelope: EncryptedVaultEnvelope;
  } | null;
  type AccountRowData = {
    entry: VaultEntry;
    code: string;
    secondsLeft: number;
    category: string;
  };
  type AccountGroup = {
    category: string;
    rows: AccountRowData[];
  };

  let user: User | null = null;
  let vault: VaultSummary = null;
  let vaultDocument: VaultDocument | null = null;
  let accountCodes: Record<string, string> = {};
  let identity: KeyIdentity | null = null;
  let vaultKey: CryptoKey | null = null;
  let oauthEnabled = false;
  let googleClientId = '';
  let googleDriveReady = false;
  let driveAccessToken = '';
  let driveAccessTokenExpiresAt = 0;
  let driveFileId: string | null = null;
  let lastSyncAt: string | null = null;
  let credentialInput = '';
  let recoveryPhrase = '';
  let recoveryPhraseInput = '';
  let privateKeyHex = '';
  let recoveryCredentialsVisible = false;
  let pendingOAuthRecovery: 'create' | 'migrate' | null = null;
  let signInOpen = false;
  let addAccountOpen = false;
  let settingsOpen = false;
  let manualEntryOpen = false;
  let activationCodeInput = '';
  let issuerInput = '';
  let accountInput = '';
  let scannerVideo: HTMLVideoElement | null = null;
  let scannerControls: IScannerControls | null = null;
  let scannerActive = false;
  let refreshTimer: ReturnType<typeof setInterval> | undefined;
  let currentTime = Date.now();
  let busy = false;
  let actionMessage = 'Working…';
  let syncBusy = false;
  let unlocked = false;
  let themeReady = false;
  let categoryManagerOpen = false;
  let categoryInput = '';
  let editingCategory: string | null = null;
  let categoryEditInput = '';
  let categoryBusy = false;
  let entryCategoryInput: string = DEFAULT_VAULT_CATEGORIES[0];
  let selectedCategory = 'All';
  let draggedEntryId: string | null = null;
  let dragOverEntryId: string | null = null;
  let accountRows: AccountRowData[] = [];
  let categoryList: string[] = [];
  let visibleAccountRows: AccountRowData[] = [];
  let accountGroups: AccountGroup[] = [];

  const lastSyncStoragePrefix = 'zt_last_sync:';
  const ALL_CATEGORY = 'All';
  const DEFAULT_CATEGORY = DEFAULT_VAULT_CATEGORIES[0];

  function loadGoogleIdentityServices(): Promise<void> {
    if (!browser) return Promise.reject(new Error('Google Drive is only available in a browser'));
    if (window.google?.accounts?.oauth2) return Promise.resolve();

    return new Promise((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity-services]');
      const script = existing ?? document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.dataset.googleIdentityServices = 'true';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Unable to load Google Drive authorization'));
      if (!existing) document.head.appendChild(script);
    });
  }

  function setGoogleDriveAccessToken(accessToken: string, expiresIn = 3600): string {
    driveAccessToken = accessToken;
    driveAccessTokenExpiresAt = Date.now() + expiresIn * 1000;
    return driveAccessToken;
  }

  function lastSyncStorageKey(userId: string): string {
    return `${lastSyncStoragePrefix}${userId}`;
  }

  function loadLastSync(userId: string): void {
    lastSyncAt = browser ? localStorage.getItem(lastSyncStorageKey(userId)) : null;
  }

  function markSyncCompleted(): void {
    if (!user) return;
    lastSyncAt = new Date().toISOString();
    if (browser) localStorage.setItem(lastSyncStorageKey(user.userId), lastSyncAt);
  }

  function formatSyncTime(value: string | null): string {
    if (!value) return 'Never';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? 'Unknown' : date.toLocaleString();
  }

  function normalizeCategoryName(value: string): string {
    return value.trim().replace(/\s+/g, ' ').slice(0, 32);
  }

  function categoryForEntry(entry: VaultEntry): string {
    return normalizeCategoryName(entry.category ?? '') || DEFAULT_CATEGORY;
  }

  function categoriesForDocument(document: VaultDocument | null): string[] {
    const configured = document?.categories?.map(normalizeCategoryName).filter(Boolean) ?? [];
    const categories = configured.length ? [...configured] : [...DEFAULT_VAULT_CATEGORIES];

    for (const entry of document?.entries ?? []) {
      const category = categoryForEntry(entry);
      if (!categories.includes(category)) categories.push(category);
    }

    return [...new Set(categories)];
  }

  function normalizeVaultDocument(document: VaultDocument): VaultDocument {
    return {
      ...document,
      categories: categoriesForDocument(document),
      entries: document.entries.map((entry) => ({ ...entry, category: categoryForEntry(entry) }))
    };
  }

  async function beginAction(message: string): Promise<void> {
    actionMessage = message;
    await tick();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  }

  async function consumeGoogleDriveHandoff(): Promise<boolean> {
    const response = await fetch('/api/auth/google/drive-token', { method: 'POST' });
    if (!response.ok) return false;

    const result = (await response.json()) as { accessToken?: string; expiresIn?: number };
    if (!result.accessToken) return false;
    setGoogleDriveAccessToken(result.accessToken, result.expiresIn ?? 3600);
    return true;
  }

  async function requestGoogleDriveAccess(): Promise<string> {
    if (driveAccessToken && Date.now() < driveAccessTokenExpiresAt - 60_000) return driveAccessToken;
    if (!googleClientId) throw new Error('Google Drive sync is not configured');

    await loadGoogleIdentityServices();
    return new Promise((resolve, reject) => {
      const tokenClient = window.google?.accounts?.oauth2?.initTokenClient({
        client_id: googleClientId,
        scope: GOOGLE_DRIVE_SCOPE,
        callback: (response) => {
          if (!response.access_token) {
            reject(new Error(response.error ?? 'Google Drive authorization was not granted'));
            return;
          }
          resolve(setGoogleDriveAccessToken(response.access_token, response.expires_in ?? 3600));
        }
      });
      if (!tokenClient) {
        reject(new Error('Google Drive authorization is unavailable'));
        return;
      }
      tokenClient.requestAccessToken({ prompt: driveAccessToken ? '' : 'consent' });
    });
  }

  async function connectGoogleDrive() {
    busy = true;
    await beginAction('Connecting to Google Drive…');
    try {
      await requestGoogleDriveAccess();
      googleDriveReady = true;
      await loadVault();
      toast.success(vault ? 'Google Drive sync connected.' : 'Google Drive sync is ready.');
    } catch (caught) {
      googleDriveReady = false;
      toast.error(caught instanceof Error ? caught.message : 'Unable to connect Google Drive');
    } finally {
      busy = false;
    }
  }

  async function loadSession() {
    const response = await fetch('/api/auth/session');
    const result = (await response.json()) as { user: User | null };
    user = result.user;
    lastSyncAt = null;
    if (user) loadLastSync(user.userId);
    if (user?.authProvider === 'oauth') {
      if (await consumeGoogleDriveHandoff()) {
        googleDriveReady = true;
      }
      await loadVault();
    } else if (user?.authProvider === 'key') {
      await loadVault();
    }
  }

  async function fetchServerVault(): Promise<VaultSummary> {
    const response = await fetch('/api/vault');
    if (!response.ok) return null;
    const result = (await response.json()) as { vault: VaultSummary };
    return result.vault ?? null;
  }

  async function writeServerVault(
    envelope: EncryptedVaultEnvelope,
    expectedRevision: number
  ): Promise<{ revision: number; updatedAt: string }> {
    const revisionHeader = formatVaultRevision(expectedRevision);
    const response = await fetch('/api/vault', {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        'if-match': revisionHeader,
        'x-vault-revision': revisionHeader
      },
      body: JSON.stringify({ envelope })
    });
    const result = (await response.json().catch(() => ({}))) as {
      revision?: number;
      updatedAt?: string;
      error?: string;
    };
    if (!response.ok || typeof result.revision !== 'number' || typeof result.updatedAt !== 'string') {
      throw new Error(result.error ?? 'Unable to save the encrypted vault to MongoDB');
    }
    return { revision: result.revision, updatedAt: result.updatedAt };
  }

  async function loadVault(
    keyIdentity: KeyIdentity | null = identity,
    recoveryPhraseOverride = ''
  ) {
    vault = await fetchServerVault();
    driveFileId = null;

    if (!vault && user?.authProvider === 'oauth' && driveAccessToken) {
      const driveVault = await readGoogleDriveVault(driveAccessToken);
      if (driveVault) {
        const saved = await writeServerVault(driveVault.envelope, 0);
        vault = { revision: saved.revision, updatedAt: saved.updatedAt, envelope: driveVault.envelope };
        driveFileId = driveVault.fileId;
        markSyncCompleted();
      }
    }

    vaultDocument = null;
    accountCodes = {};
    vaultKey = null;
    unlocked = false;

    let nextVaultKey: CryptoKey | null = null;
    const recoveryCredential = keyIdentity?.recoveryPhrase ?? normalizeRecoveryPhrase(recoveryPhraseOverride);
    if (vault?.envelope.wrappedVaultKey && recoveryCredential) {
      nextVaultKey = await unwrapVaultKey(vault.envelope.wrappedVaultKey, recoveryCredential);
    } else if (vault && user?.authProvider === 'oauth' && !vault.envelope.wrappedVaultKey) {
      nextVaultKey = await getLocalVaultKey(user.userId);
    }

    if (nextVaultKey && vault) {
      vaultKey = nextVaultKey;
      vaultDocument = await decryptVault(vault.envelope, nextVaultKey);
      unlocked = true;
      await refreshAccountCodes();

      if (user?.authProvider === 'oauth' && !vault.envelope.wrappedVaultKey) {
        recoveryPhrase = generateRecoveryPhrase();
        recoveryPhraseInput = '';
        pendingOAuthRecovery = 'migrate';
        recoveryCredentialsVisible = true;
      }
    }
  }

  async function refreshAccountCodes() {
    currentTime = Date.now();
    if (!vaultDocument) {
      accountCodes = {};
      return;
    }

    const document = vaultDocument;
    const codes = await Promise.all(
      document.entries.map(async (entry) => [
        entry.id,
        await generateTotpCode(entry.secret, {
          algorithm: entry.algorithm,
          digits: entry.digits,
          period: entry.period,
          now: currentTime
        })
      ] as const)
    );
    if (vaultDocument === document) accountCodes = Object.fromEntries(codes);
  }

  function formatCode(code: string): string {
    if (code.length < 6) return code;
    const midpoint = Math.ceil(code.length / 2);
    return `${code.slice(0, midpoint)} ${code.slice(midpoint)}`;
  }

  function secondsRemaining(now: number, period: number): number {
    return period - (Math.floor(now / 1000) % period);
  }

  $: categoryList = categoriesForDocument(vaultDocument);
  $: accountRows =
    vaultDocument?.entries.map((entry) => ({
      entry,
      category: categoryForEntry(entry),
      code: formatCode(accountCodes[entry.id] ?? '------'),
      secondsLeft: secondsRemaining(currentTime, entry.period)
    })) ?? [];
  $: visibleAccountRows = accountRows.filter(
    (row) => selectedCategory === ALL_CATEGORY || row.category === selectedCategory
  );
  $: accountGroups = categoryList
    .map((category) => ({
      category,
      rows: visibleAccountRows.filter((row) => row.category === category)
    }))
    .filter((group) => group.rows.length > 0);
  $: if (selectedCategory !== ALL_CATEGORY && !categoryList.includes(selectedCategory)) {
    selectedCategory = ALL_CATEGORY;
  }

  async function persistVaultDocument(nextDocument: VaultDocument, options: { syncDrive?: boolean } = {}) {
    const currentVault = vault;
    const currentVaultKey = vaultKey;
    if (!currentVault || !currentVaultKey) throw new Error('Unlock the vault before changing it');

    const persistedDocument = normalizeVaultDocument(nextDocument);
    const envelope = await encryptVault(persistedDocument, currentVaultKey);
    if (currentVault.envelope.wrappedVaultKey) {
      envelope.wrappedVaultKey = currentVault.envelope.wrappedVaultKey;
      envelope.recoveryAlgorithm = 'HKDF-SHA-256-AES-KW';
    }

    const saved = await writeServerVault(envelope, currentVault.revision);
    vault = { ...currentVault, revision: saved.revision, updatedAt: saved.updatedAt, envelope };

    if (user?.authProvider === 'oauth' && options.syncDrive) {
      try {
        const accessToken = await requestGoogleDriveAccess();
        googleDriveReady = true;
        if (!driveFileId) {
          const existing = await readGoogleDriveVault(accessToken);
          driveFileId = existing?.fileId ?? null;
        }
        const driveSaved = await writeGoogleDriveVault(accessToken, driveFileId, envelope, saved.revision);
        markSyncCompleted();
        driveFileId = driveSaved.fileId;
      } catch (caught) {
        if (caught instanceof Error && caught.message.includes('(401)')) {
          driveAccessToken = '';
          driveAccessTokenExpiresAt = 0;
          googleDriveReady = false;
        }
        throw caught;
      }
    }
    vaultDocument = persistedDocument;
    await refreshAccountCodes();
  }

  async function addOtpEntry(draft: OtpEntryDraft) {
    if (!vaultDocument) throw new Error('Unlock the vault before adding an account');

    busy = true;
    await beginAction('Saving your encrypted vault…');
    try {
      const now = new Date().toISOString();
      const entry: VaultEntry = {
        id: crypto.randomUUID(),
        ...draft,
        category: normalizeCategoryName(entryCategoryInput) || DEFAULT_CATEGORY,
        createdAt: now,
        updatedAt: now
      };
      await persistVaultDocument({
        ...vaultDocument,
        categories: categoriesForDocument(vaultDocument),
        entries: [...vaultDocument.entries, entry]
      });
      closeAddAccount();
      activationCodeInput = '';
      issuerInput = '';
      accountInput = '';
      entryCategoryInput = selectedCategory === ALL_CATEGORY ? DEFAULT_CATEGORY : selectedCategory;
      toast.success(`${entry.issuer || entry.account} added.`);
    } finally {
      busy = false;
    }
  }

  async function importActivationCode(value = activationCodeInput) {
    try {
      const draft = parseOtpAuthCode(value, { issuer: issuerInput, account: accountInput });
      await addOtpEntry(draft);
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Unable to import activation code');
    }
  }

  function stopQrScanner() {
    scannerControls?.stop();
    scannerControls = null;
    scannerActive = false;
  }

  async function startQrScanner() {
    scannerActive = true;
    await tick();
    if (!scannerVideo) {
      scannerActive = false;
      toast.error('Unable to open the QR scanner preview');
      return;
    }

    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser');
      const reader = new BrowserQRCodeReader();
      scannerControls = await reader.decodeFromConstraints(
        { video: { facingMode: { ideal: 'environment' } }, audio: false },
        scannerVideo,
        (result) => {
          if (!result || !scannerActive) return;
          const value = result.getText();
          stopQrScanner();
          activationCodeInput = value;
          void importActivationCode(value);
        }
      );
    } catch (caught) {
      stopQrScanner();
      toast.error(caught instanceof Error ? caught.message : 'Unable to access the camera');
    }
  }

  function lockScroll() {
    if (browser) document.body.style.overflow = 'hidden';
  }

  function unlockScroll() {
    if (browser) document.body.style.overflow = '';
  }

  function openSignIn() {
    signInOpen = true;
  }

  function closeSignIn() {
    signInOpen = false;
    credentialInput = '';
  }

  function openAddAccount() {
    manualEntryOpen = false;
    entryCategoryInput = selectedCategory === ALL_CATEGORY ? categoryList[0] ?? DEFAULT_CATEGORY : selectedCategory;
    addAccountOpen = true;
    lockScroll();
  }

  function closeAddAccount() {
    stopQrScanner();
    addAccountOpen = false;
    manualEntryOpen = false;
    unlockScroll();
  }

  function openCategoryManager() {
    categoryInput = '';
    editingCategory = null;
    categoryEditInput = '';
    categoryManagerOpen = true;
    lockScroll();
  }

  function closeCategoryManager() {
    categoryManagerOpen = false;
    editingCategory = null;
    categoryEditInput = '';
    unlockScroll();
  }

  async function saveCategoryDocument(nextDocument: VaultDocument): Promise<boolean> {
    if (!vaultDocument || categoryBusy) return false;

    categoryBusy = true;
    await beginAction('Saving category changes…');
    try {
      await persistVaultDocument(nextDocument);
      return true;
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Unable to save categories');
      return false;
    } finally {
      categoryBusy = false;
    }
  }

  async function addCategory() {
    if (!vaultDocument) return;
    const nextCategory = normalizeCategoryName(categoryInput);
    if (!nextCategory) {
      toast.error('Enter a category name');
      return;
    }
    if (nextCategory.toLowerCase() === ALL_CATEGORY.toLowerCase()) {
      toast.error('All is reserved for the category filter');
      return;
    }
    if (categoryList.some((category) => category.toLowerCase() === nextCategory.toLowerCase())) {
      toast.error('That category already exists');
      return;
    }

    if (await saveCategoryDocument({ ...vaultDocument, categories: [...categoryList, nextCategory] })) {
      categoryInput = '';
      toast.success(`${nextCategory} category added.`);
    }
  }

  function beginCategoryEdit(category: string) {
    editingCategory = category;
    categoryEditInput = category;
  }

  function cancelCategoryEdit() {
    editingCategory = null;
    categoryEditInput = '';
  }

  async function renameCategory() {
    if (!vaultDocument || !editingCategory) return;
    const nextCategory = normalizeCategoryName(categoryEditInput);
    if (!nextCategory) {
      toast.error('Enter a category name');
      return;
    }
    if (nextCategory.toLowerCase() === ALL_CATEGORY.toLowerCase()) {
      toast.error('All is reserved for the category filter');
      return;
    }
    if (
      categoryList.some(
        (category) => category !== editingCategory && category.toLowerCase() === nextCategory.toLowerCase()
      )
    ) {
      toast.error('That category already exists');
      return;
    }

    const now = new Date().toISOString();
    const nextDocument: VaultDocument = {
      ...vaultDocument,
      categories: categoryList.map((category) => (category === editingCategory ? nextCategory : category)),
      entries: vaultDocument.entries.map((entry) =>
        categoryForEntry(entry) === editingCategory ? { ...entry, category: nextCategory, updatedAt: now } : entry
      )
    };

    if (await saveCategoryDocument(nextDocument)) {
      if (selectedCategory === editingCategory) selectedCategory = nextCategory;
      cancelCategoryEdit();
      toast.success('Category renamed.');
    }
  }

  async function deleteCategory(category: string) {
    if (!vaultDocument) return;
    if (categoryList.length <= 1) {
      toast.error('Keep at least one category');
      return;
    }

    const replacement = categoryList.find((candidate) => candidate !== category) ?? DEFAULT_CATEGORY;
    const now = new Date().toISOString();
    const nextDocument: VaultDocument = {
      ...vaultDocument,
      categories: categoryList.filter((candidate) => candidate !== category),
      entries: vaultDocument.entries.map((entry) =>
        categoryForEntry(entry) === category ? { ...entry, category: replacement, updatedAt: now } : entry
      )
    };

    if (await saveCategoryDocument(nextDocument)) {
      if (selectedCategory === category) selectedCategory = ALL_CATEGORY;
      if (editingCategory === category) cancelCategoryEdit();
      toast.success(`${category} deleted. Accounts moved to ${replacement}.`);
    }
  }

  function startEntryDrag(entryId: string, event: DragEvent) {
    if (busy || syncBusy || categoryBusy) return;
    draggedEntryId = entryId;
    dragOverEntryId = null;
    event.dataTransfer?.setData('text/plain', entryId);
    if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
  }

  function dragOverEntry(entryId: string, event: DragEvent) {
    if (!draggedEntryId || draggedEntryId === entryId) return;
    event.preventDefault();
    dragOverEntryId = entryId;
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
  }

  function clearEntryDrag() {
    draggedEntryId = null;
    dragOverEntryId = null;
  }

  async function dropEntry(entryId: string, event: DragEvent) {
    event.preventDefault();
    const sourceId = draggedEntryId ?? event.dataTransfer?.getData('text/plain') ?? '';
    clearEntryDrag();
    if (!sourceId || sourceId === entryId || !vaultDocument || categoryBusy) return;

    const entries = [...vaultDocument.entries];
    const sourceIndex = entries.findIndex((entry) => entry.id === sourceId);
    const targetIndex = entries.findIndex((entry) => entry.id === entryId);
    if (sourceIndex < 0 || targetIndex < 0) return;

    const [moved] = entries.splice(sourceIndex, 1);
    const nextTargetIndex = entries.findIndex((entry) => entry.id === entryId);
    entries.splice(nextTargetIndex, 0, moved);

    if (await saveCategoryDocument({ ...vaultDocument, entries })) {
      toast.success('Account order saved.');
    }
  }

  function dragOverCategory(category: string, event: DragEvent) {
    if (!draggedEntryId) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    dragOverEntryId = `category:${category}`;
  }

  async function dropEntryOnCategory(category: string, event: DragEvent) {
    event.preventDefault();
    const sourceId = draggedEntryId ?? event.dataTransfer?.getData('text/plain') ?? '';
    clearEntryDrag();
    if (!sourceId || !vaultDocument || categoryBusy) return;

    const source = vaultDocument.entries.find((entry) => entry.id === sourceId);
    if (!source || categoryForEntry(source) === category) return;

    const now = new Date().toISOString();
    const entries = vaultDocument.entries.map((entry) =>
      entry.id === sourceId ? { ...entry, category, updatedAt: now } : entry
    );

    if (await saveCategoryDocument({ ...vaultDocument, entries })) {
      selectedCategory = category;
      toast.success(`Account moved to ${category}.`);
    }
  }

  function openSettings() {
    settingsOpen = true;
    lockScroll();
  }

  function closeSettings() {
    settingsOpen = false;
    unlockScroll();
  }

  function recoveryPhraseMatches(): boolean {
    return normalizeRecoveryPhrase(recoveryPhraseInput) === normalizeRecoveryPhrase(recoveryPhrase);
  }

  function recoveryPhraseWordCount(value: string): number {
    return normalizeRecoveryPhrase(value).split(' ').filter(Boolean).length;
  }

  async function syncGoogleDriveEnvelope(envelope: EncryptedVaultEnvelope, revision: number): Promise<void> {
    const accessToken = await requestGoogleDriveAccess();
    googleDriveReady = true;
    if (!driveFileId) {
      const existing = await readGoogleDriveVault(accessToken);
      driveFileId = existing?.fileId ?? null;
    }
    const driveSaved = await writeGoogleDriveVault(accessToken, driveFileId, envelope, revision);
    markSyncCompleted();
    driveFileId = driveSaved.fileId;
  }

  async function completeOAuthRecovery() {
    if (
      busy ||
      !user ||
      user.authProvider !== 'oauth' ||
      !pendingOAuthRecovery ||
      !vaultKey ||
      !vaultDocument ||
      !recoveryPhrase
    ) {
      return;
    }
    if (!recoveryPhraseMatches()) {
      toast.error('Enter the recovery phrase exactly as shown to continue.');
      return;
    }

    const recoveryType = pendingOAuthRecovery;
    busy = true;
    await beginAction(recoveryType === 'create' ? 'Securing your encrypted vault…' : 'Adding vault recovery…');
    try {
      const nextVaultKey = recoveryType === 'create' ? vaultKey : await generateVaultKey();
      const envelope = await encryptVault(normalizeVaultDocument(vaultDocument), nextVaultKey);
      envelope.wrappedVaultKey = await wrapVaultKey(nextVaultKey, recoveryPhrase);
      envelope.recoveryAlgorithm = 'HKDF-SHA-256-AES-KW';

      const saved = await writeServerVault(envelope, vault?.revision ?? 0);
      vault = { revision: saved.revision, updatedAt: saved.updatedAt, envelope };
      vaultKey = nextVaultKey;
      vaultDocument = normalizeVaultDocument(vaultDocument);
      unlocked = true;
      await saveLocalVaultKey(user.userId, nextVaultKey);

      let driveSyncCompleted = true;
      try {
        await syncGoogleDriveEnvelope(envelope, saved.revision);
      } catch (caught) {
        driveSyncCompleted = false;
        googleDriveReady = false;
        toast.error(
          caught instanceof Error
            ? `Vault recovery saved. Google Drive sync still needs attention: ${caught.message}`
            : 'Vault recovery saved, but Google Drive sync could not be completed.'
        );
      }

      pendingOAuthRecovery = null;
      recoveryCredentialsVisible = false;
      recoveryPhrase = '';
      recoveryPhraseInput = '';
      if (driveSyncCompleted) {
        toast.success(
          recoveryType === 'create' ? 'Vault created and synced with recovery enabled.' : 'Vault recovery enabled and synced.'
        );
      }
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Unable to enable vault recovery');
    } finally {
      busy = false;
    }
  }

  async function proceedToVault() {
    if (pendingOAuthRecovery) {
      await completeOAuthRecovery();
      return;
    }
    recoveryCredentialsVisible = false;
    recoveryPhrase = '';
    privateKeyHex = '';
  }

  async function createOAuthVault() {
    if (!user || user.authProvider !== 'oauth') return;

    busy = true;
    await beginAction('Preparing your encrypted vault…');
    try {
      const existingServerVault = await fetchServerVault();
      if (existingServerVault) {
        await loadVault();
        toast.success('MongoDB vault loaded.');
        return;
      }

      const accessToken = await requestGoogleDriveAccess();
      googleDriveReady = true;
      const existing = await readGoogleDriveVault(accessToken);
      if (existing) {
        const saved = await writeServerVault(existing.envelope, 0);
        driveFileId = existing.fileId;
        vault = { revision: saved.revision, updatedAt: saved.updatedAt, envelope: existing.envelope };
        await loadVault();
        toast.success('Encrypted Google Drive vault imported into MongoDB.');
        return;
      }

      const localKey = await generateVaultKey();
      await saveLocalVaultKey(user.userId, localKey);
      vaultKey = localKey;
      vaultDocument = createEmptyVault();
      unlocked = true;
      await refreshAccountCodes();
      recoveryPhrase = generateRecoveryPhrase();
      recoveryPhraseInput = '';
      pendingOAuthRecovery = 'create';
      recoveryCredentialsVisible = true;
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Unable to create vault');
    } finally {
      busy = false;
    }
  }

  async function forceSync() {
    if (syncBusy) return;
    if (!user || user.authProvider !== 'oauth') {
      toast.info('Google Drive sync is available for Google accounts.');
      return;
    }
    if (!vault || !vaultDocument || !vaultKey) {
      toast.error('Create and unlock your vault before syncing.');
      return;
    }
    if (!vault.envelope.wrappedVaultKey) {
      toast.error('Save and confirm your recovery phrase before syncing.');
      return;
    }

    syncBusy = true;
    await beginAction('Syncing your encrypted vault…');
    try {
      await persistVaultDocument(vaultDocument, { syncDrive: true });
      toast.success('Vault synced to MongoDB and Google Drive.');
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Unable to sync Google Drive');
    } finally {
      syncBusy = false;
    }
  }

  async function unlockOAuthVaultWithRecovery() {
    if (!user || user.authProvider !== 'oauth' || !recoveryPhraseInput.trim()) return;

    busy = true;
    await beginAction('Unlocking your encrypted vault…');
    try {
      await loadVault(null, recoveryPhraseInput);
      if (!unlocked) throw new Error('The recovery phrase did not unlock this vault');
      recoveryPhraseInput = '';
      toast.success('Vault unlocked.');
    } catch (caught) {
      vaultKey = null;
      vaultDocument = null;
      unlocked = false;
      toast.error(caught instanceof Error ? caught.message : 'Unable to unlock vault');
    } finally {
      busy = false;
    }
  }

  async function loginWithCredential() {
    busy = true;
    await beginAction('Authenticating…');
    try {
      const nextIdentity = deriveKeyIdentityFromCredential(credentialInput);
      const challengeResponse = await fetch(
        `/api/auth/challenge?publicKey=${encodeURIComponent(nextIdentity.publicKeyBase64)}&pqPublicKey=${encodeURIComponent(nextIdentity.pqPublicKeyBase64)}`
      );
      const challengeResult = (await challengeResponse.json()) as { challenge?: string; error?: string };
      if (!challengeResponse.ok || !challengeResult.challenge) throw new Error(challengeResult.error ?? 'Unable to create login challenge');

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          publicKey: nextIdentity.publicKeyBase64,
          pqPublicKey: nextIdentity.pqPublicKeyBase64,
          challenge: challengeResult.challenge,
          signature: signChallenge(nextIdentity, challengeResult.challenge),
          pqSignature: signPqChallenge(nextIdentity, challengeResult.challenge)
        })
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Key authentication failed');
      identity = nextIdentity;
      credentialInput = '';
      signInOpen = false;
      await loadSession();
      await loadVault(identity);
      toast.success('Unlocked.');
    } catch (caught) {
      identity = null;
      unlocked = false;
      toast.error(caught instanceof Error ? caught.message : 'Unable to unlock vault');
    } finally {
      busy = false;
    }
  }

  async function createNewVault() {
    if (user?.authProvider === 'oauth') {
      await createOAuthVault();
      return;
    }

    busy = true;
    await beginAction('Generating your security keys…');
    try {
      const phrase = generateRecoveryPhrase();
      const nextIdentity = deriveKeyIdentity(phrase);
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          publicKey: nextIdentity.publicKeyBase64,
          pqPublicKey: nextIdentity.pqPublicKeyBase64
        })
      });
      const result = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(result.error ?? 'Unable to create key identity');
      identity = nextIdentity;
      recoveryPhrase = phrase;
      privateKeyHex = nextIdentity.privateKeyHex;
      recoveryCredentialsVisible = true;
      await loadSession();

      const vaultKey = await generateVaultKey();
      const envelope = await encryptVault(createEmptyVault(), vaultKey);
      envelope.wrappedVaultKey = await wrapVaultKey(vaultKey, phrase);
      envelope.recoveryAlgorithm = 'HKDF-SHA-256-AES-KW';
      const vaultResponse = await fetch('/api/vault', {
        method: 'PUT',
        headers: {
          'content-type': 'application/json',
          'if-match': '0',
          'x-vault-revision': '0'
        },
        body: JSON.stringify({ envelope })
      });
      const vaultResult = (await vaultResponse.json().catch(() => ({}))) as { error?: string };
      if (!vaultResponse.ok) throw new Error(vaultResult.error ?? 'Unable to create encrypted vault');
      await loadVault(identity);
      toast.success('Vault created.');
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Unable to create vault');
    } finally {
      busy = false;
    }
  }

  async function logout() {
    busy = true;
    await beginAction('Signing out…');
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      user = null;
      vault = null;
      identity = null;
      vaultKey = null;
      vaultDocument = null;
      accountCodes = {};
      recoveryPhrase = '';
      recoveryPhraseInput = '';
      privateKeyHex = '';
      recoveryCredentialsVisible = false;
      pendingOAuthRecovery = null;
      signInOpen = false;
      addAccountOpen = false;
      settingsOpen = false;
      categoryManagerOpen = false;
      manualEntryOpen = false;
      activationCodeInput = '';
      issuerInput = '';
      accountInput = '';
      stopQrScanner();
      unlockScroll();
      unlocked = false;
      googleDriveReady = false;
      driveAccessToken = '';
      driveAccessTokenExpiresAt = 0;
      driveFileId = null;
      lastSyncAt = null;
      selectedCategory = ALL_CATEGORY;
      clearEntryDrag();
      busy = false;
    }
  }

  onMount(() => {
    themeReady = true;
    refreshTimer = setInterval(() => {
      currentTime = Date.now();
      if (vaultDocument?.entries.length) void refreshAccountCodes();
    }, 1000);

    void (async () => {
      const health = await fetch('/api/health');
      if (health.ok) {
        const result = (await health.json()) as { oauthEnabled?: boolean; googleClientId?: string };
        oauthEnabled = result.oauthEnabled === true;
        googleClientId = result.googleClientId ?? '';
      }
      const authError = new URLSearchParams(window.location.search).get('auth_error');
      if (authError) {
        const message = authError === 'oauth_denied'
          ? 'Google denied access. Add this account under Google Cloud OAuth consent screen → Test users, then try again.'
          : authError === 'oauth_account_exists'
            ? 'That email is already linked to another account. Sign in with the existing method.'
            : authError === 'oauth_token'
              ? 'Google token exchange failed. Check the OAuth client ID, secret, and redirect URI.'
              : 'External authentication could not be completed.';
        toast.error(message);
        window.history.replaceState({}, '', window.location.pathname);
      }
      await loadSession();
    })();
  });

  onDestroy(() => {
    if (refreshTimer) clearInterval(refreshTimer);
    stopQrScanner();
    unlockScroll();
  });
</script>

<svelte:head>
  <title>ZTAuth</title>
  <meta name="description" content="Two-factor codes generated and stored only on your device." />
</svelte:head>

<div class="app" aria-busy={busy || syncBusy || categoryBusy}>
  <header class="topbar">
    {#if user}
      <span class="wordmark">ZTAuth</span>
    {:else if signInOpen}
      <button class="icon-button" onclick={closeSignIn} type="button" aria-label="Back">
        <Icon name="chevron-left" />
      </button>
    {/if}
    <div class="topbar-actions">
      <button
        class="icon-button"
        onclick={() => theme.toggle()}
        type="button"
        aria-label={themeReady && theme.current === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
      >
        {#if themeReady}
          <Icon name={theme.current === 'dark' ? 'sun' : 'moon'} />
        {:else}
          <span class="theme-icon-placeholder" aria-hidden="true"></span>
        {/if}
      </button>
      <a
        class="icon-button"
        href="https://github.com/azra026/zerotrust-authenticator"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open ZTAuth on GitHub"
        title="Open ZTAuth on GitHub"
      >
        <Icon name="github" />
      </a>
      {#if user}
        <button class="icon-button" onclick={openSettings} type="button" aria-label="Settings">
          <Icon name="settings" />
        </button>
        <button class="icon-button" disabled={busy} onclick={logout} type="button" aria-label="Sign out">
          <Icon name="signout" />
        </button>
      {/if}
    </div>
  </header>

  <main class:centered={!user}>
    <Toaster />

    {#if busy || syncBusy || categoryBusy}
      <div class="action-overlay" role="status" aria-live="polite" aria-label={actionMessage}>
        <div class="action-spinner" aria-hidden="true"></div>
        <span>{actionMessage}</span>
      </div>
    {/if}

    {#if !user}
      <section class="welcome">
        <div class="mark">
          <img class="brand-logo" src="/zt-auth-logo.svg" alt="" aria-hidden="true" />
        </div>
        <h1>ZTAuth</h1>
        <p class="security-note">Key-account authentication uses post-quantum cryptography.</p>

        {#if signInOpen}
          <form class="stack" onsubmit={(event) => { event.preventDefault(); loginWithCredential(); }}>
            <button class="back" type="button" onclick={closeSignIn}>‹ Back</button>
            <label>
              Recovery phrase or private key
              <textarea
                bind:value={credentialInput}
                rows="4"
                autocomplete="off"
                spellcheck="false"
                placeholder="24-word phrase or private key"
              ></textarea>
            </label>
            <button class="primary" disabled={busy || !credentialInput.trim()} type="submit">
              {busy ? 'Unlocking…' : 'Unlock'}
            </button>
          </form>
        {:else}
          <div class="stack">
            <button class="primary" disabled={busy} onclick={createNewVault} type="button">
              {busy ? 'Creating…' : 'Create account'}
            </button>
            {#if oauthEnabled}
              <a class="google-link" href="/api/auth/google">
                <Icon name="google" size={18} />
                <span>Continue with Google</span>
              </a>
            {/if}
            <button class="ghost" onclick={openSignIn} type="button">I already have a code</button>
          </div>
        {/if}
      </section>
      {#if !signInOpen}
        <p class="homepage-purpose">
          ZTAuth is a privacy-first authenticator that generates two-factor codes and stores your encrypted vault.
          Google sign-in is used for account access, and optional Google Drive sync stores only the encrypted vault.
        </p>
      {/if}
    {:else}
      <section class="stage">
        {#if user.authProvider === 'key' && (!identity || !unlocked)}
          <div class="panel">
            <h2>Unlock this device</h2>
            <form class="stack" onsubmit={(event) => { event.preventDefault(); loginWithCredential(); }}>
              <label>
                Recovery phrase or private key
                <textarea bind:value={credentialInput} rows="4" autocomplete="off" spellcheck="false"></textarea>
              </label>
              <button class="primary" disabled={busy || !credentialInput.trim()} type="submit">
                {busy ? 'Unlocking…' : 'Unlock'}
              </button>
            </form>
          </div>
        {:else if recoveryCredentialsVisible}
          <div class="panel recovery-panel">
            <h2>{pendingOAuthRecovery ? 'Secure your Google vault' : 'Save your recovery phrase'}</h2>
            <p class="tagline">
              {pendingOAuthRecovery
                ? 'Write this phrase down and keep it offline. It is the only way to unlock this vault in a new browser.'
                : "You'll need this to sign in again. It won't be shown again."}
            </p>
            <ol class="phrase-grid">
              {#each recoveryPhrase.trim().split(/\s+/) as word, index (index)}
                <li><span class="word-index">{index + 1}</span>{' '}{word}</li>
              {/each}
            </ol>
            {#if pendingOAuthRecovery}
              <label>
                Confirm recovery phrase
                <textarea
                  bind:value={recoveryPhraseInput}
                  rows="4"
                  autocomplete="off"
                  spellcheck="false"
                  placeholder="Enter all 24 words in order"
                ></textarea>
              </label>
            {/if}
            {#if privateKeyHex}
              <details class="private-key">
                <summary>Show private key</summary>
                <p>{privateKeyHex}</p>
              </details>
            {/if}
            {#if pendingOAuthRecovery && recoveryPhraseInput.trim()}
              <p class:recovery-valid={recoveryPhraseMatches()} class="recovery-note">
                {recoveryPhraseMatches()
                  ? 'Phrase confirmed.'
                  : `${recoveryPhraseWordCount(recoveryPhraseInput)}/24 words entered. Use the same words in the displayed order.`}
              </p>
            {/if}
            <div class="recovery-actions">
              <button
                class="primary"
                disabled={pendingOAuthRecovery !== null && !recoveryPhraseMatches()}
                onclick={() => void proceedToVault()}
                type="button"
              >
                {pendingOAuthRecovery ? 'Confirm and continue' : 'Continue'}
              </button>
            </div>
          </div>
        {:else if !vault}
          <div class="panel center">
            {#if user.authProvider === 'oauth' && !googleDriveReady}
              <h2>Connect Google Drive</h2>
              <p class="tagline">Google Drive stores only your encrypted vault. You will create a recovery phrase before the first sync so another browser can unlock it.</p>
              <button class="primary" disabled={busy} onclick={() => void connectGoogleDrive()} type="button">
                {busy ? 'Connecting…' : 'Connect Google Drive'}
              </button>
            {:else}
              <h2>Set up your vault</h2>
              {#if user.authProvider === 'oauth'}
                <p class="tagline">Google sign-in protects account access. A recovery phrase will wrap your vault key locally before it is synced.</p>
              {/if}
              <button class="primary" disabled={busy} onclick={createNewVault} type="button">
                {busy ? 'Creating…' : 'Create vault'}
              </button>
            {/if}
          </div>
        {:else if user.authProvider === 'oauth' && !unlocked}
          <div class="panel center">
            {#if vault.envelope.wrappedVaultKey}
              <h2>Unlock your Google vault</h2>
              <p class="tagline">Enter the recovery phrase saved when this vault was created. Google sign-in alone cannot decrypt the vault.</p>
              <form class="stack recovery-unlock-form" onsubmit={(event) => { event.preventDefault(); void unlockOAuthVaultWithRecovery(); }}>
                <label>
                  Recovery phrase
                  <textarea
                    bind:value={recoveryPhraseInput}
                    rows="4"
                    autocomplete="off"
                    spellcheck="false"
                    placeholder="24-word recovery phrase"
                  ></textarea>
                </label>
                <div class="recovery-actions">
                  <button class="primary" disabled={busy || !recoveryPhraseInput.trim()} type="submit">
                    {busy ? 'Unlocking…' : 'Unlock vault'}
                  </button>
                </div>
              </form>
            {:else}
              <h2>Vault key unavailable</h2>
              <p class="tagline">This Google vault was created in another browser or after local browser data was cleared. It has no recovery phrase or private key.</p>
            {/if}
          </div>
        {:else}
          <div class="category-toolbar">
            <div class="category-tabs" role="tablist" aria-label="Account categories">
              <button
                class:active={selectedCategory === ALL_CATEGORY}
                class="category-chip"
                type="button"
                aria-pressed={selectedCategory === ALL_CATEGORY}
                onclick={() => (selectedCategory = ALL_CATEGORY)}
              >
                All
              </button>
              {#each categoryList as category}
                <button
                  class:active={selectedCategory === category}
                  class:drop-target={dragOverEntryId === `category:${category}`}
                  class="category-chip"
                  type="button"
                  aria-pressed={selectedCategory === category}
                  onclick={() => (selectedCategory = category)}
                  ondragover={(event) => dragOverCategory(category, event)}
                  ondrop={(event) => void dropEntryOnCategory(category, event)}
                >
                  {category}
                </button>
              {/each}
            </div>
            <button class="category-manage" type="button" onclick={openCategoryManager} aria-label="Manage categories">
              <Icon name="settings" size={16} />
            </button>
          </div>

          {#if accountRows.length === 0}
            <div class="empty">
              <Icon name="lock" size={32} />
              <strong>No codes yet</strong>
              <p>Tap + to add one.</p>
            </div>
          {:else if accountGroups.length === 0}
            <div class="empty">
              <strong>No accounts in {selectedCategory}</strong>
              <p>Choose another category or drag an account here.</p>
            </div>
          {:else}
            {#each accountGroups as group}
              <section class="account-group" aria-label={group.category}>
                {#if selectedCategory === ALL_CATEGORY}
                  <div class="account-group-header">
                    <h3>{group.category}</h3>
                    <span>{group.rows.length}</span>
                  </div>
                {/if}
                <div class="account-list" role="list">
                  {#each group.rows as row (row.entry.id)}
                    <div
                      class:dragging={draggedEntryId === row.entry.id}
                      class:drag-over={dragOverEntryId === row.entry.id}
                      class="account-drag-item"
                      draggable="true"
                      role="listitem"
                      title="Drag to reorder or move to another category"
                      ondragstart={(event) => startEntryDrag(row.entry.id, event)}
                      ondragover={(event) => dragOverEntry(row.entry.id, event)}
                      ondrop={(event) => void dropEntry(row.entry.id, event)}
                      ondragend={clearEntryDrag}
                    >
                      <AccountRow
                        label={row.entry.issuer || 'Authenticator'}
                        account={row.entry.account}
                        code={row.code}
                        secondsLeft={row.secondsLeft}
                        period={row.entry.period}
                      />
                    </div>
                  {/each}
                </div>
              </section>
            {/each}
          {/if}
        {/if}
      </section>
    {/if}
  </main>

  {#if user && vaultKey && unlocked && vault && !recoveryCredentialsVisible}
    <button class="fab" onclick={openAddAccount} type="button" aria-label="Add account">
      <Icon name="plus" size={24} />
    </button>
  {/if}

  <footer class="site-footer">
    <nav class="legal-links" aria-label="Legal pages">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
    </nav>
    {#if PUBLIC_DEPLOYED_WITH_NETLIFY === 'true'}
      <a href="https://www.netlify.com/" target="_blank" rel="noopener noreferrer">
        Deployed with Netlify
      </a>
    {/if}
  </footer>

  {#if addAccountOpen}
    <button class="sheet-backdrop" type="button" aria-label="Close" onclick={closeAddAccount}></button>
    <div class="sheet" role="dialog" aria-label="Add account">
      <div class="sheet-header">
        <h2>Add account</h2>
        <button class="icon-button" onclick={closeAddAccount} type="button" aria-label="Close">
          <Icon name="close" />
        </button>
      </div>

      {#if scannerActive}
        <div class="scan-frame">
          <video bind:this={scannerVideo} autoplay playsinline muted></video>
          <span class="corner tl"></span><span class="corner tr"></span>
          <span class="corner bl"></span><span class="corner br"></span>
        </div>
        <button class="ghost" onclick={stopQrScanner} type="button">Cancel</button>
      {:else}
        <button class="primary" disabled={busy} onclick={() => void startQrScanner()} type="button">
          <Icon name="camera" size={18} /> Scan QR code
        </button>

        <button class="disclosure" onclick={() => (manualEntryOpen = !manualEntryOpen)} type="button">
          <span>Enter code manually</span>
          <Icon name="chevron-down" size={16} />
        </button>

        {#if manualEntryOpen}
          <form class="stack" onsubmit={(event) => { event.preventDefault(); void importActivationCode(); }}>
            <label>
              Category
              <select bind:value={entryCategoryInput} disabled={busy}>
                {#each categoryList as category}
                  <option value={category}>{category}</option>
                {/each}
              </select>
            </label>
            <textarea
              bind:value={activationCodeInput}
              rows="3"
              autocomplete="off"
              spellcheck="false"
              placeholder="otpauth:// link or secret key"
            ></textarea>
            <div class="field-grid">
              <input bind:value={issuerInput} autocomplete="organization" placeholder="Service (optional)" />
              <input bind:value={accountInput} autocomplete="username" placeholder="Account (optional)" />
            </div>
            <button class="primary" disabled={busy || !activationCodeInput.trim()} type="submit">
              {busy ? 'Adding…' : 'Add account'}
            </button>
          </form>
        {/if}
      {/if}
    </div>
  {/if}

  {#if settingsOpen}
    <button class="sheet-backdrop" type="button" aria-label="Close settings" onclick={closeSettings}></button>
    <div class="sheet settings-sheet" role="dialog" aria-label="Settings">
      <div class="sheet-header">
        <h2>Settings</h2>
        <button class="icon-button" onclick={closeSettings} type="button" aria-label="Close settings">
          <Icon name="close" />
        </button>
      </div>

      <div class="settings-list">
        <div class="settings-row">
          <span>Account</span>
          <strong>{user?.email ?? 'Local key account'}</strong>
        </div>
        <div class="settings-row">
          <span>Vault storage</span>
          <strong>{user?.authProvider === 'oauth' ? 'MongoDB + Google Drive mirror' : 'Encrypted MongoDB'}</strong>
        </div>
        <div class="settings-row">
          <span>Last sync</span>
          <strong>{user?.authProvider === 'oauth' ? formatSyncTime(lastSyncAt) : 'Not applicable'}</strong>
        </div>
      </div>

      {#if user?.authProvider === 'oauth'}
        <button
          class="primary"
          disabled={syncBusy || !vaultDocument || !vaultKey || !vault?.envelope.wrappedVaultKey}
          onclick={() => void forceSync()}
          type="button"
        >
          {syncBusy ? 'Syncing…' : 'Force sync'}
        </button>
        <p class="settings-note">Saves the encrypted vault to MongoDB and uploads a mirror to Google Drive after recovery is enabled.</p>
      {:else}
        <p class="settings-note">Google Drive sync is only available for Google-authenticated accounts.</p>
      {/if}
    </div>
  {/if}

  {#if categoryManagerOpen}
    <button class="sheet-backdrop" type="button" aria-label="Close category manager" onclick={closeCategoryManager}></button>
    <div class="sheet category-sheet" role="dialog" aria-label="Manage categories">
      <div class="sheet-header">
        <h2>Manage categories</h2>
        <button class="icon-button" onclick={closeCategoryManager} type="button" aria-label="Close category manager">
          <Icon name="close" />
        </button>
      </div>

      <p class="settings-note category-help">Drag an account onto a category above to move it.</p>

      <form class="category-add" onsubmit={(event) => { event.preventDefault(); void addCategory(); }}>
        <input bind:value={categoryInput} maxlength="32" placeholder="New category" aria-label="New category name" />
        <button class="primary" disabled={categoryBusy || !categoryInput.trim()} type="submit">Add</button>
      </form>

      <div class="category-manager-list">
        {#each categoryList as category}
          {#if editingCategory === category}
            <form class="category-edit-row" onsubmit={(event) => { event.preventDefault(); void renameCategory(); }}>
              <input bind:value={categoryEditInput} maxlength="32" aria-label="Rename category" />
              <button class="text-button" disabled={categoryBusy} type="submit">Save</button>
              <button class="text-button muted" disabled={categoryBusy} onclick={cancelCategoryEdit} type="button">Cancel</button>
            </form>
          {:else}
            <div class="category-manager-row">
              <span>{category}</span>
              <div>
                <button class="text-button" disabled={categoryBusy} onclick={() => beginCategoryEdit(category)} type="button">Rename</button>
                <button class="text-button danger" disabled={categoryBusy || categoryList.length <= 1} onclick={() => void deleteCategory(category)} type="button">Delete</button>
              </div>
            </div>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .app {
    display: flex;
    flex-direction: column;
    max-width: 480px;
    height: 100dvh;
    margin: 0 auto;
    position: relative;
    background: var(--paper);
  }

  .topbar {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    padding: max(0.9rem, env(safe-area-inset-top)) 1.25rem 0.75rem;
  }

  .wordmark {
    font-weight: 700;
    font-size: 1.05rem;
    letter-spacing: -0.01em;
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-left: auto;
  }

  main {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 0.75rem;
    overflow-y: auto;
    padding: 1rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom));
  }

  main.centered {
    justify-content: center;
    align-items: center;
    text-align: center;
  }

  h1 {
    margin: 1.25rem 0 0.5rem;
    font-size: 1.9rem;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  h2 {
    margin: 0 0 0.35rem;
    font-size: 1.15rem;
    font-weight: 700;
  }

  .tagline {
    margin: 0 0 1.75rem;
    color: var(--mute);
    font-size: 0.95rem;
  }

  .security-note {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0.15rem 0 0;
    color: var(--mute);
    font-size: 0.76rem;
  }

  .homepage-purpose {
    align-self: center;
    max-width: 390px;
    margin: 0.75rem 1.25rem 0;
    color: var(--mute);
    font-size: 0.84rem;
    line-height: 1.5;
    text-align: center;
  }

  .welcome {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 100%;
    gap: 0.25rem;
  }

  .mark {
    display: grid;
    place-items: center;
    width: 80px;
    height: 80px;
  }

  .brand-logo {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  :global(:root[data-theme='dark']) .brand-logo {
    filter: invert(1);
  }

  .stack {
    display: grid;
    gap: 1rem;
    width: 100%;
  }

  .welcome > .stack {
    margin-top: 1rem;
  }

  label {
    display: grid;
    gap: 0.4rem;
    text-align: left;
    color: var(--mute);
    font-size: 0.85rem;
  }

  input,
  textarea,
  select {
    width: 100%;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-sm);
    padding: 0.8rem;
    background: var(--paper);
    color: var(--ink);
    outline: none;
    line-height: 1.5;
  }

  select {
    appearance: none;
  }

  textarea {
    resize: vertical;
  }

  input:focus,
  textarea:focus,
  select:focus {
    border-color: var(--ink);
  }

  button.primary {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    border: 0;
    border-radius: var(--r-full);
    padding: 0.9rem 1.25rem;
    background: var(--ink);
    color: var(--paper);
    font-weight: 700;
    font-size: 0.95rem;
    text-decoration: none;
    cursor: pointer;
    transition: transform 0.15s var(--ease), opacity 0.15s var(--ease);
  }

  button.primary:active,
  .google-link:active {
    transform: scale(0.98);
  }

  .google-link {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-full);
    padding: 0.85rem 1.25rem;
    color: var(--ink);
    font-weight: 700;
    font-size: 0.95rem;
    text-decoration: none;
  }

  button.primary:disabled {
    opacity: 0.5;
    cursor: wait;
  }

  button.ghost {
    border: 0;
    background: none;
    padding: 0.6rem;
    color: var(--ink);
    font-weight: 600;
    font-size: 0.9rem;
    cursor: pointer;
  }

  button.back {
    justify-self: start;
    border: 0;
    background: none;
    padding: 0;
    margin-bottom: 0.25rem;
    color: var(--mute);
    font-size: 0.85rem;
    cursor: pointer;
  }

  .icon-button {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-full);
    background: none;
    color: var(--ink);
    cursor: pointer;
    text-decoration: none;
  }

  .theme-icon-placeholder {
    width: 20px;
    height: 20px;
  }

  .panel {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1.25rem;
    border: 1px solid var(--line);
    border-radius: var(--r-lg);
  }

  .recovery-panel {
    width: 100%;
    max-width: 420px;
    box-sizing: border-box;
    margin: 0 auto;
  }

  .recovery-actions {
    position: sticky;
    bottom: 0;
    z-index: 1;
    padding-top: 0.75rem;
    background: var(--paper);
  }

  .recovery-actions .primary {
    width: 100%;
  }

  .recovery-unlock-form {
    max-width: 420px;
  }

  .recovery-note {
    margin: 0;
    color: var(--error);
    font-size: 0.78rem;
    line-height: 1.4;
  }

  .recovery-note.recovery-valid {
    color: var(--success);
  }

  .panel.center {
    align-items: center;
    text-align: center;
  }

  .phrase-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.5rem;
    margin: 0.5rem 0;
    padding: 0;
    list-style: none;
  }

  .phrase-grid li {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding: 0.6rem 0.7rem;
    border: 1px solid var(--line);
    border-radius: var(--r-sm);
    background: var(--surface);
    font-family: var(--font-mono);
    font-size: 0.92rem;
  }

  .word-index {
    color: var(--mute);
    font-size: 0.7rem;
    min-width: 1.1em;
  }

  .private-key {
    margin: 0.25rem 0 1rem;
  }

  .private-key summary {
    color: var(--mute);
    font-size: 0.85rem;
    cursor: pointer;
  }

  .private-key p {
    margin: 0.6rem 0 0;
    overflow-wrap: anywhere;
    font-family: var(--font-mono);
    font-size: 0.82rem;
  }

  .account-list {
    display: grid;
    gap: 0.6rem;
  }

  .category-toolbar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    margin-bottom: 0.25rem;
  }

  .category-tabs {
    display: flex;
    flex: 1 1 auto;
    gap: 0.45rem;
    min-width: 0;
    overflow-x: auto;
    padding: 0.15rem 0.1rem 0.3rem;
    scrollbar-width: none;
  }

  .category-tabs::-webkit-scrollbar {
    display: none;
  }

  .category-chip {
    flex: 0 0 auto;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-full);
    padding: 0.45rem 0.8rem;
    background: var(--paper);
    color: var(--mute);
    font-size: 0.78rem;
    cursor: pointer;
  }

  .category-chip.active {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--paper);
  }

  .category-chip.drop-target {
    border-color: var(--info);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--info) 25%, transparent);
  }

  .category-manage {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--line-strong);
    border-radius: var(--r-full);
    background: var(--paper);
    color: var(--ink);
    cursor: pointer;
  }

  .account-group {
    display: grid;
    gap: 0.45rem;
  }

  .account-group-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.25rem 0.15rem;
    color: var(--mute);
  }

  .account-group-header h3 {
    margin: 0;
    color: var(--ink);
    font-size: 0.9rem;
  }

  .account-group-header span {
    font-size: 0.75rem;
  }

  .account-drag-item {
    border-radius: var(--r-md);
    cursor: grab;
    touch-action: manipulation;
    transition: opacity 0.15s var(--ease), box-shadow 0.15s var(--ease);
  }

  .account-drag-item:active {
    cursor: grabbing;
  }

  .account-drag-item.dragging {
    opacity: 0.45;
  }

  .account-drag-item.drag-over {
    box-shadow: 0 0 0 2px var(--info);
  }

  .category-sheet {
    gap: 1rem;
  }

  .category-help {
    margin: -0.25rem 0 0;
  }

  .category-add {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0.5rem;
  }

  .category-add .primary {
    width: auto;
    padding-inline: 1rem;
  }

  .category-manager-list {
    display: grid;
    gap: 0.65rem;
  }

  .category-manager-row,
  .category-edit-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-bottom: 0.65rem;
    border-bottom: 1px solid var(--line);
  }

  .category-manager-row > div {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    flex-wrap: wrap;
  }

  .category-edit-row {
    flex-wrap: wrap;
  }

  .category-edit-row input {
    flex: 1 1 10rem;
    min-width: 0;
    padding: 0.55rem 0.65rem;
  }

  .text-button {
    border: 0;
    background: none;
    padding: 0.25rem;
    color: var(--ink);
    font-size: 0.78rem;
    font-weight: 600;
    cursor: pointer;
  }

  .text-button.muted {
    color: var(--mute);
  }

  .text-button.danger {
    color: var(--error);
  }

  .text-button:disabled {
    opacity: 0.45;
    cursor: wait;
  }

  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.4rem;
    padding: 3rem 1rem;
    color: var(--mute);
    text-align: center;
  }

  .empty strong {
    color: var(--ink);
    font-size: 1rem;
  }

  .empty p {
    margin: 0;
    font-size: 0.85rem;
  }

  .fab {
    position: absolute;
    right: 1.25rem;
    bottom: calc(1.25rem + env(safe-area-inset-bottom));
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    border: 0;
    border-radius: var(--r-full);
    background: var(--ink);
    color: var(--paper);
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
    cursor: pointer;
    transition: transform 0.15s var(--ease);
  }

  .site-footer {
    flex: 0 0 auto;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.45rem 0.9rem;
    padding: 0.7rem 1.25rem calc(0.75rem + env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
    color: var(--mute);
    font-size: 0.72rem;
    text-align: center;
  }

  .action-overlay {
    position: fixed;
    z-index: 900;
    inset: 0;
    display: grid;
    place-content: center;
    gap: 0.75rem;
    color: var(--ink);
    background: color-mix(in srgb, var(--paper) 72%, transparent);
    backdrop-filter: blur(7px);
    -webkit-backdrop-filter: blur(7px);
    font-size: 0.82rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-align: center;
    pointer-events: all;
  }

  .action-spinner {
    width: 2rem;
    height: 2rem;
    margin: 0 auto;
    border: 3px solid var(--line-strong);
    border-top-color: var(--ink);
    border-radius: var(--r-full);
    animation: action-spin 0.75s linear infinite;
  }

  .legal-links {
    display: inline-flex;
    gap: 0.9rem;
  }

  .site-footer a {
    text-decoration: none;
  }

  .site-footer a:hover,
  .site-footer a:focus-visible {
    color: var(--ink);
    text-decoration: underline;
  }

  .fab:active {
    transform: scale(0.94);
  }

  .sheet-backdrop {
    position: fixed;
    inset: 0;
    border: 0;
    padding: 0;
    background: var(--overlay);
    cursor: pointer;
  }

  .sheet {
    position: fixed;
    left: 50%;
    bottom: 0;
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    width: min(480px, 100%);
    max-height: min(600px, 88dvh);
    overflow-y: auto;
    padding: 1.25rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom));
    border-radius: var(--r-lg) var(--r-lg) 0 0;
    background: var(--paper);
    transform: translateX(-50%);
    animation: sheet-in 0.22s var(--ease);
  }

  .settings-sheet {
    gap: 1.15rem;
  }

  .settings-list {
    display: grid;
    gap: 0.7rem;
  }

  .settings-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    padding-bottom: 0.7rem;
    border-bottom: 1px solid var(--line);
    color: var(--mute);
    font-size: 0.85rem;
  }

  .settings-row strong {
    max-width: 65%;
    overflow: hidden;
    color: var(--ink);
    font-size: 0.85rem;
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .settings-note {
    margin: -0.5rem 0 0;
    color: var(--mute);
    font-size: 0.78rem;
    line-height: 1.45;
    text-align: center;
  }

  @keyframes sheet-in {
    from {
      transform: translate(-50%, 12%);
      opacity: 0;
    }
    to {
      transform: translate(-50%, 0);
      opacity: 1;
    }
  }

  @keyframes action-spin {
    to {
      transform: rotate(360deg);
    }
  }

  .sheet-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .sheet-header h2 {
    margin: 0;
  }

  .disclosure {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    border: 0;
    background: none;
    padding: 0.4rem;
    color: var(--mute);
    font-size: 0.85rem;
    cursor: pointer;
  }

  .scan-frame {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    border-radius: var(--r-lg);
    overflow: hidden;
    background: var(--surface-strong);
  }

  .scan-frame video {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .corner {
    position: absolute;
    width: 26px;
    height: 26px;
    border: 3px solid #fff;
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.8));
  }

  .corner.tl {
    top: 14px;
    left: 14px;
    border-right: none;
    border-bottom: none;
    border-top-left-radius: var(--r-sm);
  }

  .corner.tr {
    top: 14px;
    right: 14px;
    border-left: none;
    border-bottom: none;
    border-top-right-radius: var(--r-sm);
  }

  .corner.bl {
    bottom: 14px;
    left: 14px;
    border-right: none;
    border-top: none;
    border-bottom-left-radius: var(--r-sm);
  }

  .corner.br {
    bottom: 14px;
    right: 14px;
    border-left: none;
    border-top: none;
    border-bottom-right-radius: var(--r-sm);
  }

  .field-grid {
    display: grid;
    gap: 0.6rem;
  }

  @media (min-width: 400px) {
    .field-grid {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
