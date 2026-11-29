import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarCheck2, TrendingUp } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { cn } from '@/lib/cn';
import type { StudentAnalyticsSummary } from '@/services/interfaces/progressService';

export interface ProgressChartsPanelProps {
  summary: StudentAnalyticsSummary;
  subjectMap?: Map<string, { name: string }>;
  studentFriendly?: boolean;
}

type TrendMetric = 'assessment' | 'mastery';

interface ChartPoint {
  label: string;
  periodEnd: string;
  masteryScore: number;
  assessmentPercent: number | null;
  topicsCovered: string;
  subjectName: string;
  isBaseline: boolean;
}

const ATTENDANCE_COLORS = {
  completed: '#059669',
  scheduled: '#0F4C5C',
  cancelled: '#D97706',
  noShow: '#DC2626',
} as const;

function formatShortPeriodLabel(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00+03:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Addis_Ababa',
    month: 'short',
    day: 'numeric',
  }).format(parsed);
}

export function ProgressChartsPanel({
  summary,
  subjectMap,
  studentFriendly = false,
}: ProgressChartsPanelProps) {
  const hasAnyAssessment = summary.reports.some(
    (item) => typeof item.report.assessmentPercent === 'number',
  );
  const [metric, setMetric] = useState<TrendMetric>(hasAnyAssessment ? 'assessment' : 'mastery');

  const chartData = useMemo<ChartPoint[]>(() => {
    return summary.reports.map((item, idx) => ({
      label: item.report.isBaseline
        ? `${formatShortPeriodLabel(item.report.periodEnd)} (Base)`
        : formatShortPeriodLabel(item.report.periodEnd) || `Rpt ${idx + 1}`,
      periodEnd: item.report.periodEnd,
      masteryScore: item.report.masteryScore,
      assessmentPercent: item.report.assessmentPercent ?? null,
      topicsCovered: item.report.topicsCovered,
      subjectName: subjectMap?.get(item.subjectId)?.name ?? 'Subject',
      isBaseline: item.report.isBaseline,
    }));
  }, [summary.reports, subjectMap]);

  const activeMetric: TrendMetric =
    metric === 'assessment' && !hasAnyAssessment ? 'mastery' : metric;

  const filteredTrendData = useMemo(() => {
    if (activeMetric === 'mastery') return chartData;
    return chartData.filter((pt) => pt.assessmentPercent !== null);
  }, [chartData, activeMetric]);

  const baselineValue =
    activeMetric === 'assessment' ? summary.baselineAssessment : summary.baselineMastery;

  const attendancePieData = useMemo(
    () =>
      [
        {
          key: 'completed',
          name: 'Completed',
          value: summary.attendanceCounts.completed,
          color: ATTENDANCE_COLORS.completed,
        },
        {
          key: 'scheduled',
          name: 'Scheduled',
          value: summary.attendanceCounts.scheduled,
          color: ATTENDANCE_COLORS.scheduled,
        },
        {
          key: 'cancelled',
          name: 'Cancelled',
          value: summary.attendanceCounts.cancelled,
          color: ATTENDANCE_COLORS.cancelled,
        },
        {
          key: 'noShow',
          name: 'No-Show',
          value: summary.attendanceCounts.noShow,
          color: ATTENDANCE_COLORS.noShow,
        },
      ].filter((seg) => seg.value > 0),
    [summary.attendanceCounts],
  );

  const totalAttendanceLessons =
    summary.attendanceCounts.completed +
    summary.attendanceCounts.scheduled +
    summary.attendanceCounts.cancelled +
    summary.attendanceCounts.noShow;

  const finishedDenom =
    summary.attendanceCounts.completed +
    summary.attendanceCounts.cancelled +
    summary.attendanceCounts.noShow;

  const completionPct =
    finishedDenom > 0
      ? Math.round((summary.attendanceCounts.completed / finishedDenom) * 100)
      : summary.attendanceCounts.completed > 0
        ? 100
        : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Chart 1: Academic Mastery & Assessment Trend */}
      <Card className="lg:col-span-8 min-w-0">
        <CardHeader className="flex-col sm:flex-row sm:items-center">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-brand-700 shrink-0" aria-hidden="true" />
              <span>
                {studentFriendly ? 'My Growth Over Time' : 'Academic Mastery & Assessment Trend'}
              </span>
            </CardTitle>
            <CardDescription>
              {studentFriendly
                ? 'Your progress compared against your starting baseline report'
                : 'Chronological growth compared against initial diagnostic baseline (FR-031 / FR-044)'}
            </CardDescription>
          </div>

          <div
            className="inline-flex rounded-xl border border-border-subtle bg-surface-canvas p-1 shrink-0"
            role="group"
            aria-label="Chart metric selector"
          >
            <button
              type="button"
              disabled={!hasAnyAssessment}
              onClick={() => setMetric('assessment')}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
                activeMetric === 'assessment'
                  ? 'bg-brand-700 text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              Assessment %
            </button>
            <button
              type="button"
              onClick={() => setMetric('mastery')}
              className={cn(
                'rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer',
                activeMetric === 'mastery'
                  ? 'bg-brand-700 text-white shadow-xs'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              Mastery (1–5)
            </button>
          </div>
        </CardHeader>

        <CardContent>
          {filteredTrendData.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-subtle bg-surface-canvas p-6 text-center text-sm text-text-secondary">
              No progress reports logged yet. Trend charts will appear as soon as your tutor submits
              the first baseline report.
            </div>
          ) : filteredTrendData.length < 2 ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-accent-100/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="pending">Baseline Recorded</Badge>
                    <span className="text-xs font-medium text-text-secondary">
                      {filteredTrendData[0].subjectName} • {filteredTrendData[0].periodEnd}
                    </span>
                  </div>
                  <p className="font-semibold text-sm text-text-primary mt-1.5">
                    {filteredTrendData[0].topicsCovered}
                  </p>
                </div>
                <div className="shrink-0 text-left sm:text-right">
                  <p className="text-xs text-text-secondary">Starting Baseline</p>
                  <p className="font-display text-2xl font-extrabold text-brand-900">
                    {activeMetric === 'assessment'
                      ? `${filteredTrendData[0].assessmentPercent ?? 0}%`
                      : `${filteredTrendData[0].masteryScore} / 5`}
                  </p>
                </div>
              </div>
              <p className="text-xs text-text-secondary">
                Time-series trend lines plot automatically once a 2nd follow-up progress report is
                submitted against this baseline.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="h-[240px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={filteredTrendData}
                    margin={{ top: 12, right: 16, left: -12, bottom: 4 }}
                  >
                    <defs>
                      <linearGradient id="brightpathTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0F4C5C" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#0F4C5C" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={activeMetric === 'assessment' ? [0, 100] : [1, 5]}
                      ticks={activeMetric === 'assessment' ? [0, 25, 50, 75, 100] : [1, 2, 3, 4, 5]}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (activeMetric === 'assessment' ? `${v}%` : `${v}`)}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) return null;
                        const point = payload[0].payload as ChartPoint;
                        return (
                          <div className="rounded-xl border border-border-subtle bg-surface-card p-3 shadow-lg text-xs max-w-[240px]">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="font-bold text-text-primary">{point.subjectName}</span>
                              {point.isBaseline && <Badge variant="pending">Baseline</Badge>}
                            </div>
                            <p className="text-text-secondary mb-1.5 line-clamp-2">
                              {point.topicsCovered}
                            </p>
                            <div className="flex items-center justify-between gap-3 pt-1 border-t border-border-subtle">
                              <span className="font-semibold text-brand-700">
                                Mastery: {point.masteryScore}/5
                              </span>
                              {point.assessmentPercent !== null && (
                                <span className="font-semibold text-status-verified">
                                  Assessment: {point.assessmentPercent}%
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      }}
                    />
                    {baselineValue !== null && (
                      <ReferenceLine
                        y={baselineValue}
                        stroke="#D97706"
                        strokeDasharray="5 5"
                        strokeWidth={1.75}
                        label={{
                          value: `Baseline (${activeMetric === 'assessment' ? `${baselineValue}%` : `${baselineValue}/5`})`,
                          position: 'insideTopRight',
                          fill: '#B45309',
                          fontSize: 11,
                          fontWeight: 600,
                        }}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey={activeMetric === 'assessment' ? 'assessmentPercent' : 'masteryScore'}
                      stroke="#0F4C5C"
                      strokeWidth={2.5}
                      fill="url(#brightpathTrendFill)"
                      dot={{ r: 4, fill: '#0F4C5C', stroke: '#FFFFFF', strokeWidth: 2 }}
                      activeDot={{ r: 6, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-[11px] text-text-secondary pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand-700" />
                  <span>
                    {activeMetric === 'assessment' ? 'Assessment Score (%)' : 'Mastery Rubric (1–5)'}
                  </span>
                </span>
                {baselineValue !== null && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-4 border-t-2 border-dashed border-accent-500" />
                    <span>
                      Diagnostic Baseline (
                      {activeMetric === 'assessment' ? `${baselineValue}%` : `${baselineValue}/5`})
                    </span>
                  </span>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Chart 2: Attendance & Lesson Completion Donut Ring */}
      <Card className="lg:col-span-4 min-w-0">
        <CardHeader>
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck2 className="h-5 w-5 text-status-verified shrink-0" aria-hidden="true" />
              <span>Attendance &amp; Lessons</span>
            </CardTitle>
            <CardDescription>Verified session status breakdown</CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          {totalAttendanceLessons === 0 ? (
            <div className="rounded-xl border border-dashed border-border-subtle bg-surface-canvas p-6 text-center text-xs text-text-secondary">
              No scheduled or completed lessons recorded yet.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative h-[185px] w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={attendancePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={76}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {attendancePieData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val, name) => [`${val} lessons`, String(name)]}
                      contentStyle={{
                        borderRadius: '0.75rem',
                        borderColor: '#E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-extrabold text-text-primary leading-none">
                    {completionPct}%
                  </span>
                  <span className="text-[11px] font-medium text-text-secondary mt-1">
                    Completion
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="rounded-lg border border-border-subtle bg-surface-canvas px-2.5 py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full bg-status-verified shrink-0" />
                    Completed
                  </span>
                  <span className="font-bold text-text-primary tabular-nums">
                    {summary.attendanceCounts.completed}
                  </span>
                </div>
                <div className="rounded-lg border border-border-subtle bg-surface-canvas px-2.5 py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full bg-brand-700 shrink-0" />
                    Scheduled
                  </span>
                  <span className="font-bold text-text-primary tabular-nums">
                    {summary.attendanceCounts.scheduled}
                  </span>
                </div>
                <div className="rounded-lg border border-border-subtle bg-surface-canvas px-2.5 py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full bg-accent-500 shrink-0" />
                    Cancelled
                  </span>
                  <span className="font-bold text-text-primary tabular-nums">
                    {summary.attendanceCounts.cancelled}
                  </span>
                </div>
                <div className="rounded-lg border border-border-subtle bg-surface-canvas px-2.5 py-2 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <span className="h-2.5 w-2.5 rounded-full bg-status-danger shrink-0" />
                    No-Show
                  </span>
                  <span className="font-bold text-text-primary tabular-nums">
                    {summary.attendanceCounts.noShow}
                  </span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default ProgressChartsPanel;
