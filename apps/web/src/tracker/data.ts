import { useQuery } from "@tanstack/react-query";
import { api } from "../profile";
export const stages = [
  "Saved",
  "Preparing",
  "Applied",
  "Assessment",
  "Interview",
  "Offer",
  "Accepted",
  "Declined",
  "Rejected",
  "Withdrawn",
] as const;
export type Stage = (typeof stages)[number];
export const lanes = ["Saved", "Applied", "Interview", "Offer"] as const;
export function lane(stage: Stage) {
  if (stage === "Preparing") return "Saved";
  if (stage === "Assessment") return "Applied";
  return lanes.find((value) => value === stage) ?? "Closed";
}
export type Card = {
  starred: boolean;
  id: number;
  title: string;
  company: string;
  url: string;
  location: string;
  source: string;
  stage: Stage;
  follow_up: string | null;
  version: number;
  notes: string;
  created_at: string;
  applied_at: string | null;
};
export type Detail = {
  description: string;
  events: { at: string; summary: string }[];
};
export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function due(row: Card) {
  return (
    !!row.follow_up &&
    row.follow_up <= localDay() &&
    lane(row.stage) !== "Closed"
  );
}
export function useBoard() {
  return useQuery({
    queryKey: ["applications"],
    queryFn: () => api<Card[]>("applications"),
    refetchInterval: 20000,
    refetchOnWindowFocus: "always",
    staleTime: 0,
  });
}
export const stamp = (s: string) =>
  new Date(s).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
