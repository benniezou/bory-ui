import type {
  DormFieldMeta,
  DormOption,
  DormResourceConfig
} from './resource'

export const DORM_BASE_FIELD_META: Record<string, DormFieldMeta> = {
  "actualArrivalAt": {
    "prop": "actualArrivalAt",
    "label": "实际到达时间",
    "type": "datetime"
  },
  "actualArrivalFrom": {
    "prop": "actualArrivalFrom",
    "label": "实际到达开始",
    "type": "datetime"
  },
  "actualArrivalTo": {
    "prop": "actualArrivalTo",
    "label": "实际到达结束",
    "type": "datetime"
  },
  "actualCheckinAt": {
    "prop": "actualCheckinAt",
    "label": "实际入住时间",
    "type": "datetime"
  },
  "actualCheckoutAt": {
    "prop": "actualCheckoutAt",
    "label": "实际退宿时间",
    "type": "datetime"
  },
  "actualCost": {
    "prop": "actualCost",
    "label": "实际费用",
    "type": "number"
  },
  "actualEndAt": {
    "prop": "actualEndAt",
    "label": "实际结束时间",
    "type": "datetime"
  },
  "actualLeaveAt": {
    "prop": "actualLeaveAt",
    "label": "实际离开时间",
    "type": "datetime"
  },
  "actualQuantity": {
    "prop": "actualQuantity",
    "label": "实际数量",
    "type": "number"
  },
  "actualStartAt": {
    "prop": "actualStartAt",
    "label": "实际开始时间",
    "type": "datetime"
  },
  "actualTime": {
    "prop": "actualTime",
    "label": "实际时间",
    "type": "datetime"
  },
  "addressSnapshot": {
    "prop": "addressSnapshot",
    "label": "地址快照",
    "type": "textarea"
  },
  "allocationId": {
    "prop": "allocationId",
    "label": "入住分配",
    "type": "ref",
    "refResource": "allocation"
  },
  "allocationNo": {
    "prop": "allocationNo",
    "label": "分配单号",
    "type": "text"
  },
  "allocationType": {
    "prop": "allocationType",
    "label": "分配类型",
    "type": "select",
    "options": [
      {
        "label": "普通",
        "value": "NORMAL"
      },
      {
        "label": "临时",
        "value": "TEMPORARY"
      },
      {
        "label": "应急",
        "value": "EMERGENCY"
      }
    ]
  },
  "amount": {
    "prop": "amount",
    "label": "金额",
    "type": "number"
  },
  "applicableEmployeeType": {
    "prop": "applicableEmployeeType",
    "label": "适用员工类型",
    "type": "text"
  },
  "applicantEmployeeId": {
    "prop": "applicantEmployeeId",
    "label": "申请人",
    "type": "employee"
  },
  "applicantName": {
    "prop": "applicantName",
    "label": "申请人姓名",
    "type": "text"
  },
  "applicationId": {
    "prop": "applicationId",
    "label": "住宿申请",
    "type": "ref",
    "refResource": "application"
  },
  "applicationNo": {
    "prop": "applicationNo",
    "label": "申请单号",
    "type": "text"
  },
  "applicationReason": {
    "prop": "applicationReason",
    "label": "申请原因",
    "type": "textarea"
  },
  "applicationType": {
    "prop": "applicationType",
    "label": "申请类型",
    "type": "select",
    "options": [
      {
        "label": "新入住",
        "value": "NEW"
      },
      {
        "label": "续住",
        "value": "RENEW"
      },
      {
        "label": "调宿",
        "value": "CHANGE"
      }
    ]
  },
  "areaName": {
    "prop": "areaName",
    "label": "区域名称",
    "type": "text"
  },
  "assetId": {
    "prop": "assetId",
    "label": "资产ID",
    "type": "text"
  },
  "assignedTo": {
    "prop": "assignedTo",
    "label": "责任人",
    "type": "employee"
  },
  "attemptCount": {
    "prop": "attemptCount",
    "label": "尝试次数",
    "type": "number"
  },
  "bedAvailable": {
    "prop": "bedAvailable",
    "label": "空闲床位",
    "type": "number"
  },
  "bedCode": {
    "prop": "bedCode",
    "label": "床位编码",
    "type": "text"
  },
  "bedCount": {
    "prop": "bedCount",
    "label": "床位数",
    "type": "number"
  },
  "bedId": {
    "prop": "bedId",
    "label": "床位",
    "type": "ref",
    "refResource": "bed"
  },
  "bedMaintenance": {
    "prop": "bedMaintenance",
    "label": "维修床位",
    "type": "number"
  },
  "bedName": {
    "prop": "bedName",
    "label": "床位名称",
    "type": "text"
  },
  "bedOccupied": {
    "prop": "bedOccupied",
    "label": "已占床位",
    "type": "number"
  },
  "bedReserved": {
    "prop": "bedReserved",
    "label": "预留床位",
    "type": "number"
  },
  "bedSequence": {
    "prop": "bedSequence",
    "label": "床位序号",
    "type": "number"
  },
  "bedTotal": {
    "prop": "bedTotal",
    "label": "床位总数",
    "type": "number"
  },
  "belongingsRemoved": {
    "prop": "belongingsRemoved",
    "label": "物品已清空",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "billId": {
    "prop": "billId",
    "label": "账单",
    "type": "ref",
    "refResource": "bill"
  },
  "billNo": {
    "prop": "billNo",
    "label": "账单编号",
    "type": "text"
  },
  "billStatus": {
    "prop": "billStatus",
    "label": "账单状态",
    "type": "text"
  },
  "billingEndDate": {
    "prop": "billingEndDate",
    "label": "计费结束日期",
    "type": "date"
  },
  "billingPeriod": {
    "prop": "billingPeriod",
    "label": "计费周期",
    "type": "text"
  },
  "billingStartDate": {
    "prop": "billingStartDate",
    "label": "计费开始日期",
    "type": "date"
  },
  "buildingCode": {
    "prop": "buildingCode",
    "label": "楼栋编码",
    "type": "text"
  },
  "buildingId": {
    "prop": "buildingId",
    "label": "楼栋",
    "type": "ref",
    "refResource": "building"
  },
  "buildingName": {
    "prop": "buildingName",
    "label": "楼栋名称",
    "type": "text"
  },
  "buildingType": {
    "prop": "buildingType",
    "label": "楼栋类型",
    "type": "select",
    "options": [
      {
        "label": "员工宿舍",
        "value": "EMPLOYEE"
      },
      {
        "label": "职工宿舍",
        "value": "STAFF"
      },
      {
        "label": "访客宿舍",
        "value": "VISITOR"
      },
      {
        "label": "混合",
        "value": "MIXED"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "businessId": {
    "prop": "businessId",
    "label": "业务单据ID",
    "type": "text"
  },
  "businessType": {
    "prop": "businessType",
    "label": "业务类型",
    "type": "select",
    "options": [
      {
        "label": "住宿申请",
        "value": "APPLICATION"
      },
      {
        "label": "入住分配",
        "value": "ALLOCATION"
      },
      {
        "label": "调宿",
        "value": "TRANSFER"
      },
      {
        "label": "退宿",
        "value": "CHECKOUT"
      },
      {
        "label": "账单",
        "value": "BILL"
      },
      {
        "label": "维修",
        "value": "MAINTENANCE"
      },
      {
        "label": "检查",
        "value": "INSPECTION"
      }
    ]
  },
  "calculationSnapshot": {
    "prop": "calculationSnapshot",
    "label": "计算快照",
    "type": "json",
    "hiddenInTable": true
  },
  "capacity": {
    "prop": "capacity",
    "label": "容量",
    "type": "number"
  },
  "cardCount": {
    "prop": "cardCount",
    "label": "房卡数量",
    "type": "number"
  },
  "cardReturned": {
    "prop": "cardReturned",
    "label": "房卡已归还",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "changeReason": {
    "prop": "changeReason",
    "label": "变更原因",
    "type": "textarea"
  },
  "changeType": {
    "prop": "changeType",
    "label": "变更类型",
    "type": "select",
    "options": [
      {
        "label": "创建",
        "value": "CREATE"
      },
      {
        "label": "更新",
        "value": "UPDATE"
      },
      {
        "label": "状态变更",
        "value": "STATUS_CHANGE"
      },
      {
        "label": "迁移",
        "value": "MOVE"
      },
      {
        "label": "关闭",
        "value": "CLOSE"
      },
      {
        "label": "确认",
        "value": "CONFIRM"
      },
      {
        "label": "取消",
        "value": "CANCEL"
      },
      {
        "label": "完成",
        "value": "COMPLETE"
      }
    ]
  },
  "chargeMethod": {
    "prop": "chargeMethod",
    "label": "计费方式",
    "type": "select",
    "options": [
      {
        "label": "按月",
        "value": "MONTHLY"
      },
      {
        "label": "按日",
        "value": "DAILY"
      },
      {
        "label": "固定",
        "value": "FIXED"
      },
      {
        "label": "计量",
        "value": "METERED"
      }
    ]
  },
  "checkDescription": {
    "prop": "checkDescription",
    "label": "检查说明",
    "type": "text"
  },
  "checkedAt": {
    "prop": "checkedAt",
    "label": "核对时间",
    "type": "datetime"
  },
  "checkedBy": {
    "prop": "checkedBy",
    "label": "核对人",
    "type": "text"
  },
  "checkoutApplicationId": {
    "prop": "checkoutApplicationId",
    "label": "退宿申请",
    "type": "ref",
    "refResource": "checkout"
  },
  "checkoutNo": {
    "prop": "checkoutNo",
    "label": "退宿单号",
    "type": "text"
  },
  "checkoutReason": {
    "prop": "checkoutReason",
    "label": "退宿原因",
    "type": "textarea"
  },
  "closingDate": {
    "prop": "closingDate",
    "label": "停用日期",
    "type": "date"
  },
  "completedAt": {
    "prop": "completedAt",
    "label": "完成时间",
    "type": "datetime"
  },
  "completionNote": {
    "prop": "completionNote",
    "label": "完成说明",
    "type": "textarea"
  },
  "confirmComment": {
    "prop": "confirmComment",
    "label": "确认意见",
    "type": "textarea"
  },
  "confirmResult": {
    "prop": "confirmResult",
    "label": "确认结果",
    "type": "text"
  },
  "confirmedAt": {
    "prop": "confirmedAt",
    "label": "确认时间",
    "type": "datetime"
  },
  "contactMobile": {
    "prop": "contactMobile",
    "label": "联系电话",
    "type": "text"
  },
  "correctiveAction": {
    "prop": "correctiveAction",
    "label": "整改措施",
    "type": "textarea"
  },
  "createdAt": {
    "prop": "createdAt",
    "label": "创建时间",
    "type": "datetime"
  },
  "currencyCode": {
    "prop": "currencyCode",
    "label": "币种",
    "type": "text",
    "defaultValue": "CNY"
  },
  "currentOccupancy": {
    "prop": "currentOccupancy",
    "label": "当前入住人数",
    "type": "number"
  },
  "damageDescription": {
    "prop": "damageDescription",
    "label": "损坏说明",
    "type": "textarea"
  },
  "deductionAmount": {
    "prop": "deductionAmount",
    "label": "扣款金额",
    "type": "number"
  },
  "defaultCapacity": {
    "prop": "defaultCapacity",
    "label": "默认容量",
    "type": "number"
  },
  "departmentId": {
    "prop": "departmentId",
    "label": "部门",
    "type": "department"
  },
  "departmentName": {
    "prop": "departmentName",
    "label": "部门名称",
    "type": "text"
  },
  "description": {
    "prop": "description",
    "label": "问题描述",
    "type": "textarea"
  },
  "dueDate": {
    "prop": "dueDate",
    "label": "截止日期",
    "type": "date"
  },
  "dueFrom": {
    "prop": "dueFrom",
    "label": "截止开始日期",
    "type": "date"
  },
  "dueTo": {
    "prop": "dueTo",
    "label": "截止结束日期",
    "type": "date"
  },
  "effectiveFrom": {
    "prop": "effectiveFrom",
    "label": "生效日期",
    "type": "date"
  },
  "effectiveOn": {
    "prop": "effectiveOn",
    "label": "生效日期查询",
    "type": "date"
  },
  "effectiveTo": {
    "prop": "effectiveTo",
    "label": "失效日期",
    "type": "date"
  },
  "emergencyContact": {
    "prop": "emergencyContact",
    "label": "紧急联系人",
    "type": "textarea"
  },
  "emergencyMobile": {
    "prop": "emergencyMobile",
    "label": "紧急联系电话",
    "type": "text"
  },
  "employeeConfirmed": {
    "prop": "employeeConfirmed",
    "label": "员工已确认",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "employeeConfirmedAt": {
    "prop": "employeeConfirmedAt",
    "label": "员工确认时间",
    "type": "datetime"
  },
  "employeeCount": {
    "prop": "employeeCount",
    "label": "员工数",
    "type": "number"
  },
  "employeeId": {
    "prop": "employeeId",
    "label": "员工",
    "type": "employee"
  },
  "employeeName": {
    "prop": "employeeName",
    "label": "员工姓名",
    "type": "text"
  },
  "employeeType": {
    "prop": "employeeType",
    "label": "员工类型",
    "type": "text"
  },
  "estimatedCost": {
    "prop": "estimatedCost",
    "label": "预估费用",
    "type": "number"
  },
  "exceptionCount": {
    "prop": "exceptionCount",
    "label": "异常数",
    "type": "number"
  },
  "exceptionNo": {
    "prop": "exceptionNo",
    "label": "异常单号",
    "type": "text"
  },
  "exceptionType": {
    "prop": "exceptionType",
    "label": "异常类型",
    "type": "select",
    "options": [
      {
        "label": "超员",
        "value": "OVER_OCCUPANCY"
      },
      {
        "label": "损坏",
        "value": "DAMAGE"
      },
      {
        "label": "未授权",
        "value": "UNAUTHORIZED"
      },
      {
        "label": "逾期",
        "value": "OVERDUE"
      },
      {
        "label": "安全",
        "value": "SAFETY"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "expectedArrivalAt": {
    "prop": "expectedArrivalAt",
    "label": "预计到达时间",
    "type": "datetime"
  },
  "expectedArrivalFrom": {
    "prop": "expectedArrivalFrom",
    "label": "预计到达开始",
    "type": "datetime"
  },
  "expectedArrivalTo": {
    "prop": "expectedArrivalTo",
    "label": "预计到达结束",
    "type": "datetime"
  },
  "expectedQuantity": {
    "prop": "expectedQuantity",
    "label": "应有数量",
    "type": "number"
  },
  "facilities": {
    "prop": "facilities",
    "label": "设施配置",
    "type": "json",
    "hiddenInTable": true
  },
  "facilityCode": {
    "prop": "facilityCode",
    "label": "设施编码",
    "type": "text"
  },
  "facilityId": {
    "prop": "facilityId",
    "label": "设施",
    "type": "ref",
    "refResource": "facility"
  },
  "facilityName": {
    "prop": "facilityName",
    "label": "设施名称",
    "type": "text"
  },
  "facilitySnapshot": {
    "prop": "facilitySnapshot",
    "label": "设施快照",
    "type": "json",
    "hiddenInTable": true
  },
  "facilityStatus": {
    "prop": "facilityStatus",
    "label": "设施状态",
    "type": "text"
  },
  "facilityType": {
    "prop": "facilityType",
    "label": "设施类型",
    "type": "select",
    "options": [
      {
        "label": "家具",
        "value": "FURNITURE"
      },
      {
        "label": "电器",
        "value": "APPLIANCE"
      },
      {
        "label": "安全",
        "value": "SAFETY"
      },
      {
        "label": "网络",
        "value": "NETWORK"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "feeDescription": {
    "prop": "feeDescription",
    "label": "费用描述",
    "type": "text"
  },
  "feeRuleId": {
    "prop": "feeRuleId",
    "label": "费用规则",
    "type": "ref",
    "refResource": "fee-rule"
  },
  "feeType": {
    "prop": "feeType",
    "label": "费用类型",
    "type": "select",
    "options": [
      {
        "label": "租金",
        "value": "RENT"
      },
      {
        "label": "服务费",
        "value": "SERVICE"
      },
      {
        "label": "水费",
        "value": "WATER"
      },
      {
        "label": "电费",
        "value": "ELECTRIC"
      },
      {
        "label": "网络费",
        "value": "INTERNET"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "findingDescription": {
    "prop": "findingDescription",
    "label": "检查发现",
    "type": "textarea"
  },
  "floorCode": {
    "prop": "floorCode",
    "label": "楼层编码",
    "type": "text"
  },
  "floorCount": {
    "prop": "floorCount",
    "label": "楼层数",
    "type": "number"
  },
  "floorId": {
    "prop": "floorId",
    "label": "楼层",
    "type": "ref",
    "refResource": "floor"
  },
  "floorName": {
    "prop": "floorName",
    "label": "楼层名称",
    "type": "text"
  },
  "floorNumber": {
    "prop": "floorNumber",
    "label": "楼层号",
    "type": "number"
  },
  "frequencyType": {
    "prop": "frequencyType",
    "label": "检查频次",
    "type": "select",
    "options": [
      {
        "label": "每日",
        "value": "DAILY"
      },
      {
        "label": "每周",
        "value": "WEEKLY"
      },
      {
        "label": "每月",
        "value": "MONTHLY"
      },
      {
        "label": "每季度",
        "value": "QUARTERLY"
      },
      {
        "label": "每年",
        "value": "YEARLY"
      },
      {
        "label": "单次",
        "value": "ONCE"
      }
    ]
  },
  "gad10CollectStatus": {
    "prop": "gad10CollectStatus",
    "label": "费用归集状态",
    "type": "select",
    "options": [
      {
        "label": "待归集",
        "value": "PENDING"
      },
      {
        "label": "已归集",
        "value": "SYNCED"
      },
      {
        "label": "失败",
        "value": "FAILED"
      },
      {
        "label": "已冲销",
        "value": "REVERSED"
      }
    ]
  },
  "gender": {
    "prop": "gender",
    "label": "性别",
    "type": "select",
    "options": [
      {
        "label": "男",
        "value": "MALE"
      },
      {
        "label": "女",
        "value": "FEMALE"
      },
      {
        "label": "不限",
        "value": "UNRESTRICTED"
      }
    ]
  },
  "genderPolicy": {
    "prop": "genderPolicy",
    "label": "性别策略",
    "type": "select",
    "options": [
      {
        "label": "男",
        "value": "MALE"
      },
      {
        "label": "女",
        "value": "FEMALE"
      },
      {
        "label": "不限",
        "value": "UNRESTRICTED"
      }
    ]
  },
  "generatedAt": {
    "prop": "generatedAt",
    "label": "生成时间",
    "type": "datetime"
  },
  "handedOverBy": {
    "prop": "handedOverBy",
    "label": "移交人",
    "type": "employee"
  },
  "handoverAt": {
    "prop": "handoverAt",
    "label": "移交时间",
    "type": "datetime"
  },
  "handoverNo": {
    "prop": "handoverNo",
    "label": "移交单号",
    "type": "text"
  },
  "inspectedEmployeeId": {
    "prop": "inspectedEmployeeId",
    "label": "被检查人",
    "type": "employee"
  },
  "inspectionAt": {
    "prop": "inspectionAt",
    "label": "检查时间",
    "type": "datetime"
  },
  "inspectionFrom": {
    "prop": "inspectionFrom",
    "label": "检查开始时间",
    "type": "datetime"
  },
  "inspectionId": {
    "prop": "inspectionId",
    "label": "检查记录",
    "type": "ref",
    "refResource": "inspection"
  },
  "inspectionItemId": {
    "prop": "inspectionItemId",
    "label": "检查项目",
    "type": "ref",
    "refResource": "inspection-item"
  },
  "inspectionNo": {
    "prop": "inspectionNo",
    "label": "检查单号",
    "type": "text"
  },
  "inspectionNote": {
    "prop": "inspectionNote",
    "label": "核对说明",
    "type": "textarea"
  },
  "inspectionResult": {
    "prop": "inspectionResult",
    "label": "检查结果",
    "type": "select",
    "options": [
      {
        "label": "待检查",
        "value": "PENDING"
      },
      {
        "label": "通过",
        "value": "PASSED"
      },
      {
        "label": "不通过",
        "value": "FAILED"
      },
      {
        "label": "需整改",
        "value": "RECTIFICATION"
      }
    ]
  },
  "inspectionResultId": {
    "prop": "inspectionResultId",
    "label": "检查结果明细",
    "type": "ref",
    "refResource": "inspection-result"
  },
  "inspectionScope": {
    "prop": "inspectionScope",
    "label": "检查范围",
    "type": "select",
    "options": [
      {
        "label": "楼栋",
        "value": "BUILDING"
      },
      {
        "label": "楼层",
        "value": "FLOOR"
      },
      {
        "label": "房间",
        "value": "ROOM"
      },
      {
        "label": "全部",
        "value": "ALL"
      }
    ]
  },
  "inspectionTo": {
    "prop": "inspectionTo",
    "label": "检查结束时间",
    "type": "datetime"
  },
  "inspectionType": {
    "prop": "inspectionType",
    "label": "检查类型",
    "type": "select",
    "options": [
      {
        "label": "卫生",
        "value": "HYGIENE"
      },
      {
        "label": "安全",
        "value": "SAFETY"
      },
      {
        "label": "设施",
        "value": "FACILITY"
      },
      {
        "label": "综合",
        "value": "COMPREHENSIVE"
      }
    ]
  },
  "inspectorEmployeeId": {
    "prop": "inspectorEmployeeId",
    "label": "检查人",
    "type": "employee"
  },
  "issueDescription": {
    "prop": "issueDescription",
    "label": "问题描述",
    "type": "textarea"
  },
  "issuedAt": {
    "prop": "issuedAt",
    "label": "下发时间",
    "type": "datetime"
  },
  "itemCategory": {
    "prop": "itemCategory",
    "label": "项目分类",
    "type": "select",
    "options": [
      {
        "label": "卫生",
        "value": "HYGIENE"
      },
      {
        "label": "安全",
        "value": "SAFETY"
      },
      {
        "label": "设施",
        "value": "FACILITY"
      },
      {
        "label": "秩序",
        "value": "ORDER"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "itemCode": {
    "prop": "itemCode",
    "label": "项目编码",
    "type": "text"
  },
  "itemCondition": {
    "prop": "itemCondition",
    "label": "物品状况",
    "type": "select",
    "options": [
      {
        "label": "完好",
        "value": "NORMAL"
      },
      {
        "label": "损坏",
        "value": "DAMAGED"
      },
      {
        "label": "丢失",
        "value": "LOST"
      },
      {
        "label": "不适用",
        "value": "NOT_APPLICABLE"
      }
    ]
  },
  "itemName": {
    "prop": "itemName",
    "label": "物品名称",
    "type": "text"
  },
  "itemNameSnapshot": {
    "prop": "itemNameSnapshot",
    "label": "项目名称快照",
    "type": "text"
  },
  "itemType": {
    "prop": "itemType",
    "label": "物品类型",
    "type": "select",
    "options": [
      {
        "label": "钥匙",
        "value": "KEY"
      },
      {
        "label": "房卡",
        "value": "CARD"
      },
      {
        "label": "家具",
        "value": "FURNITURE"
      },
      {
        "label": "电器",
        "value": "APPLIANCE"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "keyCount": {
    "prop": "keyCount",
    "label": "钥匙数量",
    "type": "number"
  },
  "keyReturned": {
    "prop": "keyReturned",
    "label": "钥匙已归还",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "keyword": {
    "prop": "keyword",
    "label": "关键字",
    "type": "text"
  },
  "lastAttemptAt": {
    "prop": "lastAttemptAt",
    "label": "最近尝试时间",
    "type": "datetime"
  },
  "lineNo": {
    "prop": "lineNo",
    "label": "行号",
    "type": "text"
  },
  "lineType": {
    "prop": "lineType",
    "label": "明细类型",
    "type": "select",
    "options": [
      {
        "label": "材料",
        "value": "MATERIAL"
      },
      {
        "label": "人工",
        "value": "LABOR"
      },
      {
        "label": "服务",
        "value": "SERVICE"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "locationId": {
    "prop": "locationId",
    "label": "地点",
    "type": "location"
  },
  "maintenanceId": {
    "prop": "maintenanceId",
    "label": "维修单",
    "type": "ref",
    "refResource": "maintenance"
  },
  "maintenanceNo": {
    "prop": "maintenanceNo",
    "label": "维修单号",
    "type": "text"
  },
  "maintenanceResult": {
    "prop": "maintenanceResult",
    "label": "维修结果",
    "type": "textarea"
  },
  "maintenanceType": {
    "prop": "maintenanceType",
    "label": "维修类型",
    "type": "select",
    "options": [
      {
        "label": "电气",
        "value": "ELECTRIC"
      },
      {
        "label": "水暖",
        "value": "WATER"
      },
      {
        "label": "家具",
        "value": "FURNITURE"
      },
      {
        "label": "网络",
        "value": "NETWORK"
      },
      {
        "label": "建筑",
        "value": "BUILDING"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "managerEmployeeId": {
    "prop": "managerEmployeeId",
    "label": "负责人",
    "type": "employee"
  },
  "maxScore": {
    "prop": "maxScore",
    "label": "满分",
    "type": "number"
  },
  "monthlyFeeAmount": {
    "prop": "monthlyFeeAmount",
    "label": "月费用金额",
    "type": "number"
  },
  "monthlyRent": {
    "prop": "monthlyRent",
    "label": "月租金",
    "type": "number"
  },
  "monthlyServiceFee": {
    "prop": "monthlyServiceFee",
    "label": "月服务费",
    "type": "number"
  },
  "objectId": {
    "prop": "objectId",
    "label": "对象ID",
    "type": "text"
  },
  "objectType": {
    "prop": "objectType",
    "label": "对象类型",
    "type": "select",
    "options": [
      {
        "label": "楼栋",
        "value": "BUILDING"
      },
      {
        "label": "楼层",
        "value": "FLOOR"
      },
      {
        "label": "房间",
        "value": "ROOM"
      },
      {
        "label": "床位",
        "value": "BED"
      },
      {
        "label": "设施",
        "value": "FACILITY"
      }
    ]
  },
  "occupancyRate": {
    "prop": "occupancyRate",
    "label": "入住率",
    "type": "number"
  },
  "occurredAt": {
    "prop": "occurredAt",
    "label": "发生时间",
    "type": "datetime"
  },
  "occurredFrom": {
    "prop": "occurredFrom",
    "label": "发生开始",
    "type": "datetime"
  },
  "occurredTo": {
    "prop": "occurredTo",
    "label": "发生结束",
    "type": "datetime"
  },
  "openingDate": {
    "prop": "openingDate",
    "label": "启用日期",
    "type": "date"
  },
  "operatedAt": {
    "prop": "operatedAt",
    "label": "操作时间",
    "type": "datetime"
  },
  "operatedFrom": {
    "prop": "operatedFrom",
    "label": "操作开始",
    "type": "datetime"
  },
  "operatedTo": {
    "prop": "operatedTo",
    "label": "操作结束",
    "type": "datetime"
  },
  "operatorId": {
    "prop": "operatorId",
    "label": "操作人",
    "type": "employee"
  },
  "outstandingAmount": {
    "prop": "outstandingAmount",
    "label": "未收金额",
    "type": "number"
  },
  "overallRemark": {
    "prop": "overallRemark",
    "label": "总体备注",
    "type": "textarea"
  },
  "paidAmount": {
    "prop": "paidAmount",
    "label": "已付金额",
    "type": "number"
  },
  "paymentAmount": {
    "prop": "paymentAmount",
    "label": "付款金额",
    "type": "number"
  },
  "planId": {
    "prop": "planId",
    "label": "检查计划",
    "type": "ref",
    "refResource": "inspection-plan"
  },
  "planName": {
    "prop": "planName",
    "label": "计划名称",
    "type": "text"
  },
  "planNo": {
    "prop": "planNo",
    "label": "计划编号",
    "type": "text"
  },
  "plannedCheckinDate": {
    "prop": "plannedCheckinDate",
    "label": "计划入住日期",
    "type": "date"
  },
  "plannedCheckoutAt": {
    "prop": "plannedCheckoutAt",
    "label": "计划退宿时间",
    "type": "datetime"
  },
  "plannedCheckoutDate": {
    "prop": "plannedCheckoutDate",
    "label": "计划退宿日期",
    "type": "date"
  },
  "plannedEndAt": {
    "prop": "plannedEndAt",
    "label": "计划结束时间",
    "type": "datetime"
  },
  "plannedEndDate": {
    "prop": "plannedEndDate",
    "label": "计划结束日期",
    "type": "date"
  },
  "plannedEndFrom": {
    "prop": "plannedEndFrom",
    "label": "计划结束开始",
    "type": "datetime"
  },
  "plannedEndTo": {
    "prop": "plannedEndTo",
    "label": "计划结束截止",
    "type": "datetime"
  },
  "plannedStartAt": {
    "prop": "plannedStartAt",
    "label": "计划开始时间",
    "type": "datetime"
  },
  "plannedStartDate": {
    "prop": "plannedStartDate",
    "label": "计划开始日期",
    "type": "date"
  },
  "plannedStartFrom": {
    "prop": "plannedStartFrom",
    "label": "计划开始开始",
    "type": "datetime"
  },
  "plannedStartTo": {
    "prop": "plannedStartTo",
    "label": "计划开始截止",
    "type": "datetime"
  },
  "plannedTransferAt": {
    "prop": "plannedTransferAt",
    "label": "计划调宿时间",
    "type": "datetime"
  },
  "priority": {
    "prop": "priority",
    "label": "优先级",
    "type": "select",
    "options": [
      {
        "label": "低",
        "value": "LOW"
      },
      {
        "label": "普通",
        "value": "NORMAL"
      },
      {
        "label": "高",
        "value": "HIGH"
      },
      {
        "label": "紧急",
        "value": "URGENT"
      }
    ]
  },
  "problemDescription": {
    "prop": "problemDescription",
    "label": "问题描述",
    "type": "textarea"
  },
  "purchaseDate": {
    "prop": "purchaseDate",
    "label": "购买日期",
    "type": "date"
  },
  "quantity": {
    "prop": "quantity",
    "label": "数量",
    "type": "number"
  },
  "reason": {
    "prop": "reason",
    "label": "原因",
    "type": "textarea"
  },
  "receivedBy": {
    "prop": "receivedBy",
    "label": "接收人",
    "type": "employee"
  },
  "recordedBy": {
    "prop": "recordedBy",
    "label": "登记人",
    "type": "employee"
  },
  "rectificationNo": {
    "prop": "rectificationNo",
    "label": "整改单号",
    "type": "text"
  },
  "rectificationRequired": {
    "prop": "rectificationRequired",
    "label": "需要整改",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "relationType": {
    "prop": "relationType",
    "label": "关系类型",
    "type": "select",
    "options": [
      {
        "label": "入住",
        "value": "CHECK_IN"
      },
      {
        "label": "调宿",
        "value": "TRANSFER"
      },
      {
        "label": "退宿",
        "value": "CHECK_OUT"
      },
      {
        "label": "重新分配",
        "value": "REASSIGN"
      }
    ]
  },
  "relationshipDesc": {
    "prop": "relationshipDesc",
    "label": "与住客关系",
    "type": "textarea"
  },
  "remark": {
    "prop": "remark",
    "label": "备注",
    "type": "textarea"
  },
  "rentAmount": {
    "prop": "rentAmount",
    "label": "租金金额",
    "type": "number"
  },
  "reportedAt": {
    "prop": "reportedAt",
    "label": "上报时间",
    "type": "datetime"
  },
  "reportedBy": {
    "prop": "reportedBy",
    "label": "上报人",
    "type": "employee"
  },
  "reportedFrom": {
    "prop": "reportedFrom",
    "label": "上报开始",
    "type": "datetime"
  },
  "reportedTo": {
    "prop": "reportedTo",
    "label": "上报结束",
    "type": "datetime"
  },
  "requestedBuildingId": {
    "prop": "requestedBuildingId",
    "label": "意向楼栋",
    "type": "ref",
    "refResource": "building"
  },
  "requestedCheckinDate": {
    "prop": "requestedCheckinDate",
    "label": "意向入住日期",
    "type": "date"
  },
  "requestedCheckinFrom": {
    "prop": "requestedCheckinFrom",
    "label": "意向入住开始",
    "type": "date"
  },
  "requestedCheckinTo": {
    "prop": "requestedCheckinTo",
    "label": "意向入住截止",
    "type": "date"
  },
  "requestedCheckoutDate": {
    "prop": "requestedCheckoutDate",
    "label": "意向退宿日期",
    "type": "date"
  },
  "requestedRoomTypeId": {
    "prop": "requestedRoomTypeId",
    "label": "意向房型",
    "type": "ref",
    "refResource": "type"
  },
  "requiredFlag": {
    "prop": "requiredFlag",
    "label": "必填",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "residentEmployeeId": {
    "prop": "residentEmployeeId",
    "label": "住宿员工",
    "type": "employee"
  },
  "resolution": {
    "prop": "resolution",
    "label": "处理结果",
    "type": "textarea"
  },
  "resolvedAt": {
    "prop": "resolvedAt",
    "label": "解决时间",
    "type": "datetime"
  },
  "resourceId": {
    "prop": "resourceId",
    "label": "资源ID",
    "type": "text"
  },
  "responsibleEmployeeId": {
    "prop": "responsibleEmployeeId",
    "label": "责任人",
    "type": "employee"
  },
  "resultMessage": {
    "prop": "resultMessage",
    "label": "结果信息",
    "type": "textarea"
  },
  "resultValue": {
    "prop": "resultValue",
    "label": "检查结果值",
    "type": "select",
    "options": [
      {
        "label": "通过",
        "value": "PASS"
      },
      {
        "label": "不通过",
        "value": "FAIL"
      },
      {
        "label": "不适用",
        "value": "NA"
      }
    ]
  },
  "reviewComment": {
    "prop": "reviewComment",
    "label": "复核意见",
    "type": "textarea"
  },
  "reviewResult": {
    "prop": "reviewResult",
    "label": "复核结果",
    "type": "select",
    "options": [
      {
        "label": "通过",
        "value": "APPROVED"
      },
      {
        "label": "驳回",
        "value": "REJECTED"
      },
      {
        "label": "退回",
        "value": "RETURNED"
      }
    ]
  },
  "reviewedAt": {
    "prop": "reviewedAt",
    "label": "复核时间",
    "type": "datetime"
  },
  "reviewerId": {
    "prop": "reviewerId",
    "label": "复核人",
    "type": "employee"
  },
  "roomArea": {
    "prop": "roomArea",
    "label": "房间面积",
    "type": "number"
  },
  "roomCode": {
    "prop": "roomCode",
    "label": "房间编码",
    "type": "text"
  },
  "roomCondition": {
    "prop": "roomCondition",
    "label": "房间状况",
    "type": "text"
  },
  "roomCount": {
    "prop": "roomCount",
    "label": "房间数",
    "type": "number"
  },
  "roomId": {
    "prop": "roomId",
    "label": "房间",
    "type": "ref",
    "refResource": "room"
  },
  "roomInspectionStatus": {
    "prop": "roomInspectionStatus",
    "label": "房间检查状态",
    "type": "select",
    "options": [
      {
        "label": "待检查",
        "value": "PENDING"
      },
      {
        "label": "通过",
        "value": "PASSED"
      },
      {
        "label": "不通过",
        "value": "FAILED"
      },
      {
        "label": "免检",
        "value": "WAIVED"
      }
    ]
  },
  "roomName": {
    "prop": "roomName",
    "label": "房间名称",
    "type": "text"
  },
  "roomTotal": {
    "prop": "roomTotal",
    "label": "房间总数",
    "type": "number"
  },
  "roomTypeId": {
    "prop": "roomTypeId",
    "label": "房型",
    "type": "ref",
    "refResource": "type"
  },
  "ruleCode": {
    "prop": "ruleCode",
    "label": "规则编码",
    "type": "text"
  },
  "ruleName": {
    "prop": "ruleName",
    "label": "规则名称",
    "type": "text"
  },
  "score": {
    "prop": "score",
    "label": "得分",
    "type": "number"
  },
  "scoringEnabled": {
    "prop": "scoringEnabled",
    "label": "启用评分",
    "type": "bool",
    "options": [
      {
        "label": "是",
        "value": 1
      },
      {
        "label": "否",
        "value": 0
      }
    ]
  },
  "serviceFeeAmount": {
    "prop": "serviceFeeAmount",
    "label": "服务费金额",
    "type": "number"
  },
  "serviceProviderId": {
    "prop": "serviceProviderId",
    "label": "服务商ID",
    "type": "text"
  },
  "severity": {
    "prop": "severity",
    "label": "严重程度",
    "type": "select",
    "options": [
      {
        "label": "低",
        "value": "LOW"
      },
      {
        "label": "中",
        "value": "MEDIUM"
      },
      {
        "label": "高",
        "value": "HIGH"
      },
      {
        "label": "严重",
        "value": "CRITICAL"
      }
    ]
  },
  "snapshotDate": {
    "prop": "snapshotDate",
    "label": "快照日期",
    "type": "date"
  },
  "sortOrder": {
    "prop": "sortOrder",
    "label": "排序",
    "type": "number"
  },
  "sourceBedId": {
    "prop": "sourceBedId",
    "label": "源床位",
    "type": "ref",
    "refResource": "bed"
  },
  "sourceBuildingId": {
    "prop": "sourceBuildingId",
    "label": "源楼栋",
    "type": "ref",
    "refResource": "building"
  },
  "sourceId": {
    "prop": "sourceId",
    "label": "来源单据ID",
    "type": "text"
  },
  "sourceRoomId": {
    "prop": "sourceRoomId",
    "label": "源房间",
    "type": "ref",
    "refResource": "room"
  },
  "sourceType": {
    "prop": "sourceType",
    "label": "来源类型",
    "type": "select",
    "options": [
      {
        "label": "住宿申请",
        "value": "APPLICATION"
      },
      {
        "label": "入住分配",
        "value": "ALLOCATION"
      },
      {
        "label": "房间",
        "value": "ROOM"
      },
      {
        "label": "维修",
        "value": "MAINTENANCE"
      },
      {
        "label": "检查",
        "value": "INSPECTION"
      },
      {
        "label": "费用",
        "value": "FEE"
      },
      {
        "label": "其他",
        "value": "OTHER"
      }
    ]
  },
  "specification": {
    "prop": "specification",
    "label": "规格",
    "type": "textarea"
  },
  "status": {
    "prop": "status",
    "label": "状态",
    "type": "text"
  },
  "submittedAt": {
    "prop": "submittedAt",
    "label": "提交时间",
    "type": "datetime"
  },
  "supplierId": {
    "prop": "supplierId",
    "label": "供应商ID",
    "type": "text"
  },
  "syncKey": {
    "prop": "syncKey",
    "label": "同步键",
    "type": "text"
  },
  "syncStatus": {
    "prop": "syncStatus",
    "label": "同步状态",
    "type": "select",
    "options": [
      {
        "label": "待同步",
        "value": "PENDING"
      },
      {
        "label": "成功",
        "value": "SUCCESS"
      },
      {
        "label": "失败",
        "value": "FAILED"
      },
      {
        "label": "已冲销",
        "value": "REVERSED"
      }
    ]
  },
  "targetBedId": {
    "prop": "targetBedId",
    "label": "目标床位",
    "type": "ref",
    "refResource": "bed"
  },
  "targetBuildingId": {
    "prop": "targetBuildingId",
    "label": "目标楼栋",
    "type": "ref",
    "refResource": "building"
  },
  "targetModule": {
    "prop": "targetModule",
    "label": "目标模块",
    "type": "text"
  },
  "targetRecordId": {
    "prop": "targetRecordId",
    "label": "目标记录ID",
    "type": "text"
  },
  "targetRoomId": {
    "prop": "targetRoomId",
    "label": "目标房间",
    "type": "ref",
    "refResource": "room"
  },
  "totalAmount": {
    "prop": "totalAmount",
    "label": "总金额",
    "type": "number"
  },
  "totalScore": {
    "prop": "totalScore",
    "label": "总分",
    "type": "number"
  },
  "transferNo": {
    "prop": "transferNo",
    "label": "调宿单号",
    "type": "text"
  },
  "transferReason": {
    "prop": "transferReason",
    "label": "调宿原因",
    "type": "textarea"
  },
  "typeCode": {
    "prop": "typeCode",
    "label": "类型编码",
    "type": "text"
  },
  "typeDescription": {
    "prop": "typeDescription",
    "label": "类型描述",
    "type": "text"
  },
  "typeName": {
    "prop": "typeName",
    "label": "类型名称",
    "type": "text"
  },
  "unitCode": {
    "prop": "unitCode",
    "label": "单位",
    "type": "text"
  },
  "unitPrice": {
    "prop": "unitPrice",
    "label": "单价",
    "type": "number"
  },
  "updatedAt": {
    "prop": "updatedAt",
    "label": "更新时间",
    "type": "datetime"
  },
  "usageEndDate": {
    "prop": "usageEndDate",
    "label": "使用结束日期",
    "type": "date"
  },
  "usageNo": {
    "prop": "usageNo",
    "label": "使用单号",
    "type": "text"
  },
  "usagePurpose": {
    "prop": "usagePurpose",
    "label": "使用用途",
    "type": "textarea"
  },
  "usageStartDate": {
    "prop": "usageStartDate",
    "label": "使用开始日期",
    "type": "date"
  },
  "verificationResult": {
    "prop": "verificationResult",
    "label": "验收结果",
    "type": "select",
    "options": [
      {
        "label": "通过",
        "value": "PASSED"
      },
      {
        "label": "不通过",
        "value": "FAILED"
      }
    ]
  },
  "verifiedAt": {
    "prop": "verifiedAt",
    "label": "验收时间",
    "type": "datetime"
  },
  "verifiedBy": {
    "prop": "verifiedBy",
    "label": "验收人",
    "type": "employee"
  },
  "visitReason": {
    "prop": "visitReason",
    "label": "来访事由",
    "type": "textarea"
  },
  "visitorMobile": {
    "prop": "visitorMobile",
    "label": "访客手机号",
    "type": "text"
  },
  "visitorName": {
    "prop": "visitorName",
    "label": "访客姓名",
    "type": "text"
  },
  "visitorOrg": {
    "prop": "visitorOrg",
    "label": "访客单位",
    "type": "text"
  },
  "visitorRecordNo": {
    "prop": "visitorRecordNo",
    "label": "访客登记号",
    "type": "text"
  },
  "warrantyExpiry": {
    "prop": "warrantyExpiry",
    "label": "保修截止日期",
    "type": "date"
  }
}

export function resolveDormField(
  prop: string,
  overrides?: Record<string, Partial<DormFieldMeta>>
): DormFieldMeta {
  const base = DORM_BASE_FIELD_META[prop] ?? { prop, label: prop, type: 'text' as const }
  const override = overrides?.[prop]
  if (!override) return base
  return { ...base, ...override, prop }
}

export function resolveDormFields(
  props: string[],
  overrides?: Record<string, Partial<DormFieldMeta>>
): DormFieldMeta[] {
  return props.map((prop) => resolveDormField(prop, overrides))
}

export const DORM_RESOURCES: Record<string, DormResourceConfig> = {
  "type": {
    "key": "type",
    "title": "宿舍类型",
    "baseUrl": "/gad/dorm/type",
    "permissionPrefix": "gad:dorm:type",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "启用",
        "value": "ACTIVE"
      },
      {
        "label": "停用",
        "value": "INACTIVE"
      }
    ],
    "columns": [
      "typeCode",
      "typeName",
      "typeDescription",
      "genderPolicy",
      "defaultCapacity",
      "applicableEmployeeType",
      "status",
      "sortOrder",
      "updatedAt"
    ],
    "queryFields": [
      "genderPolicy",
      "status",
      "keyword"
    ],
    "formFields": [
      "typeCode",
      "typeName",
      "typeDescription",
      "genderPolicy",
      "defaultCapacity",
      "applicableEmployeeType",
      "sortOrder",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "启用",
            "value": "ACTIVE"
          },
          {
            "label": "停用",
            "value": "INACTIVE"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "building": {
    "key": "building",
    "title": "宿舍楼栋",
    "baseUrl": "/gad/dorm/building",
    "permissionPrefix": "gad:dorm:building",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "启用",
        "value": "ACTIVE"
      },
      {
        "label": "暂停",
        "value": "SUSPENDED"
      },
      {
        "label": "关闭",
        "value": "CLOSED"
      }
    ],
    "columns": [
      "buildingCode",
      "buildingName",
      "buildingType",
      "locationId",
      "addressSnapshot",
      "floorCount",
      "roomCount",
      "bedCount",
      "managerEmployeeId",
      "contactMobile",
      "openingDate",
      "closingDate",
      "status",
      "remark",
      "updatedAt"
    ],
    "queryFields": [
      "buildingType",
      "status",
      "locationId",
      "keyword"
    ],
    "formFields": [
      "buildingCode",
      "buildingName",
      "buildingType",
      "locationId",
      "addressSnapshot",
      "floorCount",
      "roomCount",
      "bedCount",
      "managerEmployeeId",
      "contactMobile",
      "openingDate",
      "closingDate",
      "status",
      "remark",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "启用",
            "value": "ACTIVE"
          },
          {
            "label": "暂停",
            "value": "SUSPENDED"
          },
          {
            "label": "关闭",
            "value": "CLOSED"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "floor": {
    "key": "floor",
    "title": "宿舍楼层",
    "baseUrl": "/gad/dorm/floor",
    "permissionPrefix": "gad:dorm:floor",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "启用",
        "value": "ACTIVE"
      },
      {
        "label": "停用",
        "value": "INACTIVE"
      }
    ],
    "columns": [
      "buildingId",
      "floorCode",
      "floorName",
      "floorNumber",
      "roomCount",
      "status",
      "remark",
      "updatedAt"
    ],
    "queryFields": [
      "buildingId",
      "status",
      "keyword"
    ],
    "formFields": [
      "buildingId",
      "floorCode",
      "floorName",
      "floorNumber",
      "roomCount",
      "remark",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "启用",
            "value": "ACTIVE"
          },
          {
            "label": "停用",
            "value": "INACTIVE"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "room": {
    "key": "room",
    "title": "宿舍房间",
    "baseUrl": "/gad/dorm/room",
    "permissionPrefix": "gad:dorm:room",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "可用",
        "value": "AVAILABLE"
      },
      {
        "label": "满员",
        "value": "FULL"
      },
      {
        "label": "维修中",
        "value": "MAINTENANCE"
      },
      {
        "label": "暂停",
        "value": "SUSPENDED"
      },
      {
        "label": "关闭",
        "value": "CLOSED"
      }
    ],
    "columns": [
      "buildingId",
      "floorId",
      "roomCode",
      "roomName",
      "roomTypeId",
      "locationId",
      "genderPolicy",
      "capacity",
      "currentOccupancy",
      "roomArea",
      "monthlyRent",
      "monthlyServiceFee",
      "facilities",
      "managerEmployeeId",
      "status",
      "remark",
      "updatedAt"
    ],
    "queryFields": [
      "buildingId",
      "floorId",
      "roomTypeId",
      "genderPolicy",
      "status",
      "keyword"
    ],
    "formFields": [
      "buildingId",
      "floorId",
      "roomCode",
      "roomName",
      "roomTypeId",
      "locationId",
      "genderPolicy",
      "capacity",
      "roomArea",
      "monthlyRent",
      "monthlyServiceFee",
      "facilities",
      "managerEmployeeId",
      "remark",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "可用",
            "value": "AVAILABLE"
          },
          {
            "label": "满员",
            "value": "FULL"
          },
          {
            "label": "维修中",
            "value": "MAINTENANCE"
          },
          {
            "label": "暂停",
            "value": "SUSPENDED"
          },
          {
            "label": "关闭",
            "value": "CLOSED"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "bed": {
    "key": "bed",
    "title": "宿舍床位",
    "baseUrl": "/gad/dorm/bed",
    "permissionPrefix": "gad:dorm:bed",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "可用",
        "value": "AVAILABLE"
      },
      {
        "label": "已占用",
        "value": "OCCUPIED"
      },
      {
        "label": "已预留",
        "value": "RESERVED"
      },
      {
        "label": "维修中",
        "value": "MAINTENANCE"
      },
      {
        "label": "暂停",
        "value": "SUSPENDED"
      }
    ],
    "columns": [
      "buildingId",
      "roomId",
      "bedCode",
      "bedName",
      "bedSequence",
      "monthlyRent",
      "monthlyServiceFee",
      "status",
      "remark",
      "updatedAt"
    ],
    "queryFields": [
      "buildingId",
      "roomId",
      "status",
      "keyword"
    ],
    "formFields": [
      "buildingId",
      "roomId",
      "bedCode",
      "bedName",
      "bedSequence",
      "monthlyRent",
      "monthlyServiceFee",
      "remark",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "可用",
            "value": "AVAILABLE"
          },
          {
            "label": "已占用",
            "value": "OCCUPIED"
          },
          {
            "label": "已预留",
            "value": "RESERVED"
          },
          {
            "label": "维修中",
            "value": "MAINTENANCE"
          },
          {
            "label": "暂停",
            "value": "SUSPENDED"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "facility": {
    "key": "facility",
    "title": "宿舍设施",
    "baseUrl": "/gad/dorm/facility",
    "permissionPrefix": "gad:dorm:facility",
    "statusField": "facilityStatus",
    "statusOptions": [
      {
        "label": "正常",
        "value": "NORMAL"
      },
      {
        "label": "故障",
        "value": "FAULTY"
      },
      {
        "label": "维修中",
        "value": "MAINTENANCE"
      },
      {
        "label": "已报废",
        "value": "RETIRED"
      }
    ],
    "columns": [
      "facilityCode",
      "facilityName",
      "facilityType",
      "buildingId",
      "roomId",
      "locationId",
      "resourceId",
      "assetId",
      "quantity",
      "purchaseDate",
      "warrantyExpiry",
      "facilityStatus",
      "remark",
      "updatedAt"
    ],
    "queryFields": [
      "buildingId",
      "roomId",
      "facilityType",
      "facilityStatus",
      "keyword"
    ],
    "formFields": [
      "facilityCode",
      "facilityName",
      "facilityType",
      "buildingId",
      "roomId",
      "locationId",
      "resourceId",
      "assetId",
      "quantity",
      "purchaseDate",
      "warrantyExpiry",
      "remark",
      "changeReason"
    ],
    "fieldOverrides": {
      "facilityStatus": {
        "type": "select",
        "options": [
          {
            "label": "正常",
            "value": "NORMAL"
          },
          {
            "label": "故障",
            "value": "FAULTY"
          },
          {
            "label": "维修中",
            "value": "MAINTENANCE"
          },
          {
            "label": "已报废",
            "value": "RETIRED"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "master-history": {
    "key": "master-history",
    "title": "主数据变更历史",
    "baseUrl": "/gad/dorm/master-history",
    "permissionPrefix": "gad:dorm:master-history",
    "readonly": true,
    "columns": [
      "objectType",
      "objectId",
      "changeType",
      "operatorId",
      "operatedAt",
      "changeReason",
      "createdAt"
    ],
    "queryFields": [
      "objectType",
      "objectId",
      "changeType",
      "operatorId",
      "operatedFrom",
      "operatedTo"
    ],
    "formFields": [],
    "noDelete": true
  },
  "business-history": {
    "key": "business-history",
    "title": "业务变更历史",
    "baseUrl": "/gad/dorm/business-history",
    "permissionPrefix": "gad:dorm:business-history",
    "readonly": true,
    "columns": [
      "businessType",
      "businessId",
      "changeType",
      "operatorId",
      "operatedAt",
      "changeReason",
      "createdAt"
    ],
    "queryFields": [
      "businessType",
      "businessId",
      "changeType",
      "operatorId",
      "operatedFrom",
      "operatedTo"
    ],
    "formFields": [],
    "noDelete": true
  },
  "application": {
    "key": "application",
    "title": "住宿申请",
    "baseUrl": "/gad/dorm/application",
    "permissionPrefix": "gad:dorm:application",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "已提交",
        "value": "SUBMITTED"
      },
      {
        "label": "已确认",
        "value": "CONFIRMED"
      },
      {
        "label": "已驳回",
        "value": "REJECTED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      },
      {
        "label": "已分配",
        "value": "ALLOCATED"
      }
    ],
    "columns": [
      "applicationNo",
      "employeeId",
      "employeeName",
      "departmentId",
      "departmentName",
      "employeeType",
      "gender",
      "applicationType",
      "requestedBuildingId",
      "requestedRoomTypeId",
      "requestedCheckinDate",
      "requestedCheckoutDate",
      "status",
      "submittedAt",
      "confirmedAt",
      "confirmResult",
      "createdAt"
    ],
    "queryFields": [
      "employeeId",
      "departmentId",
      "status",
      "applicationType",
      "gender",
      "requestedBuildingId",
      "requestedCheckinFrom",
      "requestedCheckinTo",
      "keyword"
    ],
    "formFields": [
      "employeeId",
      "employeeName",
      "departmentId",
      "departmentName",
      "employeeType",
      "gender",
      "applicationType",
      "requestedBuildingId",
      "requestedRoomTypeId",
      "requestedCheckinDate",
      "requestedCheckoutDate",
      "applicationReason",
      "emergencyContact",
      "emergencyMobile"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "已提交",
            "value": "SUBMITTED"
          },
          {
            "label": "已确认",
            "value": "CONFIRMED"
          },
          {
            "label": "已驳回",
            "value": "REJECTED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          },
          {
            "label": "已分配",
            "value": "ALLOCATED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "submit",
        "label": "提交",
        "path": "/gad/dorm/application/{id}/submit",
        "method": "post",
        "permission": "gad:dorm:application:submit",
        "confirm": "确认提交该住宿申请？"
      },
      {
        "key": "confirm",
        "label": "确认",
        "path": "/gad/dorm/application/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:application:confirm",
        "fields": [
          {
            "prop": "confirmResult",
            "label": "确认结果",
            "type": "select",
            "options": [
              {
                "label": "通过",
                "value": "APPROVED"
              },
              {
                "label": "驳回",
                "value": "REJECTED"
              },
              {
                "label": "退回",
                "value": "RETURNED"
              }
            ],
            "required": true
          },
          {
            "prop": "confirmComment",
            "label": "确认意见",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/application/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:application:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该住宿申请？"
      }
    ],
    "noDelete": true
  },
  "application-review": {
    "key": "application-review",
    "title": "住宿申请复核记录",
    "baseUrl": "/gad/dorm/application-review",
    "permissionPrefix": "gad:dorm:application-review",
    "readonly": true,
    "columns": [
      "applicationId",
      "reviewResult",
      "reviewerId",
      "reviewComment",
      "reviewedAt",
      "createdAt"
    ],
    "queryFields": [
      "applicationId",
      "reviewResult",
      "reviewerId"
    ],
    "formFields": [],
    "noDelete": true
  },
  "allocation": {
    "key": "allocation",
    "title": "入住分配",
    "baseUrl": "/gad/dorm/allocation",
    "permissionPrefix": "gad:dorm:allocation",
    "noEdit": true,
    "statusField": "status",
    "statusOptions": [
      {
        "label": "已预留",
        "value": "RESERVED"
      },
      {
        "label": "已入住",
        "value": "CHECKED_IN"
      },
      {
        "label": "已退宿",
        "value": "CHECKED_OUT"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      },
      {
        "label": "已终止",
        "value": "TERMINATED"
      }
    ],
    "columns": [
      "allocationNo",
      "applicationId",
      "employeeId",
      "employeeName",
      "departmentId",
      "buildingId",
      "roomId",
      "bedId",
      "plannedCheckinDate",
      "plannedCheckoutDate",
      "actualCheckinAt",
      "actualCheckoutAt",
      "allocationType",
      "rentAmount",
      "serviceFeeAmount",
      "currencyCode",
      "status",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "applicationId",
      "employeeId",
      "buildingId",
      "roomId",
      "bedId",
      "status",
      "allocationType",
      "keyword"
    ],
    "formFields": [
      "applicationId",
      "employeeId",
      "employeeName",
      "departmentId",
      "buildingId",
      "roomId",
      "bedId",
      "plannedCheckinDate",
      "plannedCheckoutDate",
      "allocationType",
      "rentAmount",
      "serviceFeeAmount",
      "currencyCode",
      "remark"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "已预留",
            "value": "RESERVED"
          },
          {
            "label": "已入住",
            "value": "CHECKED_IN"
          },
          {
            "label": "已退宿",
            "value": "CHECKED_OUT"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          },
          {
            "label": "已终止",
            "value": "TERMINATED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/allocation/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:allocation:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该入住分配？"
      },
      {
        "key": "checkin",
        "label": "办理入住",
        "path": "/gad/dorm/allocation/{id}/checkin",
        "method": "post",
        "permission": "gad:dorm:allocation:checkin",
        "fields": [
          {
            "prop": "actualTime",
            "label": "实际时间",
            "type": "datetime",
            "required": false
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "terminate",
        "label": "终止入住",
        "path": "/gad/dorm/allocation/{id}/terminate",
        "method": "post",
        "permission": "gad:dorm:allocation:terminate",
        "fields": [
          {
            "prop": "actualTime",
            "label": "实际时间",
            "type": "datetime"
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认终止该入住分配？"
      }
    ],
    "noDelete": true
  },
  "resident-history": {
    "key": "resident-history",
    "title": "住宿履历",
    "baseUrl": "/gad/dorm/resident-history",
    "permissionPrefix": "gad:dorm:resident-history",
    "readonly": true,
    "columns": [
      "allocationId",
      "employeeId",
      "buildingId",
      "roomId",
      "bedId",
      "relationType",
      "effectiveFrom",
      "effectiveTo",
      "operatorId",
      "operatedAt",
      "createdAt"
    ],
    "queryFields": [
      "allocationId",
      "employeeId",
      "buildingId",
      "roomId",
      "bedId",
      "relationType"
    ],
    "formFields": [],
    "noDelete": true
  },
  "handover": {
    "key": "handover",
    "title": "入住交接",
    "baseUrl": "/gad/dorm/handover",
    "permissionPrefix": "gad:dorm:handover",
    "noEdit": true,
    "columns": [
      "handoverNo",
      "allocationId",
      "employeeId",
      "handoverAt",
      "keyCount",
      "cardCount",
      "roomCondition",
      "employeeConfirmed",
      "employeeConfirmedAt",
      "handedOverBy",
      "receivedBy",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "allocationId",
      "employeeId",
      "employeeConfirmed",
      "keyword"
    ],
    "formFields": [
      "allocationId",
      "employeeId",
      "handoverAt",
      "keyCount",
      "cardCount",
      "facilitySnapshot",
      "roomCondition",
      "remark"
    ],
    "actions": [
      {
        "key": "confirm",
        "label": "确认交接",
        "path": "/gad/dorm/handover/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:handover:confirm",
        "fields": [
          {
            "prop": "receivedBy",
            "label": "接收人",
            "type": "employee",
            "required": true
          },
          {
            "prop": "remark",
            "label": "备注",
            "type": "textarea"
          }
        ]
      }
    ],
    "noDelete": true
  },
  "transfer": {
    "key": "transfer",
    "title": "调宿管理",
    "baseUrl": "/gad/dorm/transfer",
    "permissionPrefix": "gad:dorm:transfer",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "已提交",
        "value": "SUBMITTED"
      },
      {
        "label": "已确认",
        "value": "CONFIRMED"
      },
      {
        "label": "已驳回",
        "value": "REJECTED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      },
      {
        "label": "已完成",
        "value": "COMPLETED"
      }
    ],
    "columns": [
      "transferNo",
      "allocationId",
      "employeeId",
      "sourceBuildingId",
      "sourceRoomId",
      "sourceBedId",
      "targetBuildingId",
      "targetRoomId",
      "targetBedId",
      "plannedTransferAt",
      "transferReason",
      "status",
      "confirmedAt",
      "completedAt",
      "createdAt"
    ],
    "queryFields": [
      "allocationId",
      "employeeId",
      "status",
      "targetBuildingId",
      "keyword"
    ],
    "formFields": [
      "allocationId",
      "employeeId",
      "sourceBuildingId",
      "sourceRoomId",
      "sourceBedId",
      "targetBuildingId",
      "targetRoomId",
      "targetBedId",
      "plannedTransferAt",
      "transferReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "已提交",
            "value": "SUBMITTED"
          },
          {
            "label": "已确认",
            "value": "CONFIRMED"
          },
          {
            "label": "已驳回",
            "value": "REJECTED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          },
          {
            "label": "已完成",
            "value": "COMPLETED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "submit",
        "label": "提交",
        "path": "/gad/dorm/transfer/{id}/submit",
        "method": "post",
        "permission": "gad:dorm:transfer:submit",
        "confirm": "确认提交该调宿申请？"
      },
      {
        "key": "confirm",
        "label": "确认",
        "path": "/gad/dorm/transfer/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:transfer:confirm",
        "fields": [
          {
            "prop": "confirmResult",
            "label": "确认结果",
            "type": "select",
            "options": [
              {
                "label": "通过",
                "value": "APPROVED"
              },
              {
                "label": "驳回",
                "value": "REJECTED"
              },
              {
                "label": "退回",
                "value": "RETURNED"
              }
            ],
            "required": true
          },
          {
            "prop": "confirmComment",
            "label": "确认意见",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/transfer/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:transfer:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该调宿申请？"
      },
      {
        "key": "complete",
        "label": "完成调宿",
        "path": "/gad/dorm/transfer/{id}/complete",
        "method": "post",
        "permission": "gad:dorm:transfer:complete",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认完成该调宿？"
      }
    ],
    "noDelete": true
  },
  "checkout": {
    "key": "checkout",
    "title": "退宿管理",
    "baseUrl": "/gad/dorm/checkout",
    "permissionPrefix": "gad:dorm:checkout",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "已提交",
        "value": "SUBMITTED"
      },
      {
        "label": "已确认",
        "value": "CONFIRMED"
      },
      {
        "label": "已驳回",
        "value": "REJECTED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      },
      {
        "label": "已完成",
        "value": "COMPLETED"
      }
    ],
    "columns": [
      "checkoutNo",
      "allocationId",
      "employeeId",
      "plannedCheckoutAt",
      "checkoutReason",
      "keyReturned",
      "cardReturned",
      "belongingsRemoved",
      "roomInspectionStatus",
      "damageDescription",
      "deductionAmount",
      "status",
      "confirmedAt",
      "actualCheckoutAt",
      "createdAt"
    ],
    "queryFields": [
      "allocationId",
      "employeeId",
      "status",
      "roomInspectionStatus",
      "keyword"
    ],
    "formFields": [
      "allocationId",
      "employeeId",
      "plannedCheckoutAt",
      "checkoutReason",
      "keyReturned",
      "cardReturned",
      "belongingsRemoved",
      "roomInspectionStatus",
      "damageDescription",
      "deductionAmount"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "已提交",
            "value": "SUBMITTED"
          },
          {
            "label": "已确认",
            "value": "CONFIRMED"
          },
          {
            "label": "已驳回",
            "value": "REJECTED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          },
          {
            "label": "已完成",
            "value": "COMPLETED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "submit",
        "label": "提交",
        "path": "/gad/dorm/checkout/{id}/submit",
        "method": "post",
        "permission": "gad:dorm:checkout:submit",
        "confirm": "确认提交该退宿申请？"
      },
      {
        "key": "confirm",
        "label": "确认",
        "path": "/gad/dorm/checkout/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:checkout:confirm",
        "fields": [
          {
            "prop": "confirmResult",
            "label": "确认结果",
            "type": "select",
            "options": [
              {
                "label": "通过",
                "value": "APPROVED"
              },
              {
                "label": "驳回",
                "value": "REJECTED"
              }
            ],
            "required": true
          },
          {
            "prop": "confirmComment",
            "label": "确认意见",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/checkout/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:checkout:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该退宿申请？"
      },
      {
        "key": "complete",
        "label": "完成退宿",
        "path": "/gad/dorm/checkout/{id}/complete",
        "method": "post",
        "permission": "gad:dorm:checkout:complete",
        "fields": [
          {
            "prop": "actualCheckoutAt",
            "label": "实际退宿时间",
            "type": "datetime",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认完成该退宿？"
      }
    ],
    "noDelete": true
  },
  "checkout-item": {
    "key": "checkout-item",
    "title": "退宿物品核对",
    "baseUrl": "/gad/dorm/checkout-item",
    "permissionPrefix": "gad:dorm:checkout-item",
    "noCreate": true,
    "noEdit": true,
    "columns": [
      "checkoutApplicationId",
      "itemType",
      "itemName",
      "expectedQuantity",
      "actualQuantity",
      "itemCondition",
      "deductionAmount",
      "inspectionNote",
      "checkedBy",
      "checkedAt",
      "createdAt"
    ],
    "queryFields": [
      "checkoutApplicationId",
      "itemType",
      "itemCondition",
      "keyword"
    ],
    "formFields": [],
    "actions": [
      {
        "key": "check",
        "label": "核对",
        "path": "/gad/dorm/checkout-item/{id}/check",
        "method": "post",
        "permission": "gad:dorm:checkout-item:check",
        "fields": [
          {
            "prop": "itemCondition",
            "label": "物品状况",
            "type": "select",
            "options": [
              {
                "label": "完好",
                "value": "NORMAL"
              },
              {
                "label": "损坏",
                "value": "DAMAGED"
              },
              {
                "label": "丢失",
                "value": "LOST"
              },
              {
                "label": "不适用",
                "value": "NOT_APPLICABLE"
              }
            ],
            "required": true
          },
          {
            "prop": "actualQuantity",
            "label": "实际数量",
            "type": "number"
          },
          {
            "prop": "deductionAmount",
            "label": "扣款金额",
            "type": "number"
          },
          {
            "prop": "inspectionNote",
            "label": "核对说明",
            "type": "textarea"
          }
        ]
      }
    ],
    "replace": {
      "label": "维护退宿物品",
      "path": "/gad/dorm/checkout-item/replace",
      "parentField": "checkoutApplicationId",
      "parentLabel": "退宿申请",
      "parentRefResource": "checkout",
      "permission": "gad:dorm:checkout-item:edit",
      "itemFields": [
        {
          "prop": "itemType",
          "label": "物品类型",
          "type": "select",
          "options": [
            {
              "label": "钥匙",
              "value": "KEY"
            },
            {
              "label": "房卡",
              "value": "CARD"
            },
            {
              "label": "家具",
              "value": "FURNITURE"
            },
            {
              "label": "电器",
              "value": "APPLIANCE"
            },
            {
              "label": "其他",
              "value": "OTHER"
            }
          ],
          "required": true
        },
        {
          "prop": "itemName",
          "label": "物品名称",
          "type": "text",
          "required": true
        },
        {
          "prop": "expectedQuantity",
          "label": "应有数量",
          "type": "number",
          "required": true
        },
        {
          "prop": "actualQuantity",
          "label": "实际数量",
          "type": "number"
        },
        {
          "prop": "itemCondition",
          "label": "物品状况",
          "type": "select",
          "options": [
            {
              "label": "完好",
              "value": "NORMAL"
            },
            {
              "label": "损坏",
              "value": "DAMAGED"
            },
            {
              "label": "丢失",
              "value": "LOST"
            },
            {
              "label": "不适用",
              "value": "NOT_APPLICABLE"
            }
          ]
        },
        {
          "prop": "deductionAmount",
          "label": "扣款金额",
          "type": "number"
        },
        {
          "prop": "inspectionNote",
          "label": "核对说明",
          "type": "textarea"
        }
      ],
      "hasReason": false,
      "itemLabel": "退宿物品"
    }
  },
  "maintenance": {
    "key": "maintenance",
    "title": "宿舍维修",
    "baseUrl": "/gad/dorm/maintenance",
    "permissionPrefix": "gad:dorm:maintenance",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "已上报",
        "value": "REPORTED"
      },
      {
        "label": "已派单",
        "value": "ASSIGNED"
      },
      {
        "label": "处理中",
        "value": "IN_PROGRESS"
      },
      {
        "label": "已完成",
        "value": "COMPLETED"
      },
      {
        "label": "已验收",
        "value": "VERIFIED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      }
    ],
    "columns": [
      "maintenanceNo",
      "buildingId",
      "roomId",
      "facilityId",
      "applicantEmployeeId",
      "applicantName",
      "maintenanceType",
      "priority",
      "problemDescription",
      "reportedAt",
      "assignedTo",
      "serviceProviderId",
      "plannedStartAt",
      "actualStartAt",
      "completedAt",
      "maintenanceResult",
      "estimatedCost",
      "actualCost",
      "currencyCode",
      "status",
      "verifiedAt",
      "verificationResult",
      "createdAt"
    ],
    "queryFields": [
      "buildingId",
      "roomId",
      "facilityId",
      "maintenanceType",
      "priority",
      "status",
      "assignedTo",
      "keyword",
      "reportedFrom",
      "reportedTo"
    ],
    "formFields": [
      "buildingId",
      "roomId",
      "facilityId",
      "applicantEmployeeId",
      "applicantName",
      "maintenanceType",
      "priority",
      "problemDescription",
      "reportedAt",
      "plannedStartAt",
      "estimatedCost",
      "actualCost",
      "currencyCode",
      "reason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "已上报",
            "value": "REPORTED"
          },
          {
            "label": "已派单",
            "value": "ASSIGNED"
          },
          {
            "label": "处理中",
            "value": "IN_PROGRESS"
          },
          {
            "label": "已完成",
            "value": "COMPLETED"
          },
          {
            "label": "已验收",
            "value": "VERIFIED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "assign",
        "label": "派单",
        "path": "/gad/dorm/maintenance/{id}/assign",
        "method": "post",
        "permission": "gad:dorm:maintenance:assign",
        "fields": [
          {
            "prop": "assignedTo",
            "label": "责任人",
            "type": "employee",
            "required": true
          },
          {
            "prop": "serviceProviderId",
            "label": "服务商ID",
            "type": "text"
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "start",
        "label": "开始维修",
        "path": "/gad/dorm/maintenance/{id}/start",
        "method": "post",
        "permission": "gad:dorm:maintenance:start",
        "fields": [
          {
            "prop": "actualStartAt",
            "label": "实际开始时间",
            "type": "datetime"
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "complete",
        "label": "完成维修",
        "path": "/gad/dorm/maintenance/{id}/complete",
        "method": "post",
        "permission": "gad:dorm:maintenance:complete",
        "fields": [
          {
            "prop": "maintenanceResult",
            "label": "维修结果",
            "type": "textarea",
            "required": true
          },
          {
            "prop": "actualCost",
            "label": "实际费用",
            "type": "number",
            "required": true
          },
          {
            "prop": "currencyCode",
            "label": "币种",
            "type": "text",
            "defaultValue": "CNY"
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "verify",
        "label": "验收",
        "path": "/gad/dorm/maintenance/{id}/verify",
        "method": "post",
        "permission": "gad:dorm:maintenance:verify",
        "fields": [
          {
            "prop": "verificationResult",
            "label": "验收结果",
            "type": "select",
            "options": [
              {
                "label": "通过",
                "value": "PASSED"
              },
              {
                "label": "不通过",
                "value": "FAILED"
              }
            ],
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/maintenance/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:maintenance:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该维修单？"
      }
    ],
    "noDelete": true
  },
  "maintenance-line": {
    "key": "maintenance-line",
    "title": "维修明细",
    "baseUrl": "/gad/dorm/maintenance-line",
    "permissionPrefix": "gad:dorm:maintenance-line",
    "columns": [
      "maintenanceId",
      "lineNo",
      "lineType",
      "itemName",
      "specification",
      "quantity",
      "unitCode",
      "unitPrice",
      "amount",
      "currencyCode",
      "supplierId",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "maintenanceId",
      "lineType",
      "keyword"
    ],
    "formFields": [
      "maintenanceId",
      "lineNo",
      "lineType",
      "itemName",
      "specification",
      "quantity",
      "unitCode",
      "unitPrice",
      "amount",
      "currencyCode",
      "supplierId",
      "remark",
      "reason"
    ],
    "replace": {
      "label": "维护维修明细",
      "path": "/gad/dorm/maintenance-line/replace",
      "parentField": "maintenanceId",
      "parentLabel": "维修单",
      "parentRefResource": "maintenance",
      "permission": "gad:dorm:maintenance-line:edit",
      "itemFields": [
        {
          "prop": "lineNo",
          "label": "行号",
          "type": "text"
        },
        {
          "prop": "lineType",
          "label": "明细类型",
          "type": "select",
          "options": [
            {
              "label": "材料",
              "value": "MATERIAL"
            },
            {
              "label": "人工",
              "value": "LABOR"
            },
            {
              "label": "服务",
              "value": "SERVICE"
            },
            {
              "label": "其他",
              "value": "OTHER"
            }
          ],
          "required": true
        },
        {
          "prop": "itemName",
          "label": "物品名称",
          "type": "text",
          "required": true
        },
        {
          "prop": "specification",
          "label": "规格",
          "type": "textarea"
        },
        {
          "prop": "quantity",
          "label": "数量",
          "type": "number"
        },
        {
          "prop": "unitCode",
          "label": "单位",
          "type": "text"
        },
        {
          "prop": "unitPrice",
          "label": "单价",
          "type": "number"
        },
        {
          "prop": "amount",
          "label": "金额",
          "type": "number"
        },
        {
          "prop": "currencyCode",
          "label": "币种",
          "type": "text",
          "defaultValue": "CNY"
        },
        {
          "prop": "supplierId",
          "label": "供应商ID",
          "type": "text"
        },
        {
          "prop": "remark",
          "label": "备注",
          "type": "textarea"
        }
      ],
      "hasReason": true,
      "itemLabel": "维修明细"
    }
  },
  "inspection-plan": {
    "key": "inspection-plan",
    "title": "检查计划",
    "baseUrl": "/gad/dorm/inspection-plan",
    "permissionPrefix": "gad:dorm:inspection-plan",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "启用",
        "value": "ACTIVE"
      },
      {
        "label": "暂停",
        "value": "SUSPENDED"
      },
      {
        "label": "关闭",
        "value": "CLOSED"
      }
    ],
    "columns": [
      "planNo",
      "planName",
      "inspectionScope",
      "buildingId",
      "floorId",
      "roomId",
      "inspectionType",
      "frequencyType",
      "plannedStartDate",
      "plannedEndDate",
      "responsibleEmployeeId",
      "status",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "inspectionScope",
      "inspectionType",
      "frequencyType",
      "status",
      "buildingId",
      "floorId",
      "roomId",
      "keyword"
    ],
    "formFields": [
      "planName",
      "inspectionScope",
      "buildingId",
      "floorId",
      "roomId",
      "inspectionType",
      "frequencyType",
      "plannedStartDate",
      "plannedEndDate",
      "responsibleEmployeeId",
      "status",
      "remark",
      "reason",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "启用",
            "value": "ACTIVE"
          },
          {
            "label": "暂停",
            "value": "SUSPENDED"
          },
          {
            "label": "关闭",
            "value": "CLOSED"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "inspection-item": {
    "key": "inspection-item",
    "title": "检查项目",
    "baseUrl": "/gad/dorm/inspection-item",
    "permissionPrefix": "gad:dorm:inspection-item",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "启用",
        "value": "ACTIVE"
      },
      {
        "label": "停用",
        "value": "INACTIVE"
      }
    ],
    "columns": [
      "planId",
      "itemCode",
      "itemName",
      "itemCategory",
      "checkDescription",
      "scoringEnabled",
      "maxScore",
      "requiredFlag",
      "sortOrder",
      "status",
      "createdAt"
    ],
    "queryFields": [
      "planId",
      "itemCategory",
      "status",
      "keyword"
    ],
    "formFields": [
      "planId",
      "itemCode",
      "itemName",
      "itemCategory",
      "checkDescription",
      "scoringEnabled",
      "maxScore",
      "requiredFlag",
      "sortOrder",
      "status",
      "reason",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "启用",
            "value": "ACTIVE"
          },
          {
            "label": "停用",
            "value": "INACTIVE"
          }
        ]
      }
    },
    "allowStatusAction": true
  },
  "inspection": {
    "key": "inspection",
    "title": "检查记录",
    "baseUrl": "/gad/dorm/inspection",
    "permissionPrefix": "gad:dorm:inspection",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "已完成",
        "value": "COMPLETED"
      },
      {
        "label": "已验收",
        "value": "VERIFIED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      }
    ],
    "columns": [
      "inspectionNo",
      "planId",
      "buildingId",
      "floorId",
      "roomId",
      "inspectionType",
      "inspectionAt",
      "inspectorEmployeeId",
      "inspectedEmployeeId",
      "totalScore",
      "inspectionResult",
      "overallRemark",
      "verifiedBy",
      "verifiedAt",
      "status",
      "createdAt"
    ],
    "queryFields": [
      "planId",
      "buildingId",
      "floorId",
      "roomId",
      "inspectionType",
      "inspectionResult",
      "status",
      "inspectorEmployeeId",
      "keyword",
      "inspectionFrom",
      "inspectionTo"
    ],
    "formFields": [
      "planId",
      "buildingId",
      "floorId",
      "roomId",
      "inspectionType",
      "inspectionAt",
      "inspectorEmployeeId",
      "inspectedEmployeeId",
      "overallRemark",
      "reason",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "已完成",
            "value": "COMPLETED"
          },
          {
            "label": "已验收",
            "value": "VERIFIED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "complete",
        "label": "完成检查",
        "path": "/gad/dorm/inspection/{id}/complete",
        "method": "post",
        "permission": "gad:dorm:inspection:complete",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认完成该检查？"
      },
      {
        "key": "verify",
        "label": "验收",
        "path": "/gad/dorm/inspection/{id}/verify",
        "method": "post",
        "permission": "gad:dorm:inspection:verify",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/inspection/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:inspection:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该检查记录？"
      }
    ],
    "noDelete": true
  },
  "inspection-result": {
    "key": "inspection-result",
    "title": "检查结果明细",
    "baseUrl": "/gad/dorm/inspection-result",
    "permissionPrefix": "gad:dorm:inspection-result",
    "columns": [
      "inspectionId",
      "inspectionItemId",
      "itemNameSnapshot",
      "resultValue",
      "score",
      "findingDescription",
      "rectificationRequired",
      "createdAt"
    ],
    "queryFields": [
      "inspectionId",
      "resultValue",
      "rectificationRequired",
      "keyword"
    ],
    "formFields": [
      "inspectionId",
      "inspectionItemId",
      "itemNameSnapshot",
      "resultValue",
      "score",
      "findingDescription",
      "rectificationRequired",
      "reason",
      "changeReason"
    ],
    "replace": {
      "label": "维护检查结果明细",
      "path": "/gad/dorm/inspection-result/replace",
      "parentField": "inspectionId",
      "parentLabel": "检查记录",
      "parentRefResource": "inspection",
      "permission": "gad:dorm:inspection-result:edit",
      "itemFields": [
        {
          "prop": "inspectionItemId",
          "label": "检查项目",
          "type": "ref",
          "refResource": "inspection-item"
        },
        {
          "prop": "itemNameSnapshot",
          "label": "项目名称快照",
          "type": "text"
        },
        {
          "prop": "resultValue",
          "label": "检查结果值",
          "type": "select",
          "options": [
            {
              "label": "通过",
              "value": "PASS"
            },
            {
              "label": "不通过",
              "value": "FAIL"
            },
            {
              "label": "不适用",
              "value": "NA"
            }
          ],
          "required": true
        },
        {
          "prop": "score",
          "label": "得分",
          "type": "number"
        },
        {
          "prop": "findingDescription",
          "label": "检查发现",
          "type": "textarea"
        },
        {
          "prop": "rectificationRequired",
          "label": "需要整改",
          "type": "bool",
          "options": [
            {
              "label": "是",
              "value": 1
            },
            {
              "label": "否",
              "value": 0
            }
          ]
        }
      ],
      "hasReason": true,
      "itemLabel": "检查结果明细"
    }
  },
  "rectification": {
    "key": "rectification",
    "title": "整改任务",
    "baseUrl": "/gad/dorm/rectification",
    "permissionPrefix": "gad:dorm:rectification",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "待处理",
        "value": "OPEN"
      },
      {
        "label": "处理中",
        "value": "IN_PROGRESS"
      },
      {
        "label": "已逾期",
        "value": "OVERDUE"
      },
      {
        "label": "已完成",
        "value": "COMPLETED"
      },
      {
        "label": "已验收",
        "value": "VERIFIED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      }
    ],
    "columns": [
      "rectificationNo",
      "inspectionId",
      "inspectionResultId",
      "buildingId",
      "roomId",
      "issueDescription",
      "correctiveAction",
      "responsibleEmployeeId",
      "dueDate",
      "completedAt",
      "completionNote",
      "verifiedBy",
      "verifiedAt",
      "status",
      "createdAt"
    ],
    "queryFields": [
      "inspectionId",
      "roomId",
      "responsibleEmployeeId",
      "status",
      "keyword",
      "dueFrom",
      "dueTo"
    ],
    "formFields": [
      "inspectionId",
      "inspectionResultId",
      "buildingId",
      "roomId",
      "issueDescription",
      "correctiveAction",
      "responsibleEmployeeId",
      "dueDate",
      "reason",
      "changeReason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "待处理",
            "value": "OPEN"
          },
          {
            "label": "处理中",
            "value": "IN_PROGRESS"
          },
          {
            "label": "已逾期",
            "value": "OVERDUE"
          },
          {
            "label": "已完成",
            "value": "COMPLETED"
          },
          {
            "label": "已验收",
            "value": "VERIFIED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "start",
        "label": "开始整改",
        "path": "/gad/dorm/rectification/{id}/start",
        "method": "post",
        "permission": "gad:dorm:rectification:start",
        "fields": [
          {
            "prop": "responsibleEmployeeId",
            "label": "责任人",
            "type": "employee",
            "required": true
          },
          {
            "prop": "correctiveAction",
            "label": "整改措施",
            "type": "textarea",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "mark-overdue",
        "label": "标记逾期",
        "path": "/gad/dorm/rectification/{id}/mark-overdue",
        "method": "post",
        "permission": "gad:dorm:rectification:mark-overdue",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "resume",
        "label": "恢复整改",
        "path": "/gad/dorm/rectification/{id}/resume",
        "method": "post",
        "permission": "gad:dorm:rectification:resume",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "complete",
        "label": "完成整改",
        "path": "/gad/dorm/rectification/{id}/complete",
        "method": "post",
        "permission": "gad:dorm:rectification:complete",
        "fields": [
          {
            "prop": "completionNote",
            "label": "完成说明",
            "type": "textarea",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "verify",
        "label": "验收",
        "path": "/gad/dorm/rectification/{id}/verify",
        "method": "post",
        "permission": "gad:dorm:rectification:verify",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/rectification/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:rectification:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该整改任务？"
      }
    ],
    "noDelete": true
  },
  "fee-rule": {
    "key": "fee-rule",
    "title": "费用规则",
    "baseUrl": "/gad/dorm/fee-rule",
    "permissionPrefix": "gad:dorm:fee-rule",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "启用",
        "value": "ACTIVE"
      },
      {
        "label": "停用",
        "value": "INACTIVE"
      }
    ],
    "columns": [
      "ruleCode",
      "ruleName",
      "feeType",
      "buildingId",
      "roomTypeId",
      "roomId",
      "chargeMethod",
      "unitPrice",
      "unitCode",
      "currencyCode",
      "effectiveFrom",
      "effectiveTo",
      "status",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "feeType",
      "buildingId",
      "roomTypeId",
      "roomId",
      "status",
      "effectiveOn",
      "keyword"
    ],
    "formFields": [
      "ruleCode",
      "ruleName",
      "feeType",
      "buildingId",
      "roomTypeId",
      "roomId",
      "chargeMethod",
      "unitPrice",
      "unitCode",
      "currencyCode",
      "effectiveFrom",
      "effectiveTo",
      "remark",
      "reason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "启用",
            "value": "ACTIVE"
          },
          {
            "label": "停用",
            "value": "INACTIVE"
          }
        ]
      }
    },
    "allowStatusAction": true,
    "noDelete": true
  },
  "bill": {
    "key": "bill",
    "title": "住宿账单",
    "baseUrl": "/gad/dorm/bill",
    "permissionPrefix": "gad:dorm:bill",
    "statusField": "billStatus",
    "statusOptions": [
      {
        "label": "草稿",
        "value": "DRAFT"
      },
      {
        "label": "已确认",
        "value": "CONFIRMED"
      },
      {
        "label": "ISSUED",
        "value": "ISSUED"
      },
      {
        "label": "部分已付",
        "value": "PARTIAL_PAID"
      },
      {
        "label": "已付清",
        "value": "PAID"
      },
      {
        "label": "已作废",
        "value": "VOID"
      }
    ],
    "columns": [
      "billNo",
      "employeeId",
      "employeeName",
      "allocationId",
      "buildingId",
      "roomId",
      "bedId",
      "billingPeriod",
      "billingStartDate",
      "billingEndDate",
      "totalAmount",
      "paidAmount",
      "outstandingAmount",
      "currencyCode",
      "billStatus",
      "issuedAt",
      "confirmedAt",
      "gad10CollectStatus",
      "createdAt"
    ],
    "queryFields": [
      "employeeId",
      "allocationId",
      "buildingId",
      "roomId",
      "billingPeriod",
      "billStatus",
      "gad10CollectStatus",
      "keyword"
    ],
    "formFields": [
      "allocationId",
      "employeeId",
      "employeeName",
      "buildingId",
      "roomId",
      "bedId",
      "billingPeriod",
      "billingStartDate",
      "billingEndDate",
      "totalAmount",
      "paidAmount",
      "currencyCode",
      "remark",
      "reason"
    ],
    "fieldOverrides": {
      "billStatus": {
        "type": "select",
        "options": [
          {
            "label": "草稿",
            "value": "DRAFT"
          },
          {
            "label": "已确认",
            "value": "CONFIRMED"
          },
          {
            "label": "ISSUED",
            "value": "ISSUED"
          },
          {
            "label": "部分已付",
            "value": "PARTIAL_PAID"
          },
          {
            "label": "已付清",
            "value": "PAID"
          },
          {
            "label": "已作废",
            "value": "VOID"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "confirm",
        "label": "确认账单",
        "path": "/gad/dorm/bill/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:bill:confirm",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "issue",
        "label": "下发账单",
        "path": "/gad/dorm/bill/{id}/issue",
        "method": "post",
        "permission": "gad:dorm:bill:issue",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "payment",
        "label": "登记收款",
        "path": "/gad/dorm/bill/{id}/payment",
        "method": "post",
        "permission": "gad:dorm:bill:payment",
        "fields": [
          {
            "prop": "paymentAmount",
            "label": "付款金额",
            "type": "number",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "void",
        "label": "作废账单",
        "path": "/gad/dorm/bill/{id}/void",
        "method": "post",
        "permission": "gad:dorm:bill:void",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认作废该账单？"
      }
    ],
    "noDelete": true
  },
  "bill-line": {
    "key": "bill-line",
    "title": "账单明细",
    "baseUrl": "/gad/dorm/bill-line",
    "permissionPrefix": "gad:dorm:bill-line",
    "columns": [
      "billId",
      "lineNo",
      "feeType",
      "feeRuleId",
      "feeDescription",
      "quantity",
      "unitCode",
      "unitPrice",
      "amount",
      "currencyCode",
      "usageStartDate",
      "usageEndDate",
      "createdAt"
    ],
    "queryFields": [
      "billId",
      "feeType",
      "feeRuleId",
      "keyword"
    ],
    "formFields": [
      "billId",
      "lineNo",
      "feeType",
      "feeRuleId",
      "feeDescription",
      "quantity",
      "unitCode",
      "unitPrice",
      "amount",
      "currencyCode",
      "usageStartDate",
      "usageEndDate",
      "calculationSnapshot",
      "reason"
    ],
    "replace": {
      "label": "维护账单明细",
      "path": "/gad/dorm/bill-line/replace",
      "parentField": "billId",
      "parentLabel": "账单",
      "parentRefResource": "bill",
      "permission": "gad:dorm:bill-line:replace",
      "itemFields": [
        {
          "prop": "lineNo",
          "label": "行号",
          "type": "text"
        },
        {
          "prop": "feeType",
          "label": "费用类型",
          "type": "select",
          "options": [
            {
              "label": "租金",
              "value": "RENT"
            },
            {
              "label": "服务费",
              "value": "SERVICE"
            },
            {
              "label": "水费",
              "value": "WATER"
            },
            {
              "label": "电费",
              "value": "ELECTRIC"
            },
            {
              "label": "网络费",
              "value": "INTERNET"
            },
            {
              "label": "其他",
              "value": "OTHER"
            }
          ],
          "required": true
        },
        {
          "prop": "feeRuleId",
          "label": "费用规则",
          "type": "ref",
          "refResource": "fee-rule"
        },
        {
          "prop": "feeDescription",
          "label": "费用描述",
          "type": "text",
          "required": true
        },
        {
          "prop": "quantity",
          "label": "数量",
          "type": "number"
        },
        {
          "prop": "unitCode",
          "label": "单位",
          "type": "text"
        },
        {
          "prop": "unitPrice",
          "label": "单价",
          "type": "number"
        },
        {
          "prop": "amount",
          "label": "金额",
          "type": "number"
        },
        {
          "prop": "currencyCode",
          "label": "币种",
          "type": "text",
          "defaultValue": "CNY"
        },
        {
          "prop": "usageStartDate",
          "label": "使用开始日期",
          "type": "date"
        },
        {
          "prop": "usageEndDate",
          "label": "使用结束日期",
          "type": "date"
        },
        {
          "prop": "calculationSnapshot",
          "label": "计算快照",
          "type": "json",
          "hiddenInTable": true
        }
      ],
      "hasReason": true,
      "itemLabel": "账单明细"
    }
  },
  "expense-sync": {
    "key": "expense-sync",
    "title": "费用归集同步",
    "baseUrl": "/gad/dorm/expense-sync",
    "permissionPrefix": "gad:dorm:expense-sync",
    "readonly": true,
    "columns": [
      "billId",
      "syncKey",
      "targetModule",
      "targetRecordId",
      "syncStatus",
      "attemptCount",
      "lastAttemptAt",
      "resultMessage",
      "createdAt",
      "updatedAt"
    ],
    "queryFields": [
      "billId",
      "syncStatus",
      "billingPeriod",
      "keyword"
    ],
    "formFields": [],
    "fieldOverrides": {
      "syncStatus": {
        "type": "select",
        "options": [
          {
            "label": "待处理",
            "value": "PENDING"
          },
          {
            "label": "成功",
            "value": "SUCCESS"
          },
          {
            "label": "失败",
            "value": "FAILED"
          },
          {
            "label": "已冲销",
            "value": "REVERSED"
          }
        ],
        "label": "同步状态"
      }
    },
    "toolbarActions": [
      {
        "key": "trigger",
        "label": "触发同步",
        "path": "/gad/dorm/expense-sync/trigger",
        "method": "post",
        "permission": "gad:dorm:expense-sync:trigger",
        "fields": [
          {
            "prop": "billId",
            "label": "账单",
            "type": "ref",
            "refResource": "bill",
            "required": true
          }
        ]
      },
      {
        "key": "check",
        "label": "对账检查",
        "path": "/gad/dorm/expense-sync/check",
        "method": "get",
        "permission": "gad:dorm:expense-sync:check",
        "fields": [
          {
            "prop": "billId",
            "label": "账单",
            "type": "ref",
            "refResource": "bill",
            "required": true
          }
        ],
        "showResult": true
      }
    ],
    "actions": [
      {
        "key": "retry",
        "label": "重试",
        "path": "/gad/dorm/expense-sync/{id}/retry",
        "method": "post",
        "permission": "gad:dorm:expense-sync:retry",
        "row": true,
        "confirm": "确认重试该费用归集？"
      },
      {
        "key": "success",
        "label": "标记成功",
        "path": "/gad/dorm/expense-sync/{id}/success",
        "method": "post",
        "permission": "gad:dorm:expense-sync:success",
        "row": true,
        "fields": [
          {
            "prop": "targetRecordId",
            "label": "目标记录ID",
            "type": "text",
            "required": true
          },
          {
            "prop": "resultMessage",
            "label": "结果信息",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "fail",
        "label": "标记失败",
        "path": "/gad/dorm/expense-sync/{id}/fail",
        "method": "post",
        "permission": "gad:dorm:expense-sync:fail",
        "row": true,
        "fields": [
          {
            "prop": "resultMessage",
            "label": "结果信息",
            "type": "textarea",
            "required": true
          }
        ]
      },
      {
        "key": "reverse",
        "label": "冲销",
        "path": "/gad/dorm/expense-sync/{id}/reverse",
        "method": "post",
        "permission": "gad:dorm:expense-sync:reverse",
        "row": true,
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea",
            "required": true
          }
        ],
        "confirm": "确认冲销该费用归集？"
      }
    ],
    "noDelete": true
  },
  "visitor": {
    "key": "visitor",
    "title": "访客登记",
    "baseUrl": "/gad/dorm/visitor",
    "permissionPrefix": "gad:dorm:visitor",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "已登记",
        "value": "REGISTERED"
      },
      {
        "label": "已确认",
        "value": "CONFIRMED"
      },
      {
        "label": "已到达",
        "value": "ARRIVED"
      },
      {
        "label": "已离开",
        "value": "LEFT"
      },
      {
        "label": "已驳回",
        "value": "REJECTED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      }
    ],
    "columns": [
      "visitorRecordNo",
      "residentEmployeeId",
      "visitorName",
      "visitorMobile",
      "visitorOrg",
      "relationshipDesc",
      "buildingId",
      "roomId",
      "visitReason",
      "expectedArrivalAt",
      "actualArrivalAt",
      "actualLeaveAt",
      "status",
      "confirmedAt",
      "recordedBy",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "residentEmployeeId",
      "buildingId",
      "roomId",
      "status",
      "recordedBy",
      "keyword",
      "expectedArrivalFrom",
      "expectedArrivalTo",
      "actualArrivalFrom",
      "actualArrivalTo"
    ],
    "formFields": [
      "residentEmployeeId",
      "visitorName",
      "visitorMobile",
      "visitorOrg",
      "relationshipDesc",
      "buildingId",
      "roomId",
      "visitReason",
      "expectedArrivalAt",
      "recordedBy",
      "remark",
      "reason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "已登记",
            "value": "REGISTERED"
          },
          {
            "label": "已确认",
            "value": "CONFIRMED"
          },
          {
            "label": "已到达",
            "value": "ARRIVED"
          },
          {
            "label": "已离开",
            "value": "LEFT"
          },
          {
            "label": "已驳回",
            "value": "REJECTED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "confirm",
        "label": "确认",
        "path": "/gad/dorm/visitor/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:visitor:confirm",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "reject",
        "label": "驳回",
        "path": "/gad/dorm/visitor/{id}/reject",
        "method": "post",
        "permission": "gad:dorm:visitor:reject",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea",
            "required": true
          }
        ],
        "confirm": "确认驳回该访客登记？"
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/visitor/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:visitor:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该访客登记？"
      },
      {
        "key": "arrive",
        "label": "登记到达",
        "path": "/gad/dorm/visitor/{id}/arrive",
        "method": "post",
        "permission": "gad:dorm:visitor:arrive",
        "fields": [
          {
            "prop": "actualArrivalAt",
            "label": "实际到达时间",
            "type": "datetime",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "leave",
        "label": "登记离开",
        "path": "/gad/dorm/visitor/{id}/leave",
        "method": "post",
        "permission": "gad:dorm:visitor:leave",
        "fields": [
          {
            "prop": "actualLeaveAt",
            "label": "实际离开时间",
            "type": "datetime",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      }
    ],
    "noDelete": true
  },
  "common-area-usage": {
    "key": "common-area-usage",
    "title": "公共区域使用",
    "baseUrl": "/gad/dorm/common-area-usage",
    "permissionPrefix": "gad:dorm:common-area-usage",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "已提交",
        "value": "SUBMITTED"
      },
      {
        "label": "已确认",
        "value": "CONFIRMED"
      },
      {
        "label": "使用中",
        "value": "IN_USE"
      },
      {
        "label": "已完成",
        "value": "COMPLETED"
      },
      {
        "label": "已驳回",
        "value": "REJECTED"
      },
      {
        "label": "已取消",
        "value": "CANCELLED"
      }
    ],
    "columns": [
      "usageNo",
      "buildingId",
      "locationId",
      "areaName",
      "applicantEmployeeId",
      "plannedStartAt",
      "plannedEndAt",
      "actualStartAt",
      "actualEndAt",
      "usagePurpose",
      "status",
      "confirmedAt",
      "remark",
      "createdAt"
    ],
    "queryFields": [
      "buildingId",
      "locationId",
      "applicantEmployeeId",
      "status",
      "keyword",
      "plannedStartFrom",
      "plannedStartTo",
      "plannedEndFrom",
      "plannedEndTo"
    ],
    "formFields": [
      "buildingId",
      "locationId",
      "areaName",
      "applicantEmployeeId",
      "plannedStartAt",
      "plannedEndAt",
      "usagePurpose",
      "remark",
      "reason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "已提交",
            "value": "SUBMITTED"
          },
          {
            "label": "已确认",
            "value": "CONFIRMED"
          },
          {
            "label": "使用中",
            "value": "IN_USE"
          },
          {
            "label": "已完成",
            "value": "COMPLETED"
          },
          {
            "label": "已驳回",
            "value": "REJECTED"
          },
          {
            "label": "已取消",
            "value": "CANCELLED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "confirm",
        "label": "确认",
        "path": "/gad/dorm/common-area-usage/{id}/confirm",
        "method": "post",
        "permission": "gad:dorm:common-area-usage:confirm",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "reject",
        "label": "驳回",
        "path": "/gad/dorm/common-area-usage/{id}/reject",
        "method": "post",
        "permission": "gad:dorm:common-area-usage:reject",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认驳回该公共区域使用申请？"
      },
      {
        "key": "cancel",
        "label": "取消",
        "path": "/gad/dorm/common-area-usage/{id}/cancel",
        "method": "post",
        "permission": "gad:dorm:common-area-usage:cancel",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ],
        "confirm": "确认取消该公共区域使用申请？"
      },
      {
        "key": "start",
        "label": "开始使用",
        "path": "/gad/dorm/common-area-usage/{id}/start",
        "method": "post",
        "permission": "gad:dorm:common-area-usage:start",
        "fields": [
          {
            "prop": "actualStartAt",
            "label": "实际开始时间",
            "type": "datetime",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "complete",
        "label": "结束使用",
        "path": "/gad/dorm/common-area-usage/{id}/complete",
        "method": "post",
        "permission": "gad:dorm:common-area-usage:complete",
        "fields": [
          {
            "prop": "actualEndAt",
            "label": "实际结束时间",
            "type": "datetime",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      }
    ],
    "noDelete": true
  },
  "exception": {
    "key": "exception",
    "title": "宿舍异常",
    "baseUrl": "/gad/dorm/exception",
    "permissionPrefix": "gad:dorm:exception",
    "statusField": "status",
    "statusOptions": [
      {
        "label": "待处理",
        "value": "OPEN"
      },
      {
        "label": "处理中",
        "value": "PROCESSING"
      },
      {
        "label": "已解决",
        "value": "RESOLVED"
      },
      {
        "label": "关闭",
        "value": "CLOSED"
      }
    ],
    "columns": [
      "exceptionNo",
      "exceptionType",
      "sourceType",
      "sourceId",
      "employeeId",
      "buildingId",
      "roomId",
      "severity",
      "description",
      "occurredAt",
      "reportedBy",
      "assignedTo",
      "status",
      "resolution",
      "resolvedAt",
      "verifiedAt",
      "createdAt"
    ],
    "queryFields": [
      "exceptionType",
      "sourceType",
      "sourceId",
      "employeeId",
      "buildingId",
      "roomId",
      "severity",
      "status",
      "assignedTo",
      "keyword",
      "occurredFrom",
      "occurredTo"
    ],
    "formFields": [
      "exceptionType",
      "sourceType",
      "sourceId",
      "employeeId",
      "buildingId",
      "roomId",
      "severity",
      "description",
      "occurredAt",
      "reportedBy",
      "assignedTo",
      "reason"
    ],
    "fieldOverrides": {
      "status": {
        "type": "select",
        "options": [
          {
            "label": "待处理",
            "value": "OPEN"
          },
          {
            "label": "处理中",
            "value": "PROCESSING"
          },
          {
            "label": "已解决",
            "value": "RESOLVED"
          },
          {
            "label": "关闭",
            "value": "CLOSED"
          }
        ]
      }
    },
    "actions": [
      {
        "key": "assign",
        "label": "指派",
        "path": "/gad/dorm/exception/{id}/assign",
        "method": "post",
        "permission": "gad:dorm:exception:assign",
        "fields": [
          {
            "prop": "assignedTo",
            "label": "责任人",
            "type": "employee",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "resolve",
        "label": "解决",
        "path": "/gad/dorm/exception/{id}/resolve",
        "method": "post",
        "permission": "gad:dorm:exception:resolve",
        "fields": [
          {
            "prop": "resolution",
            "label": "处理结果",
            "type": "textarea",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "verify",
        "label": "验收",
        "path": "/gad/dorm/exception/{id}/verify",
        "method": "post",
        "permission": "gad:dorm:exception:verify",
        "fields": [
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      }
    ],
    "noDelete": true
  },
  "statistics-snapshot": {
    "key": "statistics-snapshot",
    "title": "统计快照",
    "baseUrl": "/gad/dorm/statistics-snapshot",
    "permissionPrefix": "gad:dorm:statistics-snapshot",
    "readonly": true,
    "columns": [
      "snapshotDate",
      "buildingId",
      "roomTotal",
      "bedTotal",
      "bedOccupied",
      "bedReserved",
      "bedAvailable",
      "bedMaintenance",
      "employeeCount",
      "occupancyRate",
      "monthlyFeeAmount",
      "outstandingAmount",
      "exceptionCount",
      "generatedAt",
      "createdAt"
    ],
    "queryFields": [
      "snapshotDate",
      "buildingId"
    ],
    "formFields": [],
    "toolbarActions": [
      {
        "key": "generate",
        "label": "生成快照",
        "path": "/gad/dorm/statistics-snapshot/generate",
        "method": "post",
        "permission": "gad:dorm:statistics-snapshot:generate",
        "fields": [
          {
            "prop": "snapshotDate",
            "label": "快照日期",
            "type": "date",
            "required": true
          },
          {
            "prop": "buildingId",
            "label": "楼栋",
            "type": "ref",
            "refResource": "building"
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      },
      {
        "key": "generate-all",
        "label": "批量生成快照",
        "path": "/gad/dorm/statistics-snapshot/generate-all",
        "method": "post",
        "permission": "gad:dorm:statistics-snapshot:generate",
        "fields": [
          {
            "prop": "snapshotDate",
            "label": "快照日期",
            "type": "date",
            "required": true
          },
          {
            "prop": "reason",
            "label": "原因",
            "type": "textarea"
          }
        ]
      }
    ],
    "noDelete": true
  }
}

export const DORM_RESOURCE_LIST: DormResourceConfig[] = Object.values(DORM_RESOURCES)
