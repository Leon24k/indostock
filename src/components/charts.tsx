"use client";

import type { Candle } from "@/engine/backtest";
import {
  ColorType,
  CrosshairMode,
  createChart,
  type IChartApi,
} from "lightweight-charts";
import { useEffect, useRef } from "react";

export function PriceChart({ candles, height = 380 }: { candles: Candle[]; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      width: ref.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9aa5b1",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(48, 57, 68, 0.35)" },
        horzLines: { color: "rgba(48, 57, 68, 0.35)" },
      },
      rightPriceScale: { borderColor: "#252c35" },
      timeScale: { borderColor: "#252c35", timeVisible: false },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "#5f6b78", labelBackgroundColor: "#303944" },
        horzLine: { color: "#5f6b78", labelBackgroundColor: "#303944" },
      },
    });
    chartRef.current = chart;

    const price = chart.addCandlestickSeries({
      upColor: "#34d399",
      downColor: "#f87171",
      borderVisible: false,
      wickUpColor: "#34d399",
      wickDownColor: "#f87171",
    });
    price.setData(
      candles.map((c) => ({
        time: c.date,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      })),
    );

    const vol = chart.addHistogramSeries({
      priceFormat: { type: "volume" },
      priceScaleId: "vol",
      color: "rgba(154, 165, 177, 0.4)",
    });
    vol.setData(
      candles.map((c) => ({
        time: c.date,
        value: c.volume,
        color: c.close >= c.open ? "rgba(52, 211, 153, 0.35)" : "rgba(248, 113, 113, 0.35)",
      })),
    );
    chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) chart.applyOptions({ width: Math.floor(w) });
    });
    ro.observe(ref.current);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [candles, height]);

  return <div ref={ref} className="w-full" />;
}

export function LineChart({
  series,
  height = 300,
  percentFormat = false,
}: {
  series: { label: string; color: string; points: { date: string; value: number }[] }[];
  height?: number;
  percentFormat?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current || series.length === 0) return;
    const chart = createChart(ref.current, {
      width: ref.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9aa5b1",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: "rgba(48, 57, 68, 0.35)" },
        horzLines: { color: "rgba(48, 57, 68, 0.35)" },
      },
      rightPriceScale: { borderColor: "#252c35" },
      timeScale: { borderColor: "#252c35", timeVisible: false },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: "#5f6b78", labelBackgroundColor: "#303944" },
        horzLine: { color: "#5f6b78", labelBackgroundColor: "#303944" },
      },
    });
    for (const s of series) {
      if (s.points.length === 0) continue;
      chart
        .addLineSeries({
          color: s.color,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          ...(percentFormat
            ? {
                priceFormat: {
                  type: "custom" as const,
                  formatter: (v: number) => `${(v * 100).toFixed(1)}%`,
                },
              }
            : {}),
        })
        .setData(s.points.map((p) => ({ time: p.date, value: p.value })));
    }
    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w) chart.applyOptions({ width: Math.floor(w) });
    });
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [series, height, percentFormat]);

  return (
    <div>
      <div ref={ref} className="w-full" />
      {series.length > 1 ? (
        <div className="mt-2 flex flex-wrap gap-4 px-1">
          {series.map((s) => (
            <span key={s.label} className="flex items-center gap-1.5 text-xs text-ink2">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
