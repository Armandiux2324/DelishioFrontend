export interface AssistantColumn {
  key: string;
  label: string;
  unit: 'money' | 'number' | 'text';
}
export interface AssistantTable {
  title: string;
  columns: AssistantColumn[];
  rows: Record<string, string | number | null>[];
  total_rows: number;
  truncated: boolean;
}
export interface AssistantResult {
  tables: AssistantTable[];
  totals: { label: string; value: string; unit: string }[];
  previous?: { label: string; value: string; unit: string }[];
  from: string;
  to: string;
  timezone: string;
  currency: 'MXN' | 'USD';
  notes: string[];
  chart: 'bar' | 'line' | 'table' | 'kpi';
  generated_at: string;
  source: string;
}
export interface AssistantAnswer {
  kind: string;
  text: string;
  title: string;
  result?: AssistantResult;
  links?: { label: string; path: string }[];
}
export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  answer?: AssistantAnswer;
  created_at: string;
}
export interface AssistantConversation {
  id: number;
  title: string;
  messages: AssistantMessage[];
  busy: boolean;
  processing_request_id?: string | null;
  updated_at: string;
}
