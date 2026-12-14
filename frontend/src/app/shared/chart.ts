import { AfterViewInit, Component, ElementRef, OnDestroy, effect, input, viewChild } from '@angular/core';
import {
  ArcElement, BarController, BarElement, CategoryScale, Chart, ChartType, DoughnutController, Filler, Legend,
  LineController, LineElement, LinearScale, PointElement, Tooltip
} from 'chart.js';

Chart.register(
  BarController, BarElement, LineController, LineElement, PointElement, DoughnutController, ArcElement,
  CategoryScale, LinearScale, Tooltip, Legend, Filler
);

// Colour-blind-safe palette with enough contrast on white
export const CHART_COLORS = ['#1d4ed8', '#b45309', '#047857', '#7c3aed', '#be123c', '#0e7490'];

/**
 * Thin wrapper around Chart.js. Pass the chart type, labels and one or more datasets;
 * the chart redraws when the inputs change. A text summary is kept for screen readers.
 */
@Component({
  selector: 'app-chart',
  styles: `
    :host { display: block; position: relative; }
    .box { position: relative; height: var(--chart-height, 260px); }
  `,
  template: `
    <div class="box"><canvas #canvas role="img" [attr.aria-label]="summary()"></canvas></div>
  `
})
export class ChartComponent implements AfterViewInit, OnDestroy {
  type = input<ChartType>('bar');
  labels = input<string[]>([]);
  datasets = input<{ label: string; data: number[] }[]>([]);
  summary = input('Chart');
  money = input(false);

  private canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  constructor() {
    effect(() => {
      const labels = this.labels();
      const datasets = this.datasets();
      if (this.chart) {
        this.chart.data.labels = labels;
        this.chart.data.datasets = this.styled(datasets);
        this.chart.update();
      }
    });
  }

  ngAfterViewInit(): void {
    const money = this.money();
    const round = this.type() === 'doughnut';
    this.chart = new Chart(this.canvas().nativeElement, {
      type: this.type(),
      data: { labels: this.labels(), datasets: this.styled(this.datasets()) },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { display: round || this.datasets().length > 1, position: 'bottom' } },
        scales: round
          ? {}
          : {
              x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } },
              y: { beginAtZero: true, ticks: { callback: (v) => (money ? `$${v}` : v) } }
            }
      }
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private styled(datasets: { label: string; data: number[] }[]) {
    const round = this.type() === 'doughnut';
    return datasets.map((d, i) => ({
      ...d,
      backgroundColor: round ? CHART_COLORS : CHART_COLORS[i % CHART_COLORS.length] + (this.type() === 'line' ? '22' : ''),
      borderColor: round ? '#fff' : CHART_COLORS[i % CHART_COLORS.length],
      borderWidth: 2,
      fill: this.type() === 'line',
      tension: 0.3,
      pointRadius: 0,
      borderRadius: this.type() === 'bar' ? 4 : 0
    }));
  }
}
