"use client";
// SDot — status dot. Ported verbatim from crm/js/contacts-page.jsx's
// inline definition. Renders a small colored circle that signals
// New/Warm/Hot/Cold/Closed. Used in list rows, the kanban column
// headers, and the dashboard's StatusPick.
import { sDotStyle } from '@/lib/crm/helpers';

export default function SDot({ status, size = 8 }: { status: string; size?: number }) {
  return <span style={sDotStyle(status, size)} />;
}
