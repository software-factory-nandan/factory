// An Apache ECharts chart in Carbon's look (@carbon/echarts-theme), in the theme of the Carbon layer it sits in. Only
// the parts the app's charts use are loaded.
import { useEffect, useRef } from 'react';
import { useTheme } from '@carbon/react';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, SankeyChart, ScatterChart } from 'echarts/charts';
import { CalendarComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { registerCarbonThemes } from '@carbon/echarts-theme';
import type { ECElementEvent, EChartsOption } from 'echarts';

echarts.use([
  BarChart, HeatmapChart, SankeyChart, ScatterChart,
  CalendarComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent, SVGRenderer,
]);
registerCarbonThemes(echarts as never);

/**
 * `option` builds the chart from a reader of the Carbon tokens where the chart sits (`token('support-success')`), so
 * its colours follow the theme. The chart fills its box and redraws when the box or the theme changes; its tooltips stay
 * inside it. `onClick` gets
 * the item clicked (a bar, a dot, a node or a link).
 */
export function Chart({ option, label, onClick }: {
  option: (token: (name: string) => string) => EChartsOption; label: string; onClick?: (item: ECElementEvent) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  // The latest handler, read at the click, so a new one does not redraw the chart.
  const click = useRef(onClick);
  click.current = onClick;
  useEffect(() => {
    const el = ref.current!;
    const chart = echarts.init(el, `carbon-${theme}`, { renderer: 'svg' });
    const token = (name: string) => getComputedStyle(el).getPropertyValue(`--cds-${name}`).trim();
    const built = option(token);
    // A tooltip stays inside the chart: the card and the carousel around it would clip one that left it.
    chart.setOption({ ...built, backgroundColor: 'transparent', tooltip: { ...(built.tooltip as object), confine: true } });
    chart.on('click', (item) => click.current?.(item));
    const resize = new ResizeObserver(() => chart.resize());
    resize.observe(el);
    return () => { resize.disconnect(); chart.dispose(); };
  }, [option, theme]);
  return <div ref={ref} className="chart" role="img" aria-label={label} />;
}
