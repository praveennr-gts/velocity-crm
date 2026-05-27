import type { PagedResult } from './contacts'

export type { PagedResult }

export interface Lead {
  id: string
  orgId: string
  agentId: string | null
  contactId: string | null
  name: string
  email: string | null
  phone: string | null
  source: string | null
  message: string | null
  listing: string | null
  receivedAt: string
  status: string           // workflow status: new | active | inactive | ...
  leadStatusKey: string | null
  leadTypeKey: string | null
  assignedAgentId: string | null
  dateAssigned: string | null
  dateLastActive: string | null
  leadFlag: string | null
  referralAmount: number | null
  websiteId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface LeadDetail extends Lead {
  recentActivities: LeadActivity[]
  recordAssociations: LeadRecordAssociation[]
  inquiry: LeadInquiry | null
}

export interface LeadActivity {
  id: string
  orgId: string
  leadId: string
  contactId: string | null
  activityTypeCode: number
  agentId: string | null
  recordId: string | null
  campaignEmailId: number | null
  comments: string | null
  replyToActivityId: string | null
  createdAt: string
}

export interface LeadInquiry {
  id: string
  leadId: string
  source: string | null
  message: string | null
  listing: string | null
  receivedAt: string
}

export interface LeadRecordAssociation {
  id: string
  orgId: string
  leadId: string
  recordId: string
  recordType: number | null
  channel: string | null
  message: string | null
  title: string | null
  propertyType: string | null
  address1: string | null
  city: string | null
  state: string | null
  zip: string | null
  idMls: string | null
  listingPrice: number | null
  bedrooms: string | null
  bathrooms: string | null
  appointmentType: string | null
  createdAt: string
}

export interface LeadStatusDef {
  id: string
  orgId: string | null
  key: string
  name: string
  description: string | null
  sortOrder: number
  isActive: boolean
}

export interface LeadTypeDef {
  id: string
  orgId: string | null
  key: string
  name: string
  isActive: boolean
  sortOrder: number
}

export interface LeadActivityTypeDef {
  id: string
  code: number
  name: string
  description: string | null
  isLogType: boolean
  sortOrder: number
  isActive: boolean
}

export interface LeadListParams {
  from?: number
  to?: number
  search?: string
  leadStatus?: string
  leadType?: string
  agentId?: string
  workflowStatus?: string
  orderBy?: string
  asc?: boolean
}
