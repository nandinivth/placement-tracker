import type { EVENT_TYPES, JOB_TYPES, PRIORITIES, Stage, WORK_MODES } from "@tracker/shared";

export interface Application {
  id: string;
  companyName: string;
  roleTitle: string;
  jobType: (typeof JOB_TYPES)[number];
  ctcOrStipend: number | null;
  location: string | null;
  workMode: (typeof WORK_MODES)[number];
  sourcePortal: string | null;
  applyUrl: string | null;
  stage: Stage;
  priority: (typeof PRIORITIES)[number];
  appliedDate: string | null;
  deadlineAt: string | null;
  notes: string | null;
  positionIndex: number;
}

export interface DueEvent extends TrackerEvent {
  applicationId: string;
  companyName: string;
  reminderSent: boolean;
}

export interface StatsSummary {
  kpis: {
    total: number;
    activePipeline: number;
    oaToInterviewRate: number;
    offerRate: number;
    avgResponseDays: number | null;
  };
  stageFunnel: { stage: string; count: number }[];
  weeklyTrend: { week: string; count: number }[];
  sourceBreakdown: { source: string; count: number; offers: number }[];
}

export interface TrackerEvent {
  id: string;
  eventType: (typeof EVENT_TYPES)[number];
  title: string;
  scheduledAt: string;
  completedAt: string | null;
  reminderOffsetHours: number;
}
