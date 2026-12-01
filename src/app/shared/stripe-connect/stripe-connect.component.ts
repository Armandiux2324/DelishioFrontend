import { Component, ElementRef, inject, Input, OnChanges, OnDestroy, OnInit, signal, SimpleChanges } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { SessionService } from '../../services/session.service';
import { StripeConnection } from '../../services/stripe-connection.models';
import { ApiFormState } from '../forms/api-form-state';

const copy = {
  es: {title:'Cobros en línea con Stripe',hint:'Configura la cuenta del restaurante en Stripe. Ahí se solicitan los datos fiscales, de identidad y bancarios; no los guardamos en Delishio.',ready:'Listo para cobrar y recibir depósitos',pending:'Configuración o verificación pendiente',none:'Cuenta sin configurar',unavailable:'El servicio de cobros aún no está habilitado. Contacta al Super Administrador.',test:'Modo de prueba · no se mueve dinero real',live:'Modo real',country:'País del negocio',select:'Selecciona el país',us:'Estados Unidos',mx:'México',countryHint:'El país debe corresponder al negocio legal; es independiente de la moneda. Stripe debe admitir la conexión con la plataforma.',start:'Configurar en Stripe',continue:'Continuar en Stripe',refresh:'Actualizar estado',dashboard:'Abrir panel de Stripe',charges:'Cobros habilitados',payouts:'Depósitos habilitados',yes:'Sí',no:'No',reference:'Referencia de cuenta',processing:'Consultando Stripe…',retryHint:'Si el alta falla, actualiza el estado antes de reintentar: la cuenta puede haberse creado y estar pendiente de completar.'},
  en: {title:'Online payments with Stripe',hint:'Set up the restaurant account in Stripe. Tax, identity and banking information is collected there, not stored in Delishio.',ready:'Ready for payments and payouts',pending:'Setup or verification pending',none:'Account not configured',unavailable:'Online payments are not enabled yet. Contact the Super Administrator.',test:'Test mode · no real money moves',live:'Live mode',country:'Business country',select:'Select a country',us:'United States',mx:'Mexico',countryHint:'Use the legal business country, independently of its currency. Stripe must support connecting it to the platform.',start:'Set up in Stripe',continue:'Continue in Stripe',refresh:'Refresh status',dashboard:'Open Stripe dashboard',charges:'Payments enabled',payouts:'Payouts enabled',yes:'Yes',no:'No',reference:'Account reference',processing:'Checking Stripe…',retryHint:'If setup fails, refresh the status before retrying: the account may have been created and still need onboarding.'},
};

@Component({selector:'app-stripe-connect',standalone:false,templateUrl:'./stripe-connect.component.html',
  styles:[':host {display:block;margin-top:1.5rem} section {display:grid;gap:1rem} h2,p {margin:0} .hint {color:var(--d-muted);font-size:.875rem;line-height:1.6} .actions {display:flex;gap:.75rem;flex-wrap:wrap} dl {display:grid;grid-template-columns:1fr auto;gap:.5rem} dd {margin:0} code {overflow-wrap:anywhere}']})
export class StripeConnectComponent implements OnInit, OnChanges, OnDestroy {
  @Input() restaurantId?: number;
  private readonly api=inject(ApiService);
  private readonly session=inject(SessionService);
  private readonly route=inject(ActivatedRoute);
  private readonly router=inject(Router);
  private readonly host=inject(ElementRef<HTMLElement>);
  private destroyed=false;
  private returned=false;
  protected get english():boolean {return this.session.user?.locale==='en';}
  protected get text(){return copy[this.english?'en':'es'];}
  protected readonly state=new ApiFormState(()=>this.english?'en':'es');
  protected readonly status=signal<StripeConnection|null>(null);
  protected readonly country=signal('');
  ngOnInit():void {void this.load();}
  ngOnChanges(changes:SimpleChanges):void {if(changes['restaurantId']&&!changes['restaurantId'].firstChange){this.status.set(null);void this.load();}}
  ngOnDestroy():void {this.destroyed=true;}
  protected selectCountry(event:Event):void {this.country.set((event.target as HTMLSelectElement).value);}
  protected async load():Promise<void>{
    if(this.state.busy()||this.destroyed)return;
    const id=this.restaurantId,token=this.session.token;
    await this.state.run(async()=>{const {data}=await this.api.getStripeConnection(id);if(!this.destroyed&&id===this.restaurantId&&token===this.session.token)this.status.set(data.data);});
    if(this.destroyed)return;
    if(id!==this.restaurantId){void this.load();return;}
    await this.checkAccess(token);
    if(this.session.token!==token)return;
    const callback=this.route.snapshot.queryParamMap.get('stripe');
    if(!this.returned&&this.status()&&['return','refresh'].includes(callback??'')){
      this.returned=true;
      await this.router.navigate([],{relativeTo:this.route,queryParams:{stripe:null,stripe_restaurant:null},queryParamsHandling:'merge',replaceUrl:true});
      if(callback==='refresh'&&this.status()?.connected)await this.start();
    }
  }
  protected async start():Promise<void>{
    const status=this.status();if(this.state.busy()||!this.active()||!status?.platform_configured||(!status.connected&&!['US','MX'].includes(this.country())))return;
    const token=this.session.token,id=this.restaurantId;
    await this.state.run(async()=>{
      const {data}=await this.api.startStripeOnboarding(status.connected?{}:{country:this.country() as 'US'|'MX'},id);
      if(this.destroyed||!this.active()||this.session.token!==token||id!==this.restaurantId)return;
      const url=new URL(data.url);
      if(url.protocol!=='https:'||url.hostname!=='connect.stripe.com')throw new Error('Invalid Stripe URL');
      this.redirect(url.href);
    });
    if(!this.destroyed&&id!==this.restaurantId){void this.load();return;}
    await this.checkAccess(token);
  }
  private active():boolean {return (this.host.nativeElement.closest('dialog') as HTMLDialogElement|null)?.open!==false;}
  protected redirect(url:string):void {window.location.assign(url);}
  private async checkAccess(token:string|null):Promise<void>{
    if([401,403].includes(this.state.error()?.status??0)&&this.session.token===token){this.session.clear();await this.router.navigate(['/login']);}
  }
}
