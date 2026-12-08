import { useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, X } from 'lucide-react';
import type { TourStep } from './onboardingData.ts';

interface GuidedTourProps {
  open: boolean;
  steps: TourStep[];
  currentStepIndex: number;
  onStepChange: (index: number) => void;
  onSkip: () => void;
  onFinish: () => void;
}

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function GuidedTour({
  open,
  steps,
  currentStepIndex,
  onStepChange,
  onSkip,
  onFinish,
}: GuidedTourProps) {
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const step = steps[currentStepIndex];
  const isFirst = currentStepIndex === 0;
  const isLast = currentStepIndex === steps.length - 1;

  useEffect(() => {
    if (!open || !step) return;

    let rafId = 0;
    let attempts = 0;

    function measure() {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (!el) {
        if (attempts < 20) {
          attempts += 1;
          rafId = window.requestAnimationFrame(measure);
        } else {
          setTargetRect(null);
        }
        return;
      }

      const rect = el.getBoundingClientRect();
      setTargetRect({
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      });
    }

    const scrollTimer = window.setTimeout(() => {
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      measure();
    }, 90);

    const handleUpdate = () => measure();
    window.addEventListener('resize', handleUpdate);
    window.addEventListener('scroll', handleUpdate, true);

    return () => {
      window.clearTimeout(scrollTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleUpdate);
      window.removeEventListener('scroll', handleUpdate, true);
    };
  }, [open, step]);

  useLayoutEffect(() => {
    if (!open || !step) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(step.targetSelector) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        setTargetRect({
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
        });
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [open, step]);

  if (!open || !step) return null;

  const progressPct = Math.round(((currentStepIndex + 1) / steps.length) * 100);
  const pad = 8;

  const isMobile = viewport.w < 640;
  let cardStyle: Record<string, string | number> = {};

  if (isMobile || !targetRect) {
    cardStyle = {
      left: '50%',
      bottom: 16,
      transform: 'translateX(-50%)',
      width: 'min(92vw, 400px)',
    };
  } else {
    const cardW = 380;
    const estH = 305;
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    let topPos = targetRect.top + targetRect.height + 16;
    if (spaceBelow < estH && spaceAbove > estH) {
      topPos = targetRect.top - estH - 16;
    } else if (spaceBelow < estH) {
      topPos = Math.max(16, viewport.h - estH - 16);
    }

    const leftPos = Math.min(
      Math.max(16, targetRect.left),
      Math.max(16, viewport.w - cardW - 16)
    );

    cardStyle = {
      top: Math.max(16, topPos),
      left: leftPos,
      width: cardW,
    };
  }

  return (
    <div className="fixed inset-0 z-50 pointer-events-none" aria-live="polite">
      {/* Spotlight Cutout Frame */}
      {targetRect ? (
        <div
          className="fixed rounded-2xl pointer-events-none transition-all duration-200"
          style={{
            top: Math.max(4, targetRect.top - pad),
            left: Math.max(4, targetRect.left - pad),
            width: Math.min(viewport.w - 8, targetRect.width + pad * 2),
            height: Math.min(viewport.h - 8, targetRect.height + pad * 2),
            boxShadow: '0 0 0 9999px rgba(36, 52, 45, 0.58), 0 0 0 3px #B8CDBB',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[#24342D]/60 pointer-events-auto" />
      )}

      {/* Interactive Tutorial Card */}
      <div
        className="fixed pointer-events-auto bg-white border border-[#B8CDBB] rounded-2xl shadow-2xl shadow-[#25352E]/35 overflow-hidden tf-enter"
        style={cardStyle}
        role="dialog"
        aria-modal="true"
        aria-label={`Guided tour ${currentStepIndex + 1} of ${steps.length}`}
      >
        <div className="h-1.5 bg-[#E8F0E8] w-full">
          <div
            className="h-full bg-gradient-to-r from-[#34483F] via-[#4E7D96] to-[#B8CDBB] transition-all duration-200"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#34483F]">
                <Compass className="w-3.5 h-3.5 text-[#4E7D96] shrink-0" />
                <span>
                  Step {currentStepIndex + 1} of {steps.length} · {step.moduleLabel}
                </span>
              </div>
              <h3 className="text-base font-bold text-[#34483F] mt-1">{step.title}</h3>
            </div>
            <button
              type="button"
              onClick={onSkip}
              aria-label="Skip guided tour"
              className="p-1.5 text-[#556B60] hover:text-[#34483F] hover:bg-[#E8F0E8] rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5 text-xs leading-relaxed text-[#556B60]">
            <div>
              <span className="font-semibold text-[#34483F]">What it does: </span>
              <span>{step.whatItDoes}</span>
            </div>
            <div className="p-3 rounded-xl bg-[#DFECF3]/70 border border-[#B8CDBB]/70 text-[#34483F]">
              <span className="font-semibold text-[#25352E]">How to use it: </span>
              <span>{step.howToUse}</span>
            </div>
          </div>

          <div className="pt-2 border-t border-[#E8F0E8] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onSkip}
              className="px-2.5 py-1.5 text-xs font-medium text-[#556B60] hover:text-[#34483F] cursor-pointer whitespace-nowrap"
            >
              Skip Tour
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isFirst}
                onClick={() => onStepChange(currentStepIndex - 1)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#34483F] bg-[#E8F0E8] hover:bg-[#B8CDBB]/55 disabled:opacity-40 disabled:cursor-not-allowed rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>

              {isLast ? (
                <button
                  type="button"
                  onClick={onFinish}
                  className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Finish Tour</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onStepChange(currentStepIndex + 1)}
                  className="inline-flex items-center gap-1 px-4 py-1.5 text-xs font-semibold text-white bg-[#34483F] hover:bg-[#25352E] rounded-xl shadow-xs transition-all cursor-pointer whitespace-nowrap"
                >
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
