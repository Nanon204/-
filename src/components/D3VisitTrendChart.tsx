import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

export interface D3MonthlyVisitPoint {
  monthKey: string;
  label: string;
  appointmentsCount: number;
  uniqueCars: number;
  visitRatePct: number;
  momGrowthPct: number | null;
}

interface D3VisitTrendChartProps {
  data: D3MonthlyVisitPoint[];
  fleetCount: number;
  theme?: 'dark' | 'light';
}

export const D3VisitTrendChart: React.FC<D3VisitTrendChartProps> = ({
  data,
  fleetCount,
  theme = 'dark',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const isLight = theme === 'light';

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || data.length === 0) return;

    const width = 560;
    const height = 220;
    const margin = { top: 20, right: 24, bottom: 32, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');
    const areaGradient = defs
      .append('linearGradient')
      .attr('id', 'd3-visit-area-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    areaGradient
      .append('stop')
      .attr('offset', '0%')
      .attr('stop-color', isLight ? '#6ee7b7' : '#10b981')
      .attr('stop-opacity', isLight ? 0.45 : 0.35);
    areaGradient
      .append('stop')
      .attr('offset', '100%')
      .attr('stop-color', isLight ? '#bae6fd' : '#10b981')
      .attr('stop-opacity', 0.04);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scalePoint<string>()
      .domain(data.map((d) => d.label))
      .range([0, innerWidth])
      .padding(0.25);

    const maxRate = Math.max(100, d3.max(data, (d) => d.visitRatePct) || 100);
    const yMax = Math.min(100, Math.max(25, Math.ceil(maxRate / 25) * 25));

    const y = d3.scaleLinear().domain([0, yMax]).nice().range([innerHeight, 0]);

    // Horizontal gridlines
    const yTicks = y.ticks(4);
    g.selectAll('.grid-line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => y(d))
      .attr('y2', (d) => y(d))
      .attr('stroke', 'currentColor')
      .attr('stroke-opacity', 0.12)
      .attr('stroke-dasharray', '3,3');

    // Axes
    const xAxis = d3.axisBottom(x).tickSize(0).tickPadding(10);
    const yAxis = d3
      .axisLeft(y)
      .ticks(4)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((v) => `${v}%`);

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)
      .call((axis) => axis.select('.domain').attr('stroke', 'currentColor').attr('stroke-opacity', 0.2))
      .selectAll('text')
      .attr('fill', 'currentColor')
      .style('font-size', '11px')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    g.append('g')
      .call(yAxis)
      .call((axis) => axis.select('.domain').remove())
      .selectAll('text')
      .attr('fill', 'currentColor')
      .style('font-size', '10px')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace');

    // Area & Line
    const areaGen = d3
      .area<D3MonthlyVisitPoint>()
      .x((d) => x(d.label) ?? 0)
      .y0(innerHeight)
      .y1((d) => y(d.visitRatePct))
      .curve(d3.curveMonotoneX);

    const lineGen = d3
      .line<D3MonthlyVisitPoint>()
      .x((d) => x(d.label) ?? 0)
      .y((d) => y(d.visitRatePct))
      .curve(d3.curveMonotoneX);

    g.append('path').datum(data).attr('fill', 'url(#d3-visit-area-grad)').attr('d', areaGen);

    g.append('path')
      .datum(data)
      .attr('fill', 'none')
      .attr('stroke', isLight ? '#34d399' : '#10b981')
      .attr('stroke-width', 2.5)
      .attr('d', lineGen);

    // Data points + value labels
    const nodes = g
      .selectAll('.d3-node')
      .data(data)
      .enter()
      .append('g')
      .attr('class', 'd3-node')
      .attr('transform', (d) => `translate(${x(d.label) ?? 0},${y(d.visitRatePct)})`)
      .style('cursor', 'pointer')
      .on('mouseenter', (_event, d) => {
        const idx = data.findIndex((item) => item.monthKey === d.monthKey);
        if (idx >= 0) setHoveredIdx(idx);
      })
      .on('mouseleave', () => setHoveredIdx(null));

    nodes
      .append('circle')
      .attr('r', 5)
      .attr('fill', isLight ? '#6ee7b7' : '#10b981')
      .attr('stroke', isLight ? '#ffffff' : '#09090b')
      .attr('stroke-width', 2);

    nodes
      .append('text')
      .attr('y', -10)
      .attr('text-anchor', 'middle')
      .attr('fill', isLight ? '#0f766e' : '#34d399')
      .style('font-size', '10px')
      .style('font-weight', '700')
      .style('font-family', 'ui-monospace, SFMono-Regular, Menlo, monospace')
      .text((d) => `${d.visitRatePct}%`);
  }, [data, isLight]);

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : data[data.length - 1];

  return (
    <div className="space-y-3">
      <div className="w-full text-zinc-400">
        <svg
          ref={svgRef}
          viewBox="0 0 560 220"
          className="w-full h-52 overflow-visible"
          role="img"
          aria-label="กราฟ D3 แนวโน้มอัตราการเข้าใช้บริการย้อนหลัง 6 เดือน"
        />
      </div>

      {activePoint && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800 text-xs">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-200">{activePoint.label}:</span>
            <span className="font-mono tabular-nums text-emerald-400 font-bold">
              {activePoint.visitRatePct}% ({activePoint.uniqueCars}/{fleetCount} คัน)
            </span>
            <span className="text-zinc-500">·</span>
            <span className="font-mono tabular-nums text-zinc-300">
              {activePoint.appointmentsCount} นัดหมาย
            </span>
          </div>
          <div className="font-mono tabular-nums text-[11px]">
            {activePoint.momGrowthPct === null ? (
              <span className="text-zinc-400">เดือนฐานเปรียบเทียบ</span>
            ) : (
              <span
                className={
                  activePoint.momGrowthPct > 0
                    ? 'text-emerald-400 font-semibold'
                    : activePoint.momGrowthPct < 0
                    ? 'text-rose-400 font-semibold'
                    : 'text-zinc-400'
                }
              >
                อัตราเติบโต MoM: {activePoint.momGrowthPct > 0 ? '+' : ''}
                {activePoint.momGrowthPct}%
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
