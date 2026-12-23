import { UTILITIES } from "@/lib/domain";
import type { ChangeCause } from "@/lib/causes";
import { formatNumber, formatSignedYen } from "@/lib/utils";

function Row({ label, change, effect }: { label: string; change: string; effect: number }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex flex-1 flex-wrap items-baseline justify-end gap-x-3 tabular-nums">
        <span className="text-xs text-muted-foreground">{change}</span>
        <span className="min-w-[4.5rem] text-right font-medium text-foreground">{formatSignedYen(effect)}</span>
      </dd>
    </div>
  );
}

/** Says how much of the difference comes from using more and how much from dearer units. Renders nothing without data. */
export function ChangeCauses({ causes }: { causes: ChangeCause[] }) {
  if (causes.length === 0) return null;
  return (
    <section className="space-y-2 border-t pt-4" aria-labelledby="change-causes">
      <h3 id="change-causes" className="text-sm font-semibold">
        差の理由（使った量と単価）
      </h3>
      <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(min(16rem,100%),1fr))]">
        {causes.map((c) => {
          const { label, unit, color } = UTILITIES[c.utility];
          return (
            <li key={c.utility} className="rounded-lg border p-3 text-sm">
              <p className="mb-1.5 flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-medium">
                  <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ backgroundColor: color }} />
                  {label}
                  <span className="text-xs font-normal text-muted-foreground">{c.months} か月分</span>
                </span>
                <span className="font-semibold tabular-nums">{formatSignedYen(c.delta)}</span>
              </p>
              <dl className="space-y-1">
                <Row
                  label="使った量"
                  change={`${formatNumber(c.previous.usage, 0)} → ${formatNumber(c.current.usage, 0)} ${unit}`}
                  effect={c.usageEffect}
                />
                <Row
                  label="単価"
                  change={`${formatNumber(c.previous.unitPrice)} → ${formatNumber(c.current.unitPrice)} 円/${unit}`}
                  effect={c.priceEffect}
                />
              </dl>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        前年との差を、使った量が変わった分と単価が変わった分に分けています。単価は「料金 ÷ 使用量」で、基本料金も含むため、使う量が減るだけでも上がります。使用量の記録がない月は入れていません。
      </p>
    </section>
  );
}
