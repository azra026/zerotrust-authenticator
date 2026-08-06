<script lang="ts">
  import LegalPage from '$lib/components/LegalPage.svelte';
</script>

<svelte:head>
  <title>Terms of Service · ZTAuth</title>
  <meta name="description" content="Terms for using the ZTAuth authenticator service." />
</svelte:head>

<LegalPage
  title="Terms of Service"
  updated="August 7, 2026"
  summary="These terms describe the basic conditions for using ZTAuth and its optional third-party integrations."
>
  <h2>Using ZTAuth</h2>
  <p>
    By using ZTAuth, you agree to use it lawfully and responsibly. You are responsible for the accounts you create,
    the credentials you use, and the devices and browser profiles where vault keys are stored.
  </p>

  <h2>Your vault and credentials</h2>
  <p>
    You are responsible for keeping recovery phrases, private keys, browser profiles, and connected Google accounts
    secure. ZTAuth cannot reset or recover a vault when the required key or recovery credential has been lost. Never
    share a recovery phrase or private key with anyone, including support personnel.
  </p>

  <h2>Acceptable use</h2>
  <p>
    You must not use ZTAuth to break the law, attack or disrupt the service, probe systems without authorization,
    bypass access controls, upload malicious content, or interfere with another user's account or data.
  </p>

  <h2>Third-party services</h2>
  <p>
    ZTAuth may integrate with Google, Google Drive, Netlify, MongoDB Atlas, and other infrastructure providers. Your
    use of those services is also subject to their terms. We are not responsible for outages, policy changes, or
    actions taken by third-party services outside our control.
  </p>

  <h2>Availability and changes</h2>
  <p>
    ZTAuth may change, suspend, or discontinue features, including integrations, at any time. We will make reasonable
    efforts to keep the service available, but do not guarantee uninterrupted or error-free operation.
  </p>

  <h2>Disclaimer</h2>
  <p>
    ZTAuth is provided on an “as available” basis. You should maintain independent backups and use appropriate
    security controls for the accounts protected by your authenticator codes. ZTAuth is not a substitute for a
    broader security, backup, or incident-response program.
  </p>

  <h2>Limitation of liability</h2>
  <p>
    To the maximum extent permitted by applicable law, the project and its contributors are not liable for indirect,
    incidental, special, consequential, or data-loss damages arising from use of or inability to use the service.
  </p>

  <h2>Contact</h2>
  <p>
    Questions, legal notices, and security reports may be sent to
    <a href="mailto:hello@azralabs.tech">hello@azralabs.tech</a>.
  </p>
</LegalPage>
