export type ExternalPlatform='doordash'|'ubereats'|'didi'|'rappi';
export interface ExternalSaleItemInput{menu_item_id:number|null;description:string;quantity:number;unit_price:string}
export interface ExternalSaleInput{platform:ExternalPlatform;total_amount:string;commission_amount:string;sale_date?:string;items:ExternalSaleItemInput[]}
export interface ExternalSale extends ExternalSaleInput{id:number;net_amount:string;registered_by_employee_id:number;sale_date:string;items:(ExternalSaleItemInput&{id:number;external_sale_id:number})[]}
export interface ExternalSalesPage{data:ExternalSale[];meta:{current_page:number;last_page:number;total:number}}

export type DeliveryLinkField='ubereats_url'|'didi_url'|'rappi_url'|'doordash_url';
export type DeliveryLinks=Partial<Record<DeliveryLinkField,string|null>>;
export const deliveryPlatforms:readonly {field:DeliveryLinkField;name:string;domains:readonly string[]}[]=[
 {field:'ubereats_url',name:'Uber Eats',domains:['ubereats.com']},
 {field:'didi_url',name:'DiDi Food',domains:['didi-food.com','didiglobal.com']},
 {field:'rappi_url',name:'Rappi',domains:['rappi.com.mx','rappi.com','rappi.com.co','rappi.com.ar','rappi.cl','rappi.com.pe','rappi.com.br','rappi.com.ec','rappi.co.cr','rappi.com.uy']},
 {field:'doordash_url',name:'DoorDash',domains:['doordash.com']},
];
export function validDeliveryUrl(value:unknown,field:DeliveryLinkField):boolean {
 if(value===null||value===undefined||value==='')return true;
 if(typeof value!=='string'||value.length>2048||/[\\\s]/.test(value))return false;
 try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password&&(!url.port||url.port==='443')&&!!deliveryPlatforms.find(p=>p.field===field)?.domains.some(domain=>url.hostname===domain||url.hostname.endsWith('.'+domain));}catch{return false;}
}
