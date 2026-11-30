import { Injectable } from '@angular/core';

export interface GoogleIdentityClient {
  initialize(options: {client_id: string; nonce: string; auto_select: boolean; callback: (response: {credential: string}) => void}): void;
  renderButton(element: HTMLElement, options: {type: string; theme: string; size: string; text: string; locale: string}): void;
}

@Injectable({providedIn: 'root'})
export class GoogleIdentityService {
  private loading?: Promise<GoogleIdentityClient>;

  load(): Promise<GoogleIdentityClient> {
    return this.loading ??= new Promise<GoogleIdentityClient>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      const timer = setTimeout(() => fail(), 15000);
      const fail = () => {
        clearTimeout(timer); script.remove(); this.loading = undefined;
        reject(new Error('Google Identity Services unavailable'));
      };
      script.onerror = fail;
      script.onload = () => {
        clearTimeout(timer);
        const client = (window as Window & {google?: {accounts: {id: GoogleIdentityClient}}}).google?.accounts.id;
        if (client) resolve(client); else fail();
      };
      document.head.appendChild(script);
    });
  }
}
