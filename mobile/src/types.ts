export type Language = "en" | "hi" | "kn";
export type Programme = "antenatal" | "newborn" | "immunization" | "general";
export type Preferences = {
  interface: Language;
  speech: Language;
  response: Language;
  report: Language;
  tutorial_complete: boolean;
  push_reminders: boolean;
  sms_reminders: boolean;
};
export const defaultPreferences: Preferences = {
  interface: "en",
  speech: "en",
  response: "en",
  report: "en",
  tutorial_complete: false,
  push_reminders: true,
  sms_reminders: false,
};
export type Profile = {
  id: string;
  name: string;
  role: "worker" | "supervisor" | "clinical" | "admin" | "technical_admin";
  state: string;
  district: string;
  area: string;
  facility: string;
  preferences: Partial<Preferences>;
  today: string;
  external_ai_enabled: boolean;
  ai_provider?: string;
  wispr_enabled: boolean;
};
export type Beneficiary = {
  id: string;
  worker_id: string;
  name: string;
  household: string;
  aliases?: string[];
  village: string;
  programme: Programme;
  fictional: boolean;
  birth_date: string | null;
  delivery_setting: "home" | "institutional" | null;
  care_review: "unreviewed" | "routine" | "individual";
};
export type Visit = {
  id: string;
  beneficiary_id: string;
  date: string;
  programme: Programme;
  notes: string;
  version: number;
};
export type Task = {
  id: string;
  worker_id: string;
  beneficiary_id: string;
  title: string;
  due_date: string;
  original_due_date: string;
  status: "pending" | "completed" | "resolved";
  reason: string;
  version: number;
};
export type Report = {
  start: string;
  end: string;
  completed_visits: number;
  programmes: Record<Programme, number>;
  overdue_tasks: number;
  overdue_as_of: string;
  visits: Visit[];
  status: "draft";
  payment_status: string;
};
export type Action = {
  intent: "record_visit" | "record_referral" | "create_followup";
  beneficiary_name: string | null;
  programme: Programme | null;
  visit_date: string | null;
  due_date: string | null;
  notes: string | null;
  title: string | null;
  referral_facility: string | null;
};
export type AssistantResult =
  | {
      kind: "proposal";
      id: string;
      action: Action;
      candidates: Beneficiary[];
      clarification: string;
    }
  | { kind: "answer"; message: string }
  | { kind: "tasks"; tasks: Task[]; message: string }
  | { kind: "report"; report: Report; message: string }
  | { kind: "history"; beneficiary: Beneficiary; visits: Visit[] };
export type TeamMember = {
  id: string;
  name: string;
  area: string;
  visits_this_week: number;
  overdue: number;
  queued_changes: number | null;
  last_sync: string | null;
  sync_issue: string;
  open_support: number;
  open_referrals: number;
  reports_to_review: number;
};
export type AdminUser = {
  id: string;
  name: string;
  role: Profile["role"];
  area: string;
  active: boolean;
};
export type Draft = {
  id: string;
  path: "/visits" | "/tasks" | `/tasks/${string}` | `/visits/${string}`;
  method: "POST" | "PATCH";
  body: Record<string, unknown>;
  created: string;
  error?: string;
};
export type Snapshot = {
  profile: Profile;
  beneficiaries: Beneficiary[];
  tasks: Task[];
  savedAt: string;
};
