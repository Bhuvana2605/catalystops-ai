"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Activity, Search } from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  ClassificationBadge,
  EmptyState,
  Input,
  Select,
  Skeleton,
} from "@/components/ui/primitives";
import type { ActivityLogRecord } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function ActivityClient() {
  const [logs, setLogs] = useState<ActivityLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [entityFilter, setEntityFilter] = useState("ALL");

  useEffect(() => {
    fetch("/api/activity")
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []))
      .finally(() => setLoading(false));
  }, []);

  const entityTypes = useMemo(
    () => Array.from(new Set(logs.map((l) => l.entity_type))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    return logs.filter((l) => {
      const matchSearch =
        !search.trim() ||
        l.entity_title.toLowerCase().includes(search.toLowerCase()) ||
        l.action_type.toLowerCase().includes(search.toLowerCase()) ||
        (l.details || "").toLowerCase().includes(search.toLowerCase());
      const matchEntity = entityFilter === "ALL" || l.entity_type === entityFilter;
      return matchSearch && matchEntity;
    });
  }, [logs, search, entityFilter]);

  return (
    <div className="space-y-6">
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search activity title, action, or details..."
              className="pl-9"
            />
          </div>
          <div className="w-48">
            <Select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              aria-label="Filter by entity type"
            >
              <option value="ALL">All Modules</option>
              {entityTypes.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6">
              <Skeleton className="h-64 w-full" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Activity className="h-5 w-5" />}
                title="No matching activity entries"
                description="Workspace actions such as approvals, drafts, events, and imports are logged here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="border-b border-border bg-background/60 text-[12px] font-medium text-muted-foreground">
                    <th className="py-3 pl-5 pr-3">Timestamp</th>
                    <th className="px-3 py-3">Action</th>
                    <th className="px-3 py-3">Affected record</th>
                    <th className="px-3 py-3">Module</th>
                    <th className="py-3 pl-3 pr-5">Classification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((log) => (
                    <tr key={log.id} className="transition-colors hover:bg-background/40">
                      <td className="whitespace-nowrap py-3.5 pl-5 pr-3 tabular-nums text-[12px] text-muted-foreground">
                        {formatDateTime(log.created_at)}
                      </td>
                      <td className="px-3 py-3.5">
                        <Badge className="bg-background text-foreground">
                          {log.action_type.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-semibold text-foreground">{log.entity_title}</p>
                        {log.details && (
                          <p className="mt-0.5 text-[12px] text-muted-foreground">
                            {log.details}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-muted-foreground">
                        {log.entity_type}
                      </td>
                      <td className="py-3.5 pl-3 pr-5">
                        <ClassificationBadge classification={log.data_classification} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
