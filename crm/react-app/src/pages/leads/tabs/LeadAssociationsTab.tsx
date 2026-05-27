import type { LeadRecordAssociation } from '@/types/leads'

interface Props {
  associations: LeadRecordAssociation[]
}

function fmtPrice(n: number | null) {
  if (!n) return null
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)
}

export default function LeadAssociationsTab({ associations }: Props) {
  if (associations.length === 0) {
    return (
      <div className="p-6">
        <p className="text-sm text-gray-400">No property associations yet.</p>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-2xl space-y-3">
      <h2 className="text-sm font-semibold text-brand-navy mb-4">Property associations</h2>
      {associations.map((a) => (
        <div key={a.id} className="card p-4">
          <div className="flex items-start justify-between">
            <div className="min-w-0">
              {a.title && (
                <p className="text-sm font-medium text-brand-navy mb-1">{a.title}</p>
              )}
              {(a.address1 || a.city) && (
                <p className="text-xs text-gray-600">
                  {[a.address1, a.city, a.state, a.zip].filter(Boolean).join(', ')}
                </p>
              )}
              <div className="flex flex-wrap gap-2 mt-2">
                {a.propertyType && (
                  <span className="badge badge-inactive">{a.propertyType}</span>
                )}
                {a.channel && (
                  <span className="badge badge-inactive">{a.channel}</span>
                )}
                {a.appointmentType && (
                  <span className="badge badge-new">{a.appointmentType}</span>
                )}
              </div>
            </div>
            {fmtPrice(a.listingPrice) && (
              <span className="text-sm font-semibold text-brand-navy ml-4 shrink-0">
                {fmtPrice(a.listingPrice)}
              </span>
            )}
          </div>

          {(a.bedrooms || a.bathrooms || a.idMls) && (
            <div className="flex gap-4 mt-3 text-2xs text-gray-500 border-t border-gray-50 pt-3">
              {a.bedrooms   && <span>{a.bedrooms} bed</span>}
              {a.bathrooms  && <span>{a.bathrooms} bath</span>}
              {a.idMls      && <span>MLS: {a.idMls}</span>}
            </div>
          )}

          {a.message && (
            <p className="text-xs text-gray-500 mt-2 border-t border-gray-50 pt-2">{a.message}</p>
          )}
        </div>
      ))}
    </div>
  )
}
