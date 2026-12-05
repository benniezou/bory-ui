import type { FormRules } from 'element-plus';

export type ErpDocStatus = 'draft' | 'pending' | 'approved' | 'completed' | 'rejected' | 'cancelled';

export interface ErpStatusStampConfig {
  label: string;
  theme: 'draft' | 'pending' | 'approved' | 'completed' | 'danger';
}

export type ErpHeaderFieldType = 'text' | 'number' | 'select' | 'date' | 'datetime' | 'textarea' | 'switch';

export interface ErpHeaderOption {
  label: string;
  value: string | number | boolean;
  disabled?: boolean;
}

export interface ErpHeaderField {
  prop: string;
  label: string;
  type?: ErpHeaderFieldType;
  span?: 1 | 2 | 3 | 4;
  required?: boolean;
  readonly?: boolean;
  placeholder?: string;
  options?: ErpHeaderOption[];
  precision?: number;
  rows?: number;
  mono?: boolean;
  rules?: FormRules[string];
}
