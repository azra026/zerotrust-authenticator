declare global {
  namespace App {
    interface Locals {
      userId: string | null;
    }
  }

  interface GoogleTokenResponse {
    access_token?: string;
    expires_in?: number;
    error?: string;
  }

  interface GoogleTokenClient {
    requestAccessToken: (options?: { prompt?: string }) => void;
  }

  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (options: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

declare module '$env/static/public' {
  export const PUBLIC_DEPLOYED_WITH_NETLIFY: string;
}

export {};
