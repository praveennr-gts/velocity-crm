export interface Contact {
  id: string
  orgId: string
  agentId: string | null
  displayAs: 'person' | 'company'
  name: string
  firstName: string | null
  lastName: string | null
  email: string | null
  phone1: string | null
  phone1Type: string | null
  phone2: string | null
  phone2Type: string | null
  company: string | null
  title: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  country: string | null
  status: string | null
  source: string | null
  score: number
  notes: string | null
  birthday: string | null
  addedDate: string | null
  lastContact: string | null
  social: string | null
  socialType: string | null
  types: string[]
  tagLabels: string[]
  groupLabels: string[]
  parentContactId: string | null
  websiteId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
}

export interface ContactPhone {
  id: string
  orgId: string
  contactId: string
  phone: string
  type: string | null
  isPrimary: boolean
  createdAt: string
}

export interface ContactEmail {
  id: string
  orgId: string
  contactId: string
  email: string
  type: string | null
  isPrimary: boolean
  createdAt: string
}

export interface ContactAddress {
  id: string
  orgId: string
  contactId: string
  address1: string | null
  address2: string | null
  city: string | null
  state: string | null
  zip: string | null
  country: string | null
  type: string | null
  isPrimary: boolean
}

export interface ContactNote {
  id: string
  orgId: string
  contactId: string
  agentId: string | null
  body: string
  createdAt: string
  updatedAt: string
}

export interface TagDefinition {
  id: string
  orgId: string | null
  key: string
  name: string
  isCompanyTag: boolean
  isRestricted: boolean
  sortOrder: number
}

export interface ContactTypeDef {
  id: string
  orgId: string | null
  key: string
  name: string
  isActive: boolean
  sortOrder: number
}

export interface ContactStatusDef {
  id: string
  orgId: string | null
  key: string
  name: string
  description: string | null
  sortOrder: number
  isActive: boolean
}

export interface ContactRelationshipType {
  id: string
  key: string
  name: string
}

export interface ContactPerson {
  id: string
  contactId: string
  role: string | null
  name: string | null
  email: string | null
  phone1: string | null
  phone1Type: string | null
  phone2: string | null
  phone2Type: string | null
  company: string | null
  title: string | null
  birthday: string | null
  address: string | null
  city: string | null
  state: string | null
  zip: string | null
  country: string | null
  social: string | null
  socialType: string | null
  sortOrder: number
  createdAt: string
  updatedAt: string
}

export interface ContactFamilyMember {
  id: string
  orgId: string
  contactId: string
  relationshipTypeId: string
  firstName: string | null
  lastName: string | null
  email: string | null
  birthday: string | null
  notes: string | null
  convertedContactId: string | null
  createdAt: string
  updatedAt: string
}

export interface ContactDetail extends Contact {
  emails: ContactEmail[]
  phones: ContactPhone[]
  addresses: ContactAddress[]
  noteHistory: ContactNote[]
  tags: TagDefinition[]
  contactTypes: ContactTypeDef[]
  people: ContactPerson[]
}

export interface PagedResult<T> {
  items: T[]
  total: number
  from: number
  to: number
}

export interface ContactListParams {
  from?: number
  to?: number
  search?: string
  status?: string
  agentId?: string
  orderBy?: string
  asc?: boolean
}
