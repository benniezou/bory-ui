export type ErpApprovalNodeStatus = 'approved' | 'pending' | 'rejected' | 'skipped' | 'waiting';
export type ErpAuditActionCategory = 'create' | 'update' | 'approve' | 'reject' | 'unapprove' | 'status' | 'system';

export interface ErpApprovalNode {
  nodeId: string;
  nodeName: string;
  stepOrder?: number;
  status: ErpApprovalNodeStatus;
  approverName?: string;
  approverRole?: string;
  actionTime?: string;
  durationText?: string;
  comment?: string;
}

export interface ErpFieldChangeItem {
  fieldProp: string;
  fieldLabel: string;
  oldValue: string | number | boolean | null | undefined;
  newValue: string | number | boolean | null | undefined;
  isNumeric?: boolean;
  precision?: number;
  prefix?: string;
}

export interface ErpAuditLogItem {
  id: string | number;
  category: ErpAuditActionCategory;
  actionTitle: string;
  operatorName: string;
  operatorRole?: string;
  operateTime: string;
  sourceChannel?: string;
  remark?: string;
  fieldChanges?: ErpFieldChangeItem[];
}
