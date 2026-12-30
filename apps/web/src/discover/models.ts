import { type Preferences } from "./signals";
import { type Options } from "./demand";
import { type Match } from "./Match";
export type Board = {
  company: string;
  token: string;
  enabled: boolean;
  error: string | null;
  synced: string | null;
  next_run: string;
};
export type Job = Match & {
  fingerprint?: string;
  copies?: number;
  id: number;
  company: string;
  token: string;
  location: string;
  title: string;
  url: string;
  first_seen: string;
  published: string | null;
  saved: number | null;
  closed: boolean;
  preview: string;
};
export type Feed = {
  stamp?: string | null;
  next: number | null;
  rules: Rule[];
  preferences: Preferences;
  boards: Board[];
  jobs: Job[];
  version: number | null;
};
export type Criteria = Partial<Options> & {
  group?: string;
  name: string;
  search: string;
  source: string;
  filter: string;
  sort: string;
};
export type Rule = {
  id: number;
  criteria: Criteria;
  seen: number;
  enabled: boolean;
};
