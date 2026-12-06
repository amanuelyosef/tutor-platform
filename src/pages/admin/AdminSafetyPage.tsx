import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  History,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
  Video,
} from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Select, type SelectOption } from '@/components/ui/Select';
import { SkeletonCard } from '@/components/ui/Skeleton';
import { Textarea } from '@/components/ui/Textarea';
import { Toggle } from '@/components/ui/Toggle';
import { POLICY_DEFAULTS } from '@/config/policyDefaults';
import { useAuth } from '@/context/AuthContext';
import { cn } from '@/lib/cn';
import { formatEatDateTime } from '@/lib/dateUtils';
import {
  auditService,
  configService,
  paymentProvider,
  safetyService,
  videoRoomProvider,
} from '@/services';
import type { ResolvedSafetyReport } from '@/services/interfaces/safetyService';
import { getAdminStudentLoginCounts } from '@/services/portalQueries';
import type { AuditLogEntry, SafetyReportStatus, SystemConfig } from '@/types/domain';
import type { UserRole } from '@/types/rbac';

type AdminSafetyTab = 'queue' | 'policies' | 'audit';
type AuditTargetFilter = 'ALL' | AuditLogEntry['targetType'];

const SAFETY_STATUS_OPTIONS: SelectOption[] = [
  { value: 'UNDER_REVIEW', label: 'UNDER_REVIEW — Investigating' },
  { value: 'RESOLVED', label: 'RESOLVED — Audit Complete' },
];

const AUDIT_FILTERS: AuditTargetFilter[] = [
  'ALL',
  'TUTOR',
  'BOOKING',
  'FEEDBACK',
  'SAFETY',
  'CONFIG',
  'PAYMENT',
];

const ROLE_BADGE_VARIANT: Record<UserRole, 'parent' | 'tutor' | 'student' | 'admin'> = {
  PARENT: 'parent',
  TUTOR: 'tutor',
  STUDENT: 'student',
  ADMIN: 'admin',
};

function parseTabParam(raw: string | null): AdminSafetyTab {
  if (raw === 'policies' || raw === 'audit') {
    return raw;
  }
  return 'queue';
}

export function AdminSafetyPage() {
  const { user, dataVersion, bumpDataVersion } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeTab = parseTabParam(searchParams.get('tab'));

  const [loading, setLoading] = useState(true);
  const [safetyReports, setSafetyReports] = useState<ResolvedSafetyReport[]>([]);
  const [supervisedStudentCount, setSupervisedStudentCount] = useState(0);
  const [totalStudentCount, setTotalStudentCount] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [auditFilter, setAuditFilter] = useState<AuditTargetFilter>('ALL');

  // Policy Gate Draft State (PO-01, PO-02, PO-06)
  const [sysConfig, setSysConfig] = useState<SystemConfig | null>(null);
  const [allowIndependentStudentLogin, setAllowIndependentStudentLogin] = useState<boolean>(
    POLICY_DEFAULTS.allowIndependentStudentLogin,
  );
  const [allowTrialLessons, setAllowTrialLessons] = useState<boolean>(
    POLICY_DEFAULTS.allowTrialLessons,
  );
  const [dataRetentionDays, setDataRetentionDays] = useState<string>(
    String(POLICY_DEFAULTS.dataRetentionDays),
  );
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Safety Report Review Modal
  const [reviewTarget, setReviewTarget] = useState<ResolvedSafetyReport | null>(null);
  const [nextStatus, setNextStatus] = useState<SafetyReportStatus>('RESOLVED');
  const [resolutionNote, setResolutionNote] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);

  const [banner, setBanner] = useState<{ variant: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const loadGovernance = useCallback(async () => {
    setLoading(true);
    try {
      const [reports, config, logs, studentCounts] = await Promise.all([
        safetyService.getAllReportsForAdmin(),
        configService.getSystemConfig(),
        auditService.getAuditLogsForAdmin(),
        getAdminStudentLoginCounts(),
      ]);
      const totalStudents = studentCounts.totalStudents;
      const supervisedStudents = studentCounts.supervisedStudents;

      setSafetyReports(reports);
      setSysConfig(config);
      setAllowIndependentStudentLogin(config.allowIndependentStudentLogin);
      setAllowTrialLessons(config.allowTrialLessons);
      setDataRetentionDays(
        String(config.dataRetentionDays ?? POLICY_DEFAULTS.dataRetentionDays),
      );
      setAuditLogs(logs);
      setTotalStudentCount(totalStudents);
      setSupervisedStudentCount(supervisedStudents);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGovernance();
  }, [loadGovernance, dataVersion]);

  function setTab(nextTab: AdminSafetyTab) {
    setSearchParams({ tab: nextTab }, { replace: true });
  }

  const metrics = useMemo(() => {
    const openPriority = safetyReports.filter((r) => r.report.status !== 'RESOLVED').length;
    const resolved = safetyReports.filter((r) => r.report.status === 'RESOLVED').length;
    return { openPriority, resolved };
  }, [safetyReports]);

  const filteredAuditLogs = useMemo(() => {
    if (auditFilter === 'ALL') return auditLogs;
    return auditLogs.filter((entry) => entry.targetType === auditFilter);
  }, [auditLogs, auditFilter]);

  function openSafetyModal(item: ResolvedSafetyReport) {
    setReviewTarget(item);
    setNextStatus(item.report.status === 'OPEN' ? 'UNDER_REVIEW' : 'RESOLVED');
    setResolutionNote(item.report.adminResolutionNote ?? '');
    setReviewError(null);
  }

  async function handleSubmitSafetyDecision(e: FormEvent) {
    e.preventDefault();
    if (!user || !reviewTarget) return;
    setReviewError(null);
    setSavingReview(true);
    try {
      await safetyService.updateReportStatus(
        reviewTarget.report.id,
        user.id,
        nextStatus,
        resolutionNote,
      );
      setReviewTarget(null);
      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: `Safety report updated to ${nextStatus.replace(/_/g, ' ')} and recorded in Audit Log.`,
      });
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Unable to update safety report.');
    } finally {
      setSavingReview(false);
    }
  }

  async function handleSavePolicyGates(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    setBanner(null);

    const parsedRetention = Number.parseInt(dataRetentionDays, 10);
    if (!Number.isInteger(parsedRetention) || parsedRetention < 90 || parsedRetention > 3650) {
      setBanner({
        variant: 'danger',
        text: 'PO-06 Data Retention Period must be an integer between 90 and 3,650 days.',
      });
      return;
    }

    setSavingPolicy(true);
    try {
      await configService.updateSystemConfig({
        allowIndependentStudentLogin,
        allowTrialLessons,
        dataRetentionDays: parsedRetention,
      });

      await auditService.appendAuditLog({
        actorUserId: user.id,
        actorRole: user.role,
        actorName: user.fullName,
        action: 'CONFIG_UPDATED',
        targetType: 'CONFIG',
        targetId: 'system_config',
        summary: `Updated PO Policy Gates: allowIndependentStudentLogin=${allowIndependentStudentLogin}, allowTrialLessons=${allowTrialLessons}, dataRetentionDays=${parsedRetention}.`,
      });

      bumpDataVersion();
      setBanner({
        variant: 'success',
        text: `Policy gates saved (retention: ${parsedRetention} days, trial lessons: ${allowTrialLessons ? 'enabled' : 'disabled'}) and logged as CONFIG_UPDATED.`,
      });
    } catch (err) {
      setBanner({
        variant: 'danger',
        text: err instanceof Error ? err.message : 'Failed to persist policy settings.',
      });
    } finally {
      setSavingPolicy(false);
    }
  }

  if (!user) return null;

  const tabs: Array<{ key: AdminSafetyTab; label: string; count?: number; alert?: boolean }> = [
    {
      key: 'queue',
      label: 'Child Safeguarding Queue',
      count: safetyReports.length,
      alert: metrics.openPriority > 0,
    },
    { key: 'policies', label: 'Product-Owner Policy Gates (PO-01 – PO-06)' },
    { key: 'audit', label: 'Platform Audit Log', count: auditLogs.length },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-text-primary">
              Child Safeguarding, Policy Gates &amp; Audit Logs
            </h2>
            <Badge variant="admin" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
              SRS Sec 4.2 • PO-01–06
            </Badge>
          </div>
          <p className="text-sm text-text-secondary">
            Triage child-safety conduct reports, manage live Product-Owner policy switches, and
            inspect the immutable governance audit trail.
          </p>
        </div>
      </div>

      {banner && (
        <Alert
          variant={banner.variant}
          action={
            <Button variant="ghost" size="sm" onClick={() => setBanner(null)}>
              Dismiss
            </Button>
          }
        >
          {banner.text}
        </Alert>
      )}

      {/* 3 Governance Tabs */}
      <div
        className="flex items-center gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Admin safeguarding and governance tabs"
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setTab(tab.key)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer',
                selected
                  ? 'bg-brand-700 border-brand-700 text-white'
                  : tab.alert
                    ? 'bg-red-50 border-red-200 text-red-900 hover:bg-red-100/70'
                    : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
              )}
            >
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[11px] font-bold',
                    selected
                      ? 'bg-white/20 text-white'
                      : tab.alert
                        ? 'bg-status-danger text-white'
                        : 'bg-slate-100 text-text-primary',
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : (
        <>
          {/* TAB 1: Child Safeguarding Queue */}
          {activeTab === 'queue' && (
            <div className="space-y-5">
              {/* Live Safeguarding Metrics */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className={cn(metrics.openPriority > 0 && 'border-red-300 bg-red-50/70')}>
                  <div className="flex items-center justify-between">
                    <p
                      className={cn(
                        'text-xs font-semibold uppercase tracking-wider',
                        metrics.openPriority > 0 ? 'text-status-danger' : 'text-text-secondary',
                      )}
                    >
                      Open Priority Reports
                    </p>
                    <ShieldAlert
                      className={cn(
                        'h-4 w-4',
                        metrics.openPriority > 0 ? 'text-status-danger' : 'text-status-verified',
                      )}
                    />
                  </div>
                  <p
                    className={cn(
                      'font-display text-3xl font-extrabold mt-2',
                      metrics.openPriority > 0 ? 'text-status-danger' : 'text-text-primary',
                    )}
                  >
                    {metrics.openPriority}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    {metrics.openPriority > 0
                      ? 'Immediate safeguarding review required'
                      : 'No open incidents'}
                  </p>
                </Card>

                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                      Resolved Reports
                    </p>
                    <CheckCircle2 className="h-4 w-4 text-status-verified" />
                  </div>
                  <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
                    {metrics.resolved}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    Documented with admin resolution notes
                  </p>
                </Card>

                <Card>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                      Parent-Supervised Students
                    </p>
                    <Users className="h-4 w-4 text-brand-700" />
                  </div>
                  <p className="font-display text-3xl font-extrabold text-text-primary mt-2">
                    {supervisedStudentCount} / {totalStudentCount}
                  </p>
                  <p className="text-xs text-text-secondary mt-1">
                    Active student logins with Parent CC enforced
                  </p>
                </Card>
              </div>

              {/* Embedded Safety Report Review List */}
              {safetyReports.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="Zero safety or conduct reports filed"
                  description="When parents, tutors, or students submit a safeguarding report, it routes here immediately with high-priority visibility."
                />
              ) : (
                <div className="space-y-4">
                  {safetyReports.map((item) => {
                    const { report, reporterName, studentName, parentName, tutorName } = item;
                    return (
                      <Card
                        key={report.id}
                        className={cn(
                          report.status !== 'RESOLVED' && 'border-red-200 bg-red-50/30',
                        )}
                      >
                        <CardContent className="space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <Badge
                                  variant={report.severity === 'HIGH' ? 'danger' : 'pending'}
                                  icon={<AlertTriangle className="h-3 w-3" />}
                                >
                                  {report.severity}
                                </Badge>
                                <Badge variant="neutral">
                                  {report.category.replace(/_/g, ' ')}
                                </Badge>
                                <Badge
                                  variant={
                                    report.status === 'RESOLVED'
                                      ? 'verified'
                                      : report.status === 'UNDER_REVIEW'
                                        ? 'pending'
                                        : 'danger'
                                  }
                                >
                                  {report.status}
                                </Badge>
                              </div>

                              <p className="text-xs text-text-secondary">
                                Reported by{' '}
                                <strong className="text-text-primary">{reporterName}</strong> (
                                {report.reportedByRole}) on {formatEatDateTime(report.createdAt)}
                              </p>
                              <p className="text-xs text-text-secondary">
                                Engagement: Student{' '}
                                <strong className="text-text-primary">{studentName}</strong> •
                                Parent <strong className="text-text-primary">{parentName}</strong> •
                                Tutor <strong className="text-text-primary">{tutorName}</strong>
                              </p>
                            </div>

                            <Button
                              size="sm"
                              variant={report.status === 'RESOLVED' ? 'outline' : 'primary'}
                              onClick={() => openSafetyModal(item)}
                              className="shrink-0"
                            >
                              {report.status === 'RESOLVED' ? 'Update Note' : 'Review & Resolve'}
                            </Button>
                          </div>

                          <div className="rounded-xl border border-border-subtle bg-surface-card p-3.5 text-sm text-text-primary leading-relaxed">
                            {report.description}
                          </div>

                          {report.adminResolutionNote && (
                            <Alert variant="success" title="Admin Resolution Note">
                              {report.adminResolutionNote}
                              {report.resolvedAt && (
                                <span className="block text-xs mt-1 opacity-80">
                                  Resolved {formatEatDateTime(report.resolvedAt)}
                                </span>
                              )}
                            </Alert>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Product-Owner Policy Gates (PO-01 – PO-06) */}
          {activeTab === 'policies' && (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                      <Sliders className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <CardTitle>Configurable Policy Gates (PO-01, PO-02, PO-06)</CardTitle>
                      <CardDescription>
                        Changes persist in <code>SystemConfig</code> and append a{' '}
                        <code>CONFIG_UPDATED</code> entry to the Platform Audit Log.
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent>
                  <form onSubmit={handleSavePolicyGates} className="space-y-4">
                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-2">
                      <Badge variant="brand">PO-01</Badge>
                      <Toggle
                        checked={allowIndependentStudentLogin}
                        onChange={setAllowIndependentStudentLogin}
                        label="Allow Independent Student Logins (Grades 9–12 / IGCSE+)"
                        description="Enables supervised student accounts (nullable students.userId) with mandatory Parent CC visibility."
                      />
                    </div>

                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-2">
                      <Badge variant="brand">PO-02</Badge>
                      <Toggle
                        checked={allowTrialLessons}
                        onChange={setAllowTrialLessons}
                        label="Allow Trial Lesson Requests"
                        description="Permits parents to mark initial tutor booking requests as single-session trial evaluations."
                      />
                    </div>

                    <div className="rounded-xl border border-border-subtle bg-surface-canvas p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="brand">PO-06</Badge>
                        <Badge variant="verified" icon={<ShieldCheck className="h-3 w-3" />}>
                          Soft-Delete Policy Active
                        </Badge>
                      </div>
                      <Input
                        label="Data Retention Period (Days)"
                        type="number"
                        min={90}
                        max={3650}
                        value={dataRetentionDays}
                        onChange={(e) => setDataRetentionDays(e.target.value)}
                        helperText="Child-protection audit records, lesson logs, and safeguarding reports are retained via soft-delete for at least this window (default 1,095 days / 3 years)."
                        required
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                      <Button
                        type="submit"
                        isLoading={savingPolicy}
                        leftIcon={<Save className="h-4 w-4" />}
                      >
                        Save Policy Gates
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>

              {/* Read-Only Adapter Status Cards for PO-03, PO-04, PO-05 */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2 w-full">
                      <Badge variant="brand">PO-03</Badge>
                      <Badge variant="verified">Active</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div>
                      <h4 className="font-display font-bold text-sm text-text-primary">
                        Bayesian Ranking &amp; Review Gate
                      </h4>
                      <p className="text-xs text-text-secondary mt-1 leading-relaxed">
                        Minimum completed lessons before verified parent feedback unlocks:{' '}
                        <strong className="text-text-primary">
                          {sysConfig?.minLessonsForReview ?? POLICY_DEFAULTS.minLessonsForReview}
                        </strong>
                        .
                      </p>
                    </div>
                    <Link to="/admin/ranking" className="inline-block">
                      <Button
                        variant="outline"
                        size="sm"
                        rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                      >
                        Configure Weights
                      </Button>
                    </Link>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2 w-full">
                      <Badge variant="brand">PO-04</Badge>
                      <Badge variant="info" icon={<CreditCard className="h-3 w-3" />}>
                        {paymentProvider.mode}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <h4 className="font-display font-bold text-sm text-text-primary">
                      Payment Settlement Adapter
                    </h4>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      Offline manual ETB confirmation active in MVP. Telebirr &amp; Chapa adapter
                      interfaces ready for Phase 2 gateway activation.
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2 w-full">
                      <Badge variant="brand">PO-05</Badge>
                      <Badge variant="info" icon={<Video className="h-3 w-3" />}>
                        {videoRoomProvider.mode}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <h4 className="font-display font-bold text-sm text-text-primary">
                      Online Classroom Adapter
                    </h4>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      External Zoom / Google Meet / Jitsi URLs active in MVP. Embedded WebRTC
                      whiteboard classroom ready for Post-MVP swap.
                    </p>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* TAB 3: Platform Audit Log */}
          {activeTab === 'audit' && (
            <div className="space-y-4">
              {/* Target Type Filter Chips */}
              <div className="flex flex-wrap items-center gap-2">
                {AUDIT_FILTERS.map((filterKey) => {
                  const selected = auditFilter === filterKey;
                  const count =
                    filterKey === 'ALL'
                      ? auditLogs.length
                      : auditLogs.filter((l) => l.targetType === filterKey).length;
                  return (
                    <button
                      key={filterKey}
                      type="button"
                      onClick={() => setAuditFilter(filterKey)}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                        selected
                          ? 'bg-brand-700 border-brand-700 text-white'
                          : 'bg-surface-card border-border-subtle text-text-secondary hover:text-text-primary hover:bg-surface-canvas',
                      )}
                    >
                      <span>{filterKey}</span>
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0 text-[10px] font-bold',
                          selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-text-primary',
                        )}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredAuditLogs.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No audit log entries match this filter"
                  description="Governance actions across tutor verification, safety reports, payments, and PO policy gates appear chronologically here."
                />
              ) : (
                <div className="space-y-3">
                  {filteredAuditLogs.map((entry) => (
                    <Card key={entry.id} padding="sm">
                      <CardContent className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold text-text-primary">
                              {entry.actorName}
                            </span>
                            <Badge variant={ROLE_BADGE_VARIANT[entry.actorRole]}>
                              {entry.actorRole}
                            </Badge>
                            <Badge variant="brand">{entry.action}</Badge>
                            <Badge variant="neutral">{entry.targetType}</Badge>
                          </div>
                          <p className="text-sm text-text-primary leading-relaxed">
                            {entry.summary}
                          </p>
                          <p className="text-[11px] text-text-secondary">
                            Target ID: <code>{entry.targetId}</code>
                          </p>
                        </div>

                        <span className="text-xs text-text-secondary whitespace-nowrap shrink-0">
                          {formatEatDateTime(entry.createdAt)}
                        </span>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Safety Report Review & Update Modal */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => {
          if (!savingReview) setReviewTarget(null);
        }}
        size="md"
        title="Review & Update Safety Report"
        description={
          reviewTarget
            ? `${reviewTarget.report.category.replace(/_/g, ' ')} • ${reviewTarget.report.severity}`
            : undefined
        }
        footer={
          <>
            <Button
              variant="outline"
              disabled={savingReview}
              onClick={() => setReviewTarget(null)}
            >
              Cancel
            </Button>
            <Button type="submit" form="admin-safety-modal-form" isLoading={savingReview}>
              Save Safety Decision
            </Button>
          </>
        }
      >
        <form id="admin-safety-modal-form" onSubmit={handleSubmitSafetyDecision} className="space-y-4">
          {reviewError && <Alert variant="danger">{reviewError}</Alert>}

          {reviewTarget && (
            <div className="rounded-xl border border-border-subtle bg-surface-canvas p-3 text-xs text-text-secondary leading-relaxed">
              <strong className="text-text-primary">Submitted Report:</strong>{' '}
              {reviewTarget.report.description}
            </div>
          )}

          <Select
            label="Update Report Status"
            value={nextStatus}
            onChange={(e) => setNextStatus(e.target.value as SafetyReportStatus)}
            options={SAFETY_STATUS_OPTIONS}
            required
          />

          <Textarea
            label="Admin Resolution / Audit Note"
            placeholder="Record findings, actions taken, or outreach notes (required to resolve)..."
            value={resolutionNote}
            onChange={(e) => setResolutionNote(e.target.value)}
            rows={4}
            required={nextStatus === 'RESOLVED'}
          />
        </form>
      </Modal>
    </div>
  );
}
