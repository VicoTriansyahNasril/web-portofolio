export interface VisitorSummary {
  visitorHash: string;
  visitorNumber: number;
  firstVisit: string;
  lastVisit: string;
  totalPageViews: number;
}

interface VisitLog {
  id: number;
  path: string;
  visitor_hash: string;
  timestamp: string;
}

export interface VisitorDetail {
  visitorHash: string;
  firstVisit: string;
  lastVisit: string;
  totalPageViews: number;
  pageFrequencies: { path: string; count: number }[];
  visitLog: VisitLog[];
}

/** one visitor on the site right now (all their tabs merged) */
export interface PresenceEntry {
  visitorHash: string;
  /** null = no recorded page visit yet (brand new) */
  visitorNumber: number | null;
  path: string;
  device: string;
  tabs: number;
  /** every tab in the background */
  idle: boolean;
  since: string;
  onPathSince: string;
}
