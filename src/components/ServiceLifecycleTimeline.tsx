import React from 'react';
import { Check, X } from 'lucide-react';
import { MaintenanceOrder, PartClaimRecord, IssueDiagnosisJob } from '../types';
import {
  getMaintenanceOrderTimeline,
  getPartClaimTimeline,
  getDiagnosisJobLifecycleTimeline,
  LifecycleStep,
  TimelineStepState,
} from '../utils/evServiceLogic';

type TimelineProps =
  | {
      type: 'maintenance_order';
      status: MaintenanceOrder['status'];
      variant?: 'compact' | 'full';
      showStepLabels?: boolean;
      onSelectStatus?: (status: MaintenanceOrder['status']) => void;
      className?: string;
    }
  | {
      type: 'part_claim';
      status: PartClaimRecord['status'];
      variant?: 'compact' | 'full';
      showStepLabels?: boolean;
      onSelectStatus?: (status: PartClaimRecord['status']) => void;
      className?: string;
    }
  | {
      type: 'issue_diagnosis';
      status: IssueDiagnosisJob['status'];
      variant?: 'compact' | 'full';
      showStepLabels?: boolean;
      onSelectStatus?: (status: IssueDiagnosisJob['status']) => void;
      className?: string;
    };

function getNodeVisualClasses(state: TimelineStepState, interactive: boolean): string {
  const hoverRing = interactive ? 'transition-transform hover:scale-105 cursor-pointer' : '';
  switch (state) {
    case 'completed':
      return `lifecycle-node-completed bg-emerald-500/20 border-emerald-500 text-emerald-300 ${hoverRing}`;
    case 'current':
      return `lifecycle-node-current bg-cyan-500/20 border-cyan-400 text-cyan-200 ring-4 ring-cyan-500/15 ${hoverRing}`;
    case 'terminal_error':
      return `lifecycle-node-error bg-rose-500/20 border-rose-500 text-rose-300 ring-4 ring-rose-500/15 ${hoverRing}`;
    case 'upcoming':
    default:
      return `lifecycle-node-upcoming bg-zinc-900 border-zinc-700 text-zinc-400 ${
        interactive ? 'hover:border-zinc-500 hover:text-zinc-200 cursor-pointer' : ''
      }`;
  }
}

function getConnectorClasses(leftState: TimelineStepState, rightState: TimelineStepState): string {
  if (rightState === 'terminal_error') {
    return 'lifecycle-line-error bg-rose-500/60';
  }
  if (leftState === 'completed' && (rightState === 'completed' || rightState === 'current')) {
    return 'lifecycle-line-completed bg-emerald-500/70';
  }
  return 'lifecycle-line-upcoming bg-zinc-800';
}

export const ServiceLifecycleTimeline: React.FC<TimelineProps> = (props) => {
  const { variant = 'compact', showStepLabels = false, className = '' } = props;

  const timeline =
    props.type === 'maintenance_order'
      ? getMaintenanceOrderTimeline(props.status)
      : props.type === 'part_claim'
      ? getPartClaimTimeline(props.status)
      : getDiagnosisJobLifecycleTimeline(props.status);

  const isInteractive = typeof props.onSelectStatus === 'function';
  const headingTitle =
    props.type === 'maintenance_order'
      ? 'ความคืบหน้าใบซ่อมบำรุง'
      : props.type === 'part_claim'
      ? 'ความคืบหน้าการเคลมอะไหล่'
      : 'ความคืบหน้างานตรวจเช็คแก้ไขปัญหา';

  const handleStepClick = (stepId: string) => {
    if (!props.onSelectStatus) return;
    if (props.type === 'maintenance_order') {
      props.onSelectStatus(stepId as MaintenanceOrder['status']);
    } else if (props.type === 'part_claim') {
      props.onSelectStatus(stepId as PartClaimRecord['status']);
    } else {
      props.onSelectStatus(stepId as IssueDiagnosisJob['status']);
    }
  };

  const handleTerminalToggle = () => {
    if (!props.onSelectStatus) return;
    if (props.type === 'maintenance_order') {
      props.onSelectStatus(props.status === 'cancelled' ? 'open' : 'cancelled');
    } else if (props.type === 'part_claim') {
      props.onSelectStatus(props.status === 'rejected' ? 'submitted' : 'rejected');
    }
  };

  if (variant === 'compact') {
    const statusTextClass = timeline.isTerminalError
      ? 'text-rose-400'
      : timeline.progressPercent === 100
      ? 'text-emerald-400'
      : 'text-cyan-400';

    return (
      <div
        className={`lifecycle-timeline space-y-1.5 ${className}`}
        aria-label={`${headingTitle}: ${timeline.currentStepLabel} (${timeline.summaryText})`}
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className={`font-medium truncate ${statusTextClass}`}>
            {timeline.currentStepLabel}
          </span>
          <span className="font-mono tabular-nums text-[10px] text-zinc-400 shrink-0">
            {timeline.summaryText}
          </span>
        </div>

        <div className="flex items-center w-full">
          {timeline.steps.map((step: LifecycleStep, idx: number) => {
            const nextStep = timeline.steps[idx + 1];
            return (
              <React.Fragment key={step.id}>
                <div className="flex flex-col items-center shrink-0">
                  <span
                    title={`${step.stepNumber}. ${step.label}`}
                    className={`w-4 h-4 rounded-full border flex items-center justify-center text-[9px] font-mono tabular-nums font-bold ${getNodeVisualClasses(
                      step.state,
                      false
                    )}`}
                  >
                    {step.state === 'completed' ? (
                      <Check className="w-2.5 h-2.5 stroke-[2.75]" />
                    ) : step.state === 'terminal_error' ? (
                      <X className="w-2.5 h-2.5 stroke-[2.75]" />
                    ) : step.state === 'current' ? (
                      <span className="w-1.5 h-1.5 rounded-full bg-current" />
                    ) : (
                      <span>{step.stepNumber}</span>
                    )}
                  </span>
                  {showStepLabels && (
                    <span
                      className={`mt-1 text-[10px] leading-none whitespace-nowrap ${
                        step.state === 'current'
                          ? 'text-cyan-300 font-semibold'
                          : step.state === 'completed'
                          ? 'text-emerald-400/90'
                          : step.state === 'terminal_error'
                          ? 'text-rose-400 font-semibold'
                          : 'text-zinc-500'
                      }`}
                    >
                      {step.shortLabel}
                    </span>
                  )}
                </div>
                {nextStep && (
                  <div
                    className={`h-0.5 flex-1 min-w-[10px] mx-1 rounded-full ${getConnectorClasses(
                      step.state,
                      nextStep.state
                    )} ${showStepLabels ? '-mt-3.5' : ''}`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    );
  }

  // Full variant (Modals, forms, preview toolbars)
  const summaryAccentClass = timeline.isTerminalError
    ? 'text-rose-400'
    : timeline.progressPercent === 100
    ? 'text-emerald-400'
    : 'text-cyan-400';

  return (
    <div
      className={`lifecycle-timeline p-3.5 rounded-xl bg-zinc-950/70 border border-zinc-800 space-y-3 ${className}`}
      aria-label={`${headingTitle}: ${timeline.currentStepLabel}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold text-zinc-200">{headingTitle}</span>
          <span className="text-zinc-600" aria-hidden="true">
            ·
          </span>
          <span className={`font-semibold truncate ${summaryAccentClass}`}>
            {timeline.currentStepLabel}
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="font-mono tabular-nums text-[11px] text-zinc-400">
            {timeline.isTerminalError ? `สถานะ: ${timeline.summaryText}` : `ขั้นตอน ${timeline.summaryText}`}
          </span>
          {isInteractive && props.type !== 'issue_diagnosis' && (
            <button
              type="button"
              onClick={handleTerminalToggle}
              className={`text-[11px] font-medium px-2.5 py-1 rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                timeline.isTerminalError
                  ? 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400 hover:bg-rose-500/20'
              }`}
            >
              {props.type === 'maintenance_order'
                ? timeline.isTerminalError
                  ? 'เปิดงานอีกครั้ง'
                  : 'ยกเลิกใบงาน'
                : timeline.isTerminalError
                ? 'ยื่นเรื่องเคลมใหม่'
                : 'ระบุไม่อนุมัติ'}
            </button>
          )}
        </div>
      </div>

      <div className="flex items-start w-full pt-0.5">
        {timeline.steps.map((step: LifecycleStep, idx: number) => {
          const nextStep = timeline.steps[idx + 1];
          const labelClass =
            step.state === 'current'
              ? 'text-cyan-300 font-semibold'
              : step.state === 'completed'
              ? 'text-emerald-400 font-medium'
              : step.state === 'terminal_error'
              ? 'text-rose-400 font-semibold'
              : 'text-zinc-500';

          const nodeInner =
            step.state === 'completed' ? (
              <Check className="w-3.5 h-3.5 stroke-[2.75]" />
            ) : step.state === 'terminal_error' ? (
              <X className="w-3.5 h-3.5 stroke-[2.75]" />
            ) : (
              <span>{step.stepNumber}</span>
            );

          return (
            <React.Fragment key={step.id}>
              <div className="flex flex-col items-center text-center min-w-[60px] max-w-[120px] shrink-0">
                {isInteractive ? (
                  <button
                    type="button"
                    onClick={() => handleStepClick(step.id)}
                    aria-current={step.state === 'current' ? 'step' : undefined}
                    aria-label={`ตั้งสถานะเป็น ${step.label}`}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-mono tabular-nums font-bold ${getNodeVisualClasses(
                      step.state,
                      true
                    )}`}
                  >
                    {nodeInner}
                  </button>
                ) : (
                  <div
                    aria-current={step.state === 'current' ? 'step' : undefined}
                    className={`w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-mono tabular-nums font-bold ${getNodeVisualClasses(
                      step.state,
                      false
                    )}`}
                  >
                    {nodeInner}
                  </div>
                )}

                {isInteractive ? (
                  <button
                    type="button"
                    onClick={() => handleStepClick(step.id)}
                    className={`mt-1.5 text-[11px] leading-tight cursor-pointer hover:underline ${labelClass}`}
                  >
                    {step.shortLabel}
                  </button>
                ) : (
                  <span className={`mt-1.5 text-[11px] leading-tight ${labelClass}`}>
                    {step.label}
                  </span>
                )}
              </div>

              {nextStep && (
                <div
                  className={`h-0.5 flex-1 min-w-[16px] mt-3.5 mx-1 rounded-full ${getConnectorClasses(
                    step.state,
                    nextStep.state
                  )}`}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};
