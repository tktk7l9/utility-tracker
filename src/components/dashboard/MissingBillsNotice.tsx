"use client";

import { FileWarning, Upload } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UTILITIES, type Building } from "@/lib/domain";
import type { MissingBills } from "@/lib/missing";
import { formatPeriod } from "@/lib/utils";

/** Says which bills are not recorded yet, with the way to add them (SHIG 28, 30). Renders nothing when none are. */
export function MissingBillsNotice({
  missing,
  buildings,
  onStartImport,
}: {
  missing: MissingBills[];
  buildings: Building[];
  onStartImport: () => void;
}) {
  if (missing.length === 0) return null;
  const showHome = buildings.length > 1;
  const nameOf = (id: string) => buildings.find((b) => b.id === id)?.name ?? "";

  return (
    <Card className="border-warning/60 bg-warning/10">
      <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <FileWarning aria-hidden className="size-4 shrink-0" />
            まだ登録していない請求があるようです
          </h2>
          <ul className="space-y-0.5 text-sm tabular-nums">
            {missing.map((m) => (
              <li key={`${m.buildingId}|${m.utility}|${m.from}`}>
                {showHome && `${nameOf(m.buildingId)}の`}
                {UTILITIES[m.utility].label}：{formatPeriod(m.from, m.to)}（{m.bills} 件くらい）
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">
            これまでの検針期間の長さから数えた目安です。
            {missing.some((m) => m.to !== null) &&
              "途中が抜けている月は、合計や前年同月比が実際より小さく出ます。"}
          </p>
        </div>
        <Button variant="outline" className="shrink-0 self-start sm:self-center" onClick={onStartImport}>
          <Upload className="size-4" /> 請求書を取り込む
        </Button>
      </CardContent>
    </Card>
  );
}
