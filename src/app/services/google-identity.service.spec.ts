import { fakeAsync, flushMicrotasks, TestBed, tick } from '@angular/core/testing';
import { GoogleIdentityClient, GoogleIdentityService } from './google-identity.service';

describe('Google Identity script loader', () => {
  let service: GoogleIdentityService, script: HTMLScriptElement, append: jasmine.Spy;
  const page = window as Window & {google?: {accounts: {id: GoogleIdentityClient}}};
  let previous: typeof page.google;
  const client = {initialize: () => undefined, renderButton: () => undefined};
  beforeEach(() => {
    previous=page.google;delete page.google;
    TestBed.configureTestingModule({});service=TestBed.inject(GoogleIdentityService);
    append=spyOn(document.head,'appendChild').and.callFake(<T extends Node>(node:T):T=>{script=node as unknown as HTMLScriptElement;return node;});
  });
  afterEach(()=>{if(previous)page.google=previous;else delete page.google;});
  it('loads only the official script once and reuses the same client',fakeAsync(()=>{
    const pending=service.load(),resolved=jasmine.createSpy('resolved');pending.then(resolved);
    expect(service.load()).toBe(pending);expect(append).toHaveBeenCalledTimes(1);expect(script.src).toBe('https://accounts.google.com/gsi/client');
    page.google={accounts:{id:client}};script.dispatchEvent(new Event('load'));flushMicrotasks();expect(resolved).toHaveBeenCalledWith(client);
  }));
  it('permits retry after a script failure',fakeAsync(()=>{
    const failed=jasmine.createSpy('failed');const first=service.load();first.catch(failed);script.dispatchEvent(new Event('error'));flushMicrotasks();expect(failed).toHaveBeenCalled();
    const second=service.load();expect(second).not.toBe(first);page.google={accounts:{id:client}};script.dispatchEvent(new Event('load'));flushMicrotasks();expect(append).toHaveBeenCalledTimes(2);
  }));
  it('times out stalled downloads rather than blocking conventional sign in indefinitely',fakeAsync(()=>{
    const failed=jasmine.createSpy('failed');service.load().catch(failed);tick(15000);flushMicrotasks();expect(failed).toHaveBeenCalled();
  }));
});
