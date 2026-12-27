import { AssistantConversation } from './assistant.models';
import { StripeConnection } from './stripe-connection.models';
import { ReturnableOrderItem, OrderItemReturnInput, OrderItemReturn, OrderItemReturnPage } from './order-item-return.models';
import {AdminReportKind,AdminReportFilter,AdminReportData} from './admin-reports.models';
import {CourtesiesFilter,CourtesiesData} from './courtesies.models';
import {ProductsReportFilter,ProductsReportData} from './products-report.models';
import {SalesSummaryFilter,SalesSummaryData} from './sales-summary.models';
import {TaxAssociationsPage} from './tax-associations.models';
import {OrdersReportFilter,OrdersReportPage} from './orders-report.models';
import {PaymentReportFilter,PaymentTransactionsData} from './payment-transactions.models';
import {DashboardData,DashboardFilter} from './dashboard.models';
import {ExternalSale,ExternalSaleInput,ExternalSalesPage} from './external-platform-sale.models';
import {CustomerPage,CustomerRestaurant,CustomerMenuItem,CustomerPromotion,CustomerOrder,CustomerOrderInput,CustomerPayment,CustomerBalancesPage} from './customer.models';
import {ChefQueuePage,ChefQueueItem,PreparationStatus} from './chef-queue.models';
import {CheckoutInput,CheckoutQuote} from './waiter-order.models';
import {DiscountInput,ExemptionInput,CancellationInput} from './waiter-order.models';
import { CreateWaiterOrder, OrderItemInput, WaiterOrder, WaiterOrdersPage } from './waiter-order.models';
import { CashMovement, CashMovementPayload, CashRegister, OperationsPage, WorkShift, WorkShiftSummary, CashWorkspace, CashPrebillsPage } from './operations.models';
import { AdminCustomer, AdminPage, Promotion, PromotionPayload } from './customer-promotion.models';
import { Employee, EmployeeCreate, EmployeeCreated, EmployeePage, EmployeeUpdate } from './employee.models';
import { MenuItem, MenuItemPayload, MenuItemsPage } from './menu-item.models';
import { InventoryItem, InventoryLoss, InventoryLossPayload, InventoryPage, InventoryPayload, InventorySummary, InventoryMovement, InventoryMovementFilter, InventoryAdjustmentInput } from './inventory.models';
import { CatalogKind, CatalogPage, CatalogPayloads, CatalogRecords } from './catalog.models';
import { RestaurantSettings, RestaurantSettingsValues } from './restaurant-settings.models';
import { inject, Injectable } from '@angular/core';
import axios, { AxiosRequestConfig } from 'axios';
import { environment } from '../../environments/environment';
import { ApiMessage, LoginResult, ProfilePayload, Quote, RegisterPayload, ResetPasswordPayload, Session, User } from './api.models';
import { CreateRestaurantPayload, Restaurant, RestaurantPage, UpdateRestaurantPayload } from './restaurant.models';
import { SessionService } from './session.service';
import { GoogleLoginResult, GoogleCompletionResult } from './api.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly session = inject(SessionService);
  private readonly client = axios.create({ baseURL: environment.apiUrl, headers: { Accept: 'application/json' } });

  constructor() {
    this.client.interceptors.response.use(
      response => response,
      (error: unknown) => {
        if (axios.isAxiosError(error) && error.response?.status === 401 && this.session.token !== null
          && error.config?.headers.get('Authorization') === 'Bearer ' + this.session.token) {
          this.session.clear();
        }
        return Promise.reject(error);
      },
    );
  }

  login(login: string, password: string, locale: 'en' | 'es' = 'es') {
    return this.client.post<LoginResult>('/auth/login', { login: login.trim(), password }, { headers: { 'Accept-Language': locale } });
  }

  googleChallenge() { return this.client.post<{client_id: string; nonce: string}>('/auth/google/challenge'); }
  googleLogin(credential: string, nonce: string, locale: 'en' | 'es') {
    return this.client.post<GoogleLoginResult>('/auth/google', {credential, nonce}, {headers: {'Accept-Language': locale}});
  }
  completeGoogle(ticket: string, payload: {password?: string; password_confirmation?: string; name?: string; username?: string; phone?: string; locale: 'es' | 'en'}) {
    return this.client.post<GoogleCompletionResult>('/auth/google/complete', {ticket, ...payload}, {headers: {'Accept-Language': payload.locale}});
  }

  verifyTwoFactor(ticket: string, code: string, locale: 'en' | 'es' = 'es') {
    return this.client.post<Session>('/auth/login/verify-2fa', { ticket, code }, { headers: { 'Accept-Language': locale } });
  }

  register(payload: RegisterPayload) {
    return this.client.post<ApiMessage>('/auth/register', payload, { headers: { 'Accept-Language': payload.locale } });
  }

  verifyEmail(email: string, code: string, locale: 'en' | 'es') {
    return this.client.post<ApiMessage>('/auth/verify-email', { email, code }, { headers: { 'Accept-Language': locale } });
  }

  resendVerification(email: string, locale: 'en' | 'es') {
    return this.client.post<ApiMessage>('/auth/verify-email/resend', { email }, { headers: { 'Accept-Language': locale } });
  }

  forgotPassword(email: string, locale: 'en' | 'es') {
    return this.client.post<ApiMessage>('/auth/password/forgot', { email }, { headers: { 'Accept-Language': locale } });
  }

  resetPassword(payload: ResetPasswordPayload, locale: 'en' | 'es') {
    return this.client.post<ApiMessage>('/auth/password/reset', payload, { headers: { 'Accept-Language': locale } });
  }

  updateProfile(payload: ProfilePayload) {
    return this.client.patch<User>('/user', payload, this.auth());
  }

  changeAdminPin(password: string, pin: string, confirmation: string) {
    return this.client.put<ApiMessage>('/admin/profile/pin', { password, pin, pin_confirmation: confirmation }, this.auth());
  }

  setTwoFactor(enabled: boolean, password: string) {
    return this.client.post<ApiMessage>('/auth/2fa/' + (enabled ? 'enable' : 'disable'), { password }, this.auth());
  }

  getCatalog<K extends CatalogKind>(kind: K, page = 1) {
    return this.client.get<CatalogPage<CatalogRecords[K]>>('/admin/' + kind, { ...this.auth(), params: { page } });
  }

  getCatalogRecord<K extends CatalogKind>(kind: K, id: number) {
    return this.client.get<{ data: CatalogRecords[K] }>('/admin/' + kind + '/' + id, this.auth());
  }

  createCatalog<K extends CatalogKind>(kind: K, payload: CatalogPayloads[K]) {
    return this.client.post<{ data: CatalogRecords[K] }>('/admin/' + kind, payload, this.auth());
  }

  updateCatalog<K extends CatalogKind>(kind: K, id: number, payload: CatalogPayloads[K]) {
    return this.client.put<{ data: CatalogRecords[K] }>('/admin/' + kind + '/' + id, payload, this.auth());
  }

  deleteCatalog(kind: CatalogKind, id: number) {
    return this.client.delete<void>('/admin/' + kind + '/' + id, this.auth());
  }

  getInventoryItems(page = 1, search = '') { return this.client.get<InventoryPage<InventoryItem>>('/admin/inventory-items', { ...this.auth(), params: { page, ...(search ? { search } : {}) } }); }
  getInventorySummary() {return this.client.get<{data:InventorySummary}>('/admin/inventory/summary',this.auth());}
  getInventoryMovements(page=1, filter:InventoryMovementFilter={}) {return this.client.get<InventoryPage<InventoryMovement>>('/admin/inventory/movements',{...this.auth(),params:{page,...filter}});}
  adjustInventoryItem(id:number,payload:InventoryAdjustmentInput) {return this.client.post<{data:InventoryItem}>('/admin/inventory-items/'+id+'/adjustments',payload,this.auth());}
  getInventoryItem(id: number) { return this.client.get<{ data: InventoryItem }>('/admin/inventory-items/' + id, this.auth()); }
  createInventoryItem(payload: InventoryPayload) { return this.client.post<{ data: InventoryItem }>('/admin/inventory-items', payload, this.auth()); }
  updateInventoryItem(id: number, payload: Partial<InventoryPayload>) { return this.client.put<{ data: InventoryItem }>('/admin/inventory-items/' + id, payload, this.auth()); }
  deleteInventoryItem(id: number) { return this.client.delete<void>('/admin/inventory-items/' + id, this.auth()); }
  getInventoryLosses(page = 1, employeeId?: number) { return this.client.get<InventoryPage<InventoryLoss>>('/admin/inventory-losses', { ...this.auth(), params: { page, ...(employeeId ? { employee_id: employeeId } : {}) } }); }
  getInventoryLoss(id: number) { return this.client.get<{ data: InventoryLoss }>('/admin/inventory-losses/' + id, this.auth()); }
  createInventoryLoss(payload: InventoryLossPayload) { return this.client.post<{ data: InventoryLoss }>('/admin/inventory-losses', payload, this.auth()); }

  getMenuItems(page = 1) { return this.client.get<MenuItemsPage>('/admin/menu-items', { ...this.auth(), params: { page } }); }
  getMenuItem(id: number) { return this.client.get<{ data: MenuItem }>('/admin/menu-items/' + id, this.auth()); }
  createMenuItem(payload: MenuItemPayload) { return this.client.post<{ data: MenuItem }>('/admin/menu-items', payload, this.auth()); }
  updateMenuItem(id: number, payload: Partial<MenuItemPayload>) { return this.client.put<{ data: MenuItem }>('/admin/menu-items/' + id, payload, this.auth()); }
  deleteMenuItem(id: number) { return this.client.delete<void>('/admin/menu-items/' + id, this.auth()); }

  getEmployees(page = 1, excludeSelf = false, search = '') {
    return this.client.get<EmployeePage>('/admin/employees', {
      ...this.auth(),
      params: { page, ...(excludeSelf ? { exclude_self: 1 } : {}), ...(search ? { search } : {}) },
    });
  }
  getEmployee(id: number) { return this.client.get<{data:Employee}>('/admin/employees/' + id, this.auth()); }
  createEmployee(payload: EmployeeCreate) { return this.client.post<EmployeeCreated>('/admin/employees', payload, this.auth()); }
  updateEmployee(id: number, payload: EmployeeUpdate) { return this.client.put<{data:Employee}>('/admin/employees/' + id, payload, this.auth()); }
  deleteEmployee(id: number) { return this.client.delete<void>('/admin/employees/' + id, this.auth()); }

  getAdminCustomers(page = 1) { return this.client.get<AdminPage<AdminCustomer>>('/admin/customers', { ...this.auth(), params: { page } }); }
  getAdminCustomer(id: number) { return this.client.get<{data:AdminCustomer}>('/admin/customers/' + id, this.auth()); }
  getPromotions(page = 1) { return this.client.get<AdminPage<Promotion>>('/admin/promotions', { ...this.auth(), params: { page } }); }
  getPromotion(id: number) { return this.client.get<{data:Promotion}>('/admin/promotions/' + id, this.auth()); }
  createPromotion(payload: PromotionPayload, image?:File) { return this.client.post<{data:Promotion}>('/admin/promotions', image ? this.promotionFormData(payload,image) : payload, this.auth()); }
  updatePromotion(id: number, payload: Partial<PromotionPayload>, image?:File) {if(image)return this.client.post<{data:Promotion}>('/admin/promotions/'+id,this.promotionFormData(payload,image,'PUT'),this.auth());return this.client.put<{data:Promotion}>('/admin/promotions/' + id, payload, this.auth()); }
  private promotionFormData(payload:Partial<PromotionPayload>,image:File,method?:'PUT'):FormData {const body=new FormData();if(method)body.append('_method',method);body.append('payload',JSON.stringify(payload));body.append('image',image);return body;}
  deletePromotion(id: number) { return this.client.delete<void>('/admin/promotions/' + id, this.auth()); }

  getWorkShifts(page = 1, search = '') { return this.client.get<OperationsPage<WorkShift>>('/work-shifts', { ...this.auth(), params: { page, ...(search ? { search } : {}) } }); }
  getWorkShiftSummary() { return this.client.get<{ data: WorkShiftSummary }>('/work-shifts/summary', this.auth()); }
  clockIn() { return this.client.post<{data:WorkShift}>('/work-shifts', {}, this.auth()); }
  clockOut(id: number) { return this.client.post<{data:WorkShift}>('/work-shifts/' + id + '/clock-out', {}, this.auth()); }
  getCashRegisters(page = 1) { return this.client.get<OperationsPage<CashRegister>>('/cash-registers', { ...this.auth(), params: { page } }); }
  getCashWorkspace() { return this.client.get<{data:CashWorkspace}>('/admin/cash-workspace', this.auth()); }
  getCashPrebills(page = 1) { return this.client.get<CashPrebillsPage>('/admin/cash-prebills', { ...this.auth(), params: { page } }); }
  getCashRegister(id: number) { return this.client.get<{data:CashRegister}>('/cash-registers/' + id, this.auth()); }
  openCashRegister(opening_amount: string) { return this.client.post<{data:CashRegister}>('/cash-registers', {opening_amount}, this.auth()); }
  closeCashRegister(id: number, counted_cash: string) { return this.client.post<{data:CashRegister}>('/cash-registers/' + id + '/close', {counted_cash}, this.auth()); }
  getCashMovements(page = 1) { return this.client.get<OperationsPage<CashMovement>>('/admin/cash-movements', { ...this.auth(), params: { page } }); }
  getCashMovement(id: number) { return this.client.get<{data:CashMovement}>('/admin/cash-movements/' + id, this.auth()); }
  createCashMovement(payload: CashMovementPayload) { return this.client.post<{data:CashMovement}>('/admin/cash-movements', payload, this.auth()); }

  discountWaiterOrder(id:number,payload:DiscountInput) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/discounts',payload,this.auth()); }
  courtesyWaiterOrder(id:number,pin:string) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/courtesies',{pin},this.auth()); }
  exemptWaiterOrder(id:number,payload:ExemptionInput) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/tax-exemptions',payload,this.auth()); }
  cancelWaiterOrder(id:number,payload:CancellationInput) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/cancel',payload,this.auth()); }
  cancelWaiterOrderItem(id:number,itemId:number,payload:CancellationInput) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/items/'+itemId+'/cancel',payload,this.auth()); }
  linkWaiterCustomer(id:number,qr_code:string) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/customer',{qr_code},this.auth()); }
  previewWaiterCheckout(id:number,payload:CheckoutInput) { return this.client.post<{data:CheckoutQuote}>('/waiter/orders/'+id+'/checkout-preview',payload,this.auth()); }
  closeWaiterOrder(id:number,payload:CheckoutInput) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/'+id+'/close',payload,this.auth()); }
  getChefQueue(page=1,status?:PreparationStatus) { return this.client.get<ChefQueuePage>('/chef/queue',{...this.auth(),params:{page,...(status?{status}:{})}}); }
  updateChefQueueItem(id:number,status:'in_preparation'|'ready') { return this.client.patch<{data:ChefQueueItem}>('/chef/queue/'+id,{status},this.auth()); }
  getCustomerRestaurants(page=1,filters:Record<string,string|number>={}){return this.client.get<CustomerPage<CustomerRestaurant>>('/customer/restaurants',{...this.auth(),params:{page,...filters}});}
  getCustomerRestaurant(id:number){return this.client.get<{data:CustomerRestaurant}>('/customer/restaurants/'+id,this.auth());}
  getCustomerMenu(id:number,page=1,filters:Record<string,string|number>={}){return this.client.get<CustomerPage<CustomerMenuItem>>('/customer/restaurants/'+id+'/menu',{...this.auth(),params:{page,...filters}});}
  getCustomerPromotions(id:number,page=1){return this.client.get<CustomerPage<CustomerPromotion>>('/customer/restaurants/'+id+'/promotions',{...this.auth(),params:{page}});}
  createCustomerOrder(id:number,payload:CustomerOrderInput,key:string){return this.client.post<{data:CustomerOrder}>('/customer/restaurants/'+id+'/orders',payload,{headers:{...this.auth().headers,'Idempotency-Key':key}});}
  getCustomerOrders(page=1,filters:Record<string,string|number>={}){return this.client.get<CustomerPage<CustomerOrder>>('/customer/orders',{...this.auth(),params:{page,...filters}});}
  getCustomerOrder(id:number){return this.client.get<{data:CustomerOrder}>('/customer/orders/'+id,this.auth());}
  getCustomerPayment(id:number){return this.client.post<{data:CustomerPayment}>('/customer/orders/'+id+'/payment',{},this.auth());}
  getCustomerBalances(page=1){return this.client.get<CustomerBalancesPage>('/customer/loyalty-balances',{...this.auth(),params:{page}});}
  getExternalPlatformSales(page=1){return this.client.get<ExternalSalesPage>('/external-platform-sales',{...this.auth(),params:{page}});}
  getExternalPlatformSale(id:number){return this.client.get<{data:ExternalSale}>('/external-platform-sales/'+id,this.auth());}
  updateExternalPlatformSale(id:number,payload:ExternalSaleInput){return this.client.put<{data:ExternalSale}>('/external-platform-sales/'+id,payload,this.auth());}
  deleteExternalPlatformSale(id:number){return this.client.delete('/external-platform-sales/'+id,this.auth());}
  createExternalPlatformSale(payload:ExternalSaleInput){return this.client.post<{data:ExternalSale}>('/external-platform-sales',payload,this.auth());}
  getAdminDashboard(filter:DashboardFilter){return this.client.get<{data:DashboardData}>('/admin/dashboard',{...this.auth(),params:filter});}
  getProductsReport(filter:ProductsReportFilter){return this.client.get<{data:ProductsReportData}>('/admin/reports/products',{...this.auth(),params:filter});}
  getOrderItemReturns(page = 1, search = '') {
    return this.client.get<OrderItemReturnPage>('/admin/order-item-returns', { ...this.auth(), params: { page, ...(search ? { search } : {}) } });
  }

  getReturnableOrderItems(orderId: number) {
    return this.client.get<{data: ReturnableOrderItem[]}>('/admin/orders/' + orderId + '/items', this.auth());
  }
  recordOrderItemReturn(orderId: number, itemId: number, payload: OrderItemReturnInput, key: string) {
    return this.client.post<{data: OrderItemReturn}>('/admin/orders/' + orderId + '/items/' + itemId + '/returns', payload,
      {headers: {...this.auth().headers, 'Idempotency-Key': key}});
  }
  async exportProductsReport(filter:ProductsReportFilter){try{return await this.client.get<Blob>('/admin/reports/products',{...this.auth(),params:{...filter,format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getAdminReport(kind:AdminReportKind,filter:AdminReportFilter){return this.client.get<{data:AdminReportData}>('/admin/reports/'+kind,{...this.auth(),params:filter});}
  async exportAdminReport(kind:AdminReportKind,filter:AdminReportFilter){try{return await this.client.get<Blob>('/admin/reports/'+kind,{...this.auth(),params:{...filter,format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getCourtesiesReport(filter:CourtesiesFilter){return this.client.get<{data:CourtesiesData}>('/admin/reports/courtesies',{...this.auth(),params:filter});}
  async exportCourtesiesReport(filter:CourtesiesFilter){try{return await this.client.get<Blob>('/admin/reports/courtesies',{...this.auth(),params:{...filter,format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getSalesSummaryReport(filter:SalesSummaryFilter){return this.client.get<{data:SalesSummaryData}>('/admin/reports/sales-summary',{...this.auth(),params:filter});}
  async exportSalesSummaryReport(filter:SalesSummaryFilter){try{return await this.client.get<Blob>('/admin/reports/sales-summary',{...this.auth(),params:{...filter,format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getPaymentTransactionsReport(filter:PaymentReportFilter){return this.client.get<{data:PaymentTransactionsData}>('/admin/reports/payment-transactions',{...this.auth(),params:filter});}
  async exportPaymentTransactionsReport(filter:PaymentReportFilter){try{return await this.client.get<Blob>('/admin/reports/payment-transactions',{...this.auth(),params:{...filter,format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getOrdersReport(filter:OrdersReportFilter,page=1){return this.client.get<OrdersReportPage>('/admin/reports/orders',{...this.auth(),params:{...filter,page}});}
  async exportOrdersReport(filter:OrdersReportFilter){try{return await this.client.get<Blob>('/admin/reports/orders',{...this.auth(),params:{...filter,format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getTaxAssociationsReport(page=1){return this.client.get<TaxAssociationsPage>('/admin/reports/tax-associations',{...this.auth(),params:{page}});}
  async exportTaxAssociationsReport(){try{return await this.client.get<Blob>('/admin/reports/tax-associations',{...this.auth(),params:{format:'xlsx'},responseType:'blob'});}catch(error){if(axios.isAxiosError(error)&&error.response?.data instanceof Blob){try{error.response.data=JSON.parse(await error.response.data.text());}catch{}}throw error;}}
  getWaiterOrder(id: number) { return this.client.get<{data:WaiterOrder}>('/waiter/orders/' + id, this.auth()); }
  createWaiterOrder(payload: CreateWaiterOrder) { return this.client.post<{data:WaiterOrder}>('/waiter/orders', payload, this.auth()); }
  getWaiterMenu(page = 1) { return this.client.get<CatalogPage<MenuItem>>('/waiter/menu-items', { ...this.auth(), params: { page } }); }
  addWaiterOrderItem(orderId: number, payload: OrderItemInput) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/' + orderId + '/items', payload, this.auth()); }
  updateWaiterOrderItem(orderId: number, itemId: number, payload: Omit<OrderItemInput,'menu_item_id'>) { return this.client.patch<{data:WaiterOrder}>('/waiter/orders/' + orderId + '/items/' + itemId, payload, this.auth()); }
  removeWaiterOrderItem(orderId: number, itemId: number) { return this.client.delete<void>('/waiter/orders/' + orderId + '/items/' + itemId, this.auth()); }
  confirmWaiterOrder(orderId: number) { return this.client.post<{data:WaiterOrder}>('/waiter/orders/' + orderId + '/confirm', {}, this.auth()); }

  getRestaurantSettings() {
    return this.client.get<{ data: RestaurantSettings }>('/admin/restaurant/configuration', this.auth());
  }

  updateRestaurantSettings(payload: Partial<RestaurantSettingsValues>, logo?: File) {
    if (logo) {
      const body = new FormData(); body.append('_method', 'PATCH'); body.append('logo', logo);
      for (const [key, value] of Object.entries(payload)) body.append(key, value === null ? '' : typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
      return this.client.post<{data: RestaurantSettings}>('/admin/restaurant/configuration', body, this.auth());
    }
    return this.client.patch<{ data: RestaurantSettings }>('/admin/restaurant/configuration', payload, this.auth());
  }

  getRestaurants(page = 1) {
    return this.client.get<RestaurantPage>('/auth/super-admin/restaurants', { ...this.auth(), params: { page } });
  }

  getRestaurant(id: number) {
    return this.client.get<{ data: Restaurant }>('/auth/super-admin/restaurants/' + id, this.auth());
  }

  createRestaurant(payload: CreateRestaurantPayload) {
    return this.client.post<{ data: Restaurant }>('/auth/super-admin/restaurants', payload, this.auth());
  }

  getStripeConnection(restaurantId?: number) {
    return this.client.get<{data:StripeConnection}>(restaurantId === undefined ? '/admin/stripe-connect' : '/auth/super-admin/restaurants/'+restaurantId+'/stripe-connect',this.auth());
  }
  startStripeOnboarding(payload: {country?:'US'|'MX'},restaurantId?:number) {
    return this.client.post<{url:string}>(restaurantId === undefined ? '/admin/stripe-connect/onboarding' : '/auth/super-admin/restaurants/'+restaurantId+'/stripe-connect/onboarding',payload,this.auth());
  }
  updateRestaurant(id: number, payload: UpdateRestaurantPayload, logo?:File) {
    if(logo){const body=new FormData();body.append('_method','PUT');body.append('logo',logo);for(const [key,value] of Object.entries(payload))body.append(key,value===null?'':String(value));return this.client.post<{data:Restaurant}>('/auth/super-admin/restaurants/'+id,body,this.auth());}
    return this.client.put<{ data: Restaurant }>('/auth/super-admin/restaurants/' + id, payload, this.auth());
  }

  activateRestaurant(id: number) {
    return this.client.post<{ data: Restaurant }>('/auth/super-admin/restaurants/' + id + '/activate', {}, this.auth());
  }

  suspendRestaurant(id: number) {
    return this.client.post<{ data: Restaurant }>('/auth/super-admin/restaurants/' + id + '/suspend', {}, this.auth());
  }

  deleteRestaurant(id: number) {
    return this.client.delete<ApiMessage>('/auth/super-admin/restaurants/' + id, this.auth());
  }

  getUser() {
    return this.client.get<User>('/user', this.auth());
  }

  logout() {
    return this.client.post('/auth/logout', {}, this.auth());
  }

  getWaiterOrders(page: number) {
    return this.client.get<WaiterOrdersPage>('/waiter/orders', { ...this.auth(), params: { page } });
  }

  getCheckoutPreview(orderId: number) {
    return this.client.post<{ data: Quote }>(
      '/waiter/orders/' + orderId + '/checkout-preview', { payments: [] }, this.auth(),
    );
  }

  assistantConversations(){return this.client.get<{data:AssistantConversation[]}>('/admin/assistant/conversations',this.auth());}
  createAssistantConversation(){return this.client.post<{data:AssistantConversation}>('/admin/assistant/conversations',{},this.auth());}
  assistantConversation(id:number){return this.client.get<{data:AssistantConversation}>('/admin/assistant/conversations/'+id,this.auth());}
  deleteAssistantConversation(id:number){return this.client.delete('/admin/assistant/conversations/'+id,this.auth());}
  askAssistant(id:number,requestId:string,message:string,signal:AbortSignal){return this.client.post<{data:AssistantConversation}>('/admin/assistant/conversations/'+id+'/messages',{request_id:requestId,message},{...this.auth(),signal,timeout:250000});}
  cancelAssistant(id:number,requestId:string){return this.client.post('/admin/assistant/conversations/'+id+'/cancel',{request_id:requestId},this.auth());}
  private auth(): AxiosRequestConfig {
    return { headers: { Authorization: 'Bearer ' + this.session.token } };
  }
}
