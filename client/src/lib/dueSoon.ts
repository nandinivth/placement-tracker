import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { DueEvent } from "./types";

export function useDueSoon() {
  return useQuery({
    queryKey: ["due-soon"],
    queryFn: () => api<DueEvent[]>("/events/due-soon"),
    refetchInterval: 60_000,
  });
}

export function useToggleComplete() {
  return useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      api(`/events/${id}`, "PATCH", { completed }),
  });
}

export const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
