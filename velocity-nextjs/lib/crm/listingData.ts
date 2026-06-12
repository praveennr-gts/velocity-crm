export interface Listing {
  id: string;
  addr: string;
  city: string;
  price: number;
  beds: number;
  baths: number;
  sqft: number;
  type: string;
  status: string;
  pflio: string;
  laIc: string;
  laDt: string;
  laAct: string;
  // Real listing fields populated from the API (null when using mock data)
  thumbUrl?: string;
  photos?: Array<{ key: number; value: string }>;
  virtualTour?: string;
  description?: string;
  idMLS?: string;
}

export const PFLIO_CFG: Record<string, { c: string; bg: string }> = {
  Interested:      { c: 'var(--warning)', bg: '#fef3c7' },
  'Go Tour':       { c: 'var(--success)', bg: '#dcfce7' },
  Suggested:       { c: '#f97316', bg: '#ffedd5' },
  Toured:          { c: 'var(--violet)', bg: '#ede9fe' },
  Contracted:      { c: '#3b82f6', bg: '#dbeafe' },
  'Not Interested':{ c: '#94a3b8', bg: '#f1f5f9' },
  Uninterested:    { c: '#94a3b8', bg: '#f1f5f9' },
};

export const PFLIO_OPTIONS = ['Suggested', 'Interested', 'Go Tour', 'Toured', 'Uninterested'];

// ── Listing filter option lists (ported from crm/js/detail-page.jsx:66-68) ──
// Shared between the ListingsToolbar (filter triggers) and ListingsTab (header /
// future use). Bed/Bath are single-select strings; "4+"/"3+" mean ">= N".
export const LISTING_TYPE_OPTIONS = ['Condominium', 'Single Family', 'Townhouse', 'Co-op', 'Multi-Family'];
export const LISTING_BED_OPTIONS = ['0', '1', '2', '3', '4+'];
export const LISTING_BATH_OPTIONS = ['1', '2', '3+'];

// ── Last-Action icon → activity-type map (crm/js/listings.jsx:111) ──
// Maps a listing's `laIc` glyph key to the ActIc activity type used in the
// Last Action cell.
export const LAIC_TO_TYPE: Record<string, string> = {
  Mail: 'Email', Send: 'Email', Globe: 'Email', Mobile: 'Call',
  Video: 'Meeting', Home: 'Tour', CheckSquare: 'Task',
};

export const LST_STAT_CLR: Record<string, string> = {
  Listed:   'var(--success)',
  Contract: 'var(--warning)',
  Reduced:  'var(--danger)',
  Increased:'#3b82f6',
  Pending:  'var(--violet)',
  Sold:     '#64748b',
};

export const LISTING_IMGS = [
  'https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/259580/pexels-photo-259580.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/280229/pexels-photo-280229.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/1029599/pexels-photo-1029599.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/276724/pexels-photo-276724.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/186077/pexels-photo-186077.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/2844556/pexels-photo-2844556.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/1643383/pexels-photo-1643383.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/2119713/pexels-photo-2119713.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/439391/pexels-photo-439391.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/1029604/pexels-photo-1029604.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
  'https://images.pexels.com/photos/2506990/pexels-photo-2506990.jpeg?auto=compress&cs=tinysrgb&w=84&h=60&fit=crop',
];
export const LISTING_IMGS_LG = [
  'https://images.pexels.com/photos/1396122/pexels-photo-1396122.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/106399/pexels-photo-106399.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/323780/pexels-photo-323780.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/259580/pexels-photo-259580.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/280229/pexels-photo-280229.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/1029599/pexels-photo-1029599.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/276724/pexels-photo-276724.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/186077/pexels-photo-186077.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/1571460/pexels-photo-1571460.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/2844556/pexels-photo-2844556.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/1643383/pexels-photo-1643383.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/2119713/pexels-photo-2119713.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/439391/pexels-photo-439391.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/1029604/pexels-photo-1029604.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
  'https://images.pexels.com/photos/2506990/pexels-photo-2506990.jpeg?auto=compress&cs=tinysrgb&w=480&h=320&fit=crop',
];

let _nextId = 1;
function mkL(
  addr: string, city: string, price: number, beds: number, baths: number,
  sqft: number, type: string, status: string, pflio: string,
  laIc: string, laDt: string, laAct: string,
): Listing {
  return { id: String(_nextId++), addr, city, price, beds, baths, sqft, type, status, pflio, laIc, laDt, laAct };
}

export const LISTING_DATA: Listing[] = [
  mkL('16075 Tuscany Estates Drive','New York, NY',4180000,2,3,1200,'Condominium','Listed','Interested','Mobile','05-15-24','Connected'),
  mkL('63-24 254th St','New York, NY',1575000,3,2,1800,'Single Family','Increased','Go Tour','Mail','05-15-24','Received'),
  mkL('159 Jennings Rd','New York, NY',5950000,5,2,1796,'Single Family','Contract','Suggested','Mail','05-15-24','Sent'),
  mkL('9 Windy Hill Ln','New York, NY',818000,2,2,1796,'Condominium','Reduced','Interested','Video','05-15-24','Attended'),
  mkL('3030 Suncrest Dr, 412','New York, NY',319900,1,2,1800,'Single Family','Increased','','Globe','05-15-24','Inquiry'),
  mkL('1261 Ribolla Drive','New York, NY',700000,0,0,1200,'Condominium','Reduced','Toured','Home','05-15-24','Toured'),
  mkL('1431 N Beverly Glen','New York, NY',6280000,4,6,1800,'Condominium','Reduced','Interested','Send','05-15-24','Suggested'),
  mkL('15 Sydney St','New York, NY',3290000,3,1,1200,'Condominium','Listed','','','',''),
  mkL('289 Vista Dr','New York, NY',2395000,2,0,456,'Single Family','Contract','Suggested','CheckSquare','05-15-24','Done'),
  mkL('851 NE 1st Ave, 3124','New York, NY',795000,0,0,1200,'Condominium','Listed','','Mail','05-15-24','Sent'),
  mkL('16075 Tuscany Estates Drive, Unit 5A','New York, NY',4180000,2,3,1200,'Condominium','Listed','','','',''),
  mkL('63-26 254th St','New York, NY',1575000,3,2,1800,'Single Family','Contract','Suggested','Send','05-15-24','Suggested'),
  mkL('161 Jennings Rd','New York, NY',5950000,5,2,1796,'Single Family','Reduced','','','',''),
  mkL('11 Windy Hill Ln','New York, NY',818000,2,2,1796,'Condominium','Listed','','','',''),
  mkL('3030 Suncrest Dr, 20A','New York, NY',319900,1,0,953,'Single Family','Listed','Go Tour','CheckSquare','05-15-24','Done'),
  mkL('450 Park Ave, 18C','New York, NY',8500000,3,3,2100,'Condominium','Listed','Interested','Mail','05-14-24','Sent'),
  mkL('22 River Terrace, 5A','New York, NY',1250000,2,2,980,'Condominium','Listed','Go Tour','Mobile','05-14-24','Connected'),
  mkL('777 Madison Ave, 42F','New York, NY',12500000,4,4,3200,'Condominium','Contract','Suggested','Video','05-14-24','Attended'),
  mkL('88 Morningside Dr','New York, NY',625000,3,2,1450,'Single Family','Reduced','Toured','Home','05-13-24','Toured'),
  mkL('310 West 52nd St, 20B','New York, NY',2100000,2,2,1050,'Condominium','Listed','Interested','Mail','05-13-24','Received'),
  mkL('55 Water St, 31D','New York, NY',945000,1,1,780,'Condominium','Listed','','','',''),
  mkL('1 Columbus Pl, 28N','New York, NY',1875000,2,2,1120,'Co-op','Listed','Go Tour','Mail','05-12-24','Sent'),
  mkL('215 E 68th St, 14C','New York, NY',4250000,3,3,1900,'Co-op','Contract','Suggested','Mobile','05-12-24','Connected'),
  mkL('101 W 78th St','New York, NY',3750000,4,3,2400,'Townhouse','Listed','Interested','Video','05-11-24','Attended'),
  mkL('500 W 56th St, 6J','New York, NY',788000,1,1,650,'Condominium','Reduced','Toured','Home','05-11-24','Toured'),
  mkL('120 Riverside Blvd, 22A','New York, NY',1650000,2,2,1050,'Condominium','Listed','','Mail','05-10-24','Sent'),
  mkL('330 E 49th St, 12H','New York, NY',895000,1,1,720,'Condominium','Increased','Interested','Send','05-10-24','Suggested'),
  mkL('40 Mercer St, 4B','New York, NY',2850000,2,2,1650,'Condominium','Contract','Go Tour','Mobile','05-09-24','Connected'),
  mkL('175 W 73rd St','New York, NY',5200000,5,4,3100,'Townhouse','Listed','Suggested','Mail','05-09-24','Received'),
  mkL('260 Park Ave S, 8E','New York, NY',1125000,1,1,850,'Co-op','Listed','','','',''),
];

export const LD_PP = 15;
