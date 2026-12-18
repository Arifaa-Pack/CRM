"use client";

import { useEffect, useRef, useState } from "react";

/**
 * The Overview page's charts (bug 17), drawn as plain SVG in the CRM's black and white.
 * Every mark has a hover title, values are written on the marks, and identity never rests on shade alone.
 */

export interface ChartPoint {
  label: string;
  value: number;
}

/** The chart's real width in pixels, so it is drawn to fill its card without stretching the text (usability review, 18 Dec). */
function useWidth(fallback: number) {
  const ref = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(200, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Shades for donut parts, darkest first; the legend names each part, so shade is never the only cue. */
const SHADES = ["#0A0A0A", "#737373", "#A3A3A3", "#D4D4D4", "#E5E5E5"];

/** Vertical bars from one baseline, value above each bar, label below. */
export function ColumnChart({ points, label }: { points: ChartPoint[]; label: string }) {
  const [ref, width] = useWidth(300);
  const height = 112;
  const top = 18;
  const bottom = 26;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, ...points.map((point) => point.value));
  const slot = width / Math.max(1, points.length);
  const barWidth = Math.min(44, slot * 0.45);

  return (
    <svg ref={ref} viewBox={`0 0 ${width} ${height}`} className="h-28 w-full" role="img" aria-label={label}>
      <line x1={0} x2={width} y1={top + plotHeight} y2={top + plotHeight} className="stroke-neutral-300" strokeWidth={1} />
      {points.map((point, index) => {
        const barHeight = (point.value / max) * plotHeight;
        const x = index * slot + (slot - barWidth) / 2;
        const y = top + plotHeight - barHeight;
        return (
          <g key={point.label} className="group">
            <title>{`${point.label}: ${point.value}`}</title>
            {/* A hit area the full height of the slot, larger than the bar. */}
            <rect x={index * slot} y={0} width={slot} height={height} fill="transparent" />
            {point.value > 0 && <rect x={x} y={y} width={barWidth} height={barHeight} rx={4} className="fill-black transition-opacity group-hover:opacity-70" />}
            <text x={x + barWidth / 2} y={y - 6} textAnchor="middle" className="fill-black text-[11px] font-semibold tabular-nums">
              {point.value}
            </text>
            {/* In a narrow card a long name ("Ready to close") shows its first word; the hover title has it in full. */}
            <text x={index * slot + slot / 2} y={height - 8} textAnchor="middle" className="fill-black text-[10px] font-semibold">
              {point.label.length * 5.5 > slot ? point.label.split(" ")[0] : point.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** A ring split into parts with the total in the middle, and a legend naming every part. */
export function DonutChart({ points, centerLabel, centerValue }: { points: ChartPoint[]; centerLabel: string; centerValue?: string }) {
  const total = points.reduce((sum, point) => sum + point.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const gap = total > 0 && points.filter((point) => point.value > 0).length > 1 ? 2 : 0;
  let offset = 0;

  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 140 140" className="size-24 shrink-0" role="img" aria-label={points.map((point) => `${point.label} ${point.value}`).join(", ")}>
        <circle cx={70} cy={70} r={radius} fill="none" className="stroke-neutral-100" strokeWidth={16} />
        {total > 0 &&
          points.map((point, index) => {
            const length = (point.value / total) * circumference;
            const dash = Math.max(0, length - gap);
            const part = (
              <circle
                key={point.label}
                cx={70}
                cy={70}
                r={radius}
                fill="none"
                stroke={SHADES[index % SHADES.length]}
                strokeWidth={16}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              >
                <title>{`${point.label}: ${point.value}`}</title>
              </circle>
            );
            offset += length;
            return point.value > 0 ? part : null;
          })}
        <text x={70} y={68} textAnchor="middle" className="fill-black text-[22px] font-light tabular-nums">
          {centerValue ?? total}
        </text>
        <text x={70} y={86} textAnchor="middle" className="fill-neutral-500 text-[10px]">
          {centerLabel}
        </text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-1 text-xs">
        {points.map((point, index) => (
          <li key={point.label} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-full border border-neutral-300" style={{ background: SHADES[index % SHADES.length] }} />
            <span className="min-w-0 flex-1 truncate font-semibold text-black">{point.label}</span>
            <span className="font-semibold tabular-nums">{point.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A line over the last days, with a light area under it, a dot per day and the value on each dot. */
export function LineChart({ points, label }: { points: ChartPoint[]; label: string }) {
  const [ref, width] = useWidth(300);
  const height = 112;
  const top = 22;
  const bottom = 26;
  const side = 24;
  const plotHeight = height - top - bottom;
  const max = Math.max(1, ...points.map((point) => point.value));
  const step = (width - side * 2) / Math.max(1, points.length - 1);
  const xy = points.map((point, index) => [side + index * step, top + plotHeight - (point.value / max) * plotHeight] as const);
  const line = xy.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x},${y}`).join(" ");
  const area = `${line} L${xy.at(-1)?.[0] ?? side},${top + plotHeight} L${side},${top + plotHeight} Z`;

  return (
    <svg ref={ref} viewBox={`0 0 ${width} ${height}`} className="h-28 w-full" role="img" aria-label={label}>
      <line x1={side} x2={width - side} y1={top + plotHeight} y2={top + plotHeight} className="stroke-neutral-300" strokeWidth={1} />
      <path d={area} className="fill-neutral-200/70" />
      <path d={line} fill="none" className="stroke-black" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((point, index) => {
        const [x, y] = xy[index];
        return (
          <g key={point.label} className="group">
            <title>{`${point.label}: ${point.value}`}</title>
            <rect x={x - step / 2} y={0} width={step} height={height} fill="transparent" />
            <circle cx={x} cy={y} r={4} className="fill-white stroke-black transition-all group-hover:fill-black" strokeWidth={2} />
            {/* A day with nothing shows its dot only, so seven zeros don't crowd the line. */}
            {point.value > 0 && (
              <text x={x} y={y - 10} textAnchor="middle" className="fill-black text-[11px] font-semibold tabular-nums">
                {point.value}
              </text>
            )}
            <text x={x} y={height - 6} textAnchor="middle" className="fill-black text-[11px] font-semibold">
              {point.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
