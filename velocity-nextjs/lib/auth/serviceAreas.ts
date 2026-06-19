// ── Service-area fallback dataset ────────────────────────────────────────────
// The register form's "Primary Service Area" autocomplete is normally powered by
// the .NET location-suggest endpoint (DX taxonomy of US counties/regions). When
// that endpoint is unreachable — e.g. local dev/preview with no backend, or a
// transient error — the combobox falls back to filtering this bundled list so
// the type-ahead still works. Real API results always take precedence.
//
// This is a representative spread of US counties/parishes/boroughs, not the full
// ~3,140-county set; it exists to demo and de-risk the UX, not to be exhaustive.

export const SERVICE_AREAS: string[] = [
	// Alabama
	"Autauga", "Baldwin", "Elmore", "Jefferson", "Madison", "Mobile", "Montgomery", "Morgan", "Shelby", "Tuscaloosa",
	// Alaska (boroughs)
	"Anchorage", "Fairbanks North Star", "Juneau", "Kenai Peninsula", "Matanuska-Susitna",
	// Arizona
	"Maricopa", "Pima", "Pinal", "Yavapai", "Mohave", "Coconino",
	// Arkansas
	"Benton", "Pulaski", "Washington", "Sebastian", "Faulkner",
	// California
	"Alameda", "Contra Costa", "Fresno", "Kern", "Los Angeles", "Marin", "Monterey", "Napa", "Orange", "Placer",
	"Riverside", "Sacramento", "San Bernardino", "San Diego", "San Francisco", "San Joaquin", "San Mateo",
	"Santa Barbara", "Santa Clara", "Solano", "Sonoma", "Ventura",
	// Colorado
	"Adams", "Arapahoe", "Boulder", "Denver", "Douglas", "El Paso", "Jefferson", "Larimer", "Weld",
	// Connecticut
	"Fairfield", "Hartford", "New Haven", "New London",
	// Delaware
	"Kent", "New Castle", "Sussex",
	// Florida
	"Brevard", "Broward", "Duval", "Hillsborough", "Lee", "Manatee", "Miami-Dade", "Orange", "Palm Beach",
	"Pinellas", "Polk", "Sarasota", "Seminole", "Volusia",
	// Georgia
	"Chatham", "Cobb", "DeKalb", "Fulton", "Gwinnett", "Henry", "Cherokee", "Forsyth",
	// Hawaii
	"Honolulu", "Maui", "Hawaii", "Kauai",
	// Idaho
	"Ada", "Canyon", "Kootenai", "Bonneville",
	// Illinois
	"Cook", "DuPage", "Kane", "Lake", "Will", "Madison", "McHenry",
	// Indiana
	"Marion", "Lake", "Allen", "Hamilton", "Hendricks", "Monroe",
	// Iowa
	"Polk", "Linn", "Scott", "Johnson",
	// Kansas
	"Johnson", "Sedgwick", "Shawnee", "Wyandotte",
	// Kentucky
	"Jefferson", "Fayette", "Kenton", "Boone",
	// Louisiana (parishes)
	"East Baton Rouge", "Jefferson", "Orleans", "Caddo", "Lafayette", "Morehouse Parish", "St. Tammany",
	// Maryland
	"Anne Arundel", "Baltimore", "Howard", "Montgomery", "Prince George's", "Frederick",
	// Massachusetts
	"Essex", "Middlesex", "Norfolk", "Suffolk", "Worcester", "Plymouth",
	// Michigan
	"Kent", "Macomb", "Oakland", "Washtenaw", "Wayne", "Ottawa",
	// Minnesota
	"Anoka", "Dakota", "Hennepin", "Ramsey", "Washington",
	// Mississippi
	"Hinds", "Harrison", "DeSoto", "Rankin",
	// Missouri
	"Boone", "Clay", "Greene", "Jackson", "St. Charles", "St. Louis",
	// Montana
	"Cascade", "Flathead", "Gallatin", "Missoula", "Yellowstone",
	// Nebraska
	"Douglas", "Lancaster", "Sarpy",
	// Nevada
	"Clark", "Washoe", "Carson City",
	// New Jersey
	"Bergen", "Essex", "Hudson", "Middlesex", "Monmouth", "Morris", "Ocean", "Passaic", "Union",
	// New Mexico
	"Bernalillo", "Doña Ana", "Santa Fe", "Sandoval",
	// New York
	"Albany", "Bronx", "Erie", "Kings", "Monroe", "Nassau", "New York", "Queens", "Richmond", "Suffolk", "Westchester",
	// North Carolina
	"Buncombe", "Cumberland", "Durham", "Forsyth", "Guilford", "Mecklenburg", "Wake", "Union",
	// North Dakota
	"Burleigh", "Cass", "Grand Forks",
	// Ohio
	"Cuyahoga", "Franklin", "Hamilton", "Lucas", "Montgomery", "Summit", "Butler", "Stark",
	// Oklahoma
	"Cleveland", "Oklahoma", "Tulsa", "Canadian",
	// Oregon
	"Clackamas", "Lane", "Marion", "Multnomah", "Washington", "Deschutes",
	// Pennsylvania
	"Allegheny", "Bucks", "Chester", "Delaware", "Lancaster", "Montgomery", "Philadelphia", "York",
	// Rhode Island
	"Providence", "Kent", "Washington",
	// South Carolina
	"Charleston", "Greenville", "Horry", "Richland", "Lexington", "York",
	// South Dakota
	"Minnehaha", "Pennington", "Lincoln",
	// Tennessee
	"Davidson", "Hamilton", "Knox", "Rutherford", "Shelby", "Williamson",
	// Texas
	"Bexar", "Collin", "Dallas", "Denton", "El Paso", "Fort Bend", "Harris", "Hidalgo", "Montgomery",
	"Tarrant", "Travis", "Williamson",
	// Utah
	"Davis", "Salt Lake", "Utah", "Weber",
	// Vermont
	"Chittenden", "Rutland", "Washington",
	// Virginia
	"Arlington", "Chesterfield", "Fairfax", "Henrico", "Loudoun", "Prince William", "Virginia Beach",
	// Washington
	"Clark", "King", "Kitsap", "Pierce", "Snohomish", "Spokane", "Thurston", "Whatcom",
	// West Virginia
	"Berkeley", "Cabell", "Kanawha", "Monongalia",
	// Wisconsin
	"Brown", "Dane", "Milwaukee", "Waukesha", "Racine",
	// Wyoming
	"Laramie", "Natrona", "Campbell",
];
