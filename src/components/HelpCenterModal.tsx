import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Compass,
  HelpCircle,
  Layers,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { FAQ_ITEMS, FEATURE_GUIDE } from './onboardingData.ts';

interface HelpCenterModalProps {
  open: boolean;
  onClose: () => void;
  onRestartTour: () => void;
  onOpenWelcome?: () => void;
  onNavigateTab: (tab: string) => void;
}

export function HelpCenterModal({
  open,
  onClose,
  onRestartTour,
  onOpenWelcome,
  onNavigateTab,
}: HelpCenterModalProps) {
  const [activeSection, setActiveSection] = useState<'overview' | 'features' | 'faq'>('overview');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#24342D]/65 backdrop-blur-sm tf-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tf-help-heading"
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-white border border-[#B8CDBB] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#24342D] via-[#2E4139] to-[#34483F] px-5 sm:px-6 py-5 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F0E8] text-[#34483F] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="tf-help-heading" className="text-lg font-bold text-[#F7F5EF]">
                TrackFlow Help Centre
              </h2>
              <p className="text-xs text-[#DFECF3]/85">
                Application guide, step-by-step instructions, FAQs, and interactive tour
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenWelcome && (
              <button
                type="button"
                onClick={onOpenWelcome}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/10 hover:bg-white/20 text-[#F7F5EF] border border-[#B8CDBB]/35 rounded-xl transition-all cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Welcome Screen</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRestartTour}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#E8F0E8] hover:bg-white text-[#25352E] rounded-xl transition-all cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart Guided Tour</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Help Centre"
              className="p-2 text-[#DFECF3] hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="px-5 sm:px-6 py-3 border-b border-[#B8CDBB]/60 bg-[#F7F5EF] flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeSection === 'overview'
                ? 'bg-[#34483F] text-white shadow-xs'
                : 'text-[#34483F] hover:bg-[#E8F0E8]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Application Overview</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('features')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeSection === 'features'
                ? 'bg-[#34483F] text-white shadow-xs'
                : 'text-[#34483F] hover:bg-[#E8F0E8]'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Features &amp; How to Use</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('faq')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
              activeSection === 'faq'
                ? 'bg-[#34483F] text-white shadow-xs'
                : 'text-[#34483F] hover:bg-[#E8F0E8]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Frequently Asked Questions</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 bg-[#F7F5EF]/35">
          {activeSection === 'overview' && (
            <div className="space-y-5">
              <div className="rounded-2xl bg-gradient-to-br from-[#E8F0E8] via-[#F7F5EF] to-[#DFECF3] border border-[#B8CDBB] p-5">
                <h3 className="text-base font-bold text-[#34483F]">What is TrackFlow?</h3>
                <p className="text-sm text-[#34483F]/90 mt-1.5 leading-relaxed">
                  TrackFlow is a centralized multi-branch demand forecasting and production planning platform. It helps manufacturing teams stop overproduction, prevent costly stockouts, monitor warehouse storage limits, and rebalance surplus stock across plants before scheduling new production runs.
                </p>
              </div>

              <div>
                <h4 className="text-sm font-semibold text-[#34483F] mb-3">Quick 4-Step Workflow</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-4 rounded-xl border border-[#B8CDBB]/70 bg-white">
                    <div className="text-xs font-semibold text-[#34483F]">01. Monitor &amp; Spot Imbalances</div>
                    <p className="text-xs text-[#556B60] mt-1 leading-relaxed">
                      Start on the Dashboard to inspect 30-day predicted demand vs output and spot Shortage Risk or Overproduction alerts.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-[#B8CDBB]/70 bg-white">
                    <div className="text-xs font-semibold text-[#4E7D96]">02. Forecast Future Demand</div>
                    <p className="text-xs text-[#556B60] mt-1 leading-relaxed">
                      Open Demand Forecasting to project 7–90 days ahead with Linear Seasonal, Holt Smoothing, or Weighted Moving Average models.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-[#B8CDBB]/70 bg-white">
                    <div className="text-xs font-semibold text-[#34483F]">03. Rebalance Surplus Stock</div>
                    <p className="text-xs text-[#556B60] mt-1 leading-relaxed">
                      Visit Smart Distribution to transfer surplus units from overstocked plants to branches facing shortages.
                    </p>
                  </div>
                  <div className="p-4 rounded-xl border border-[#B8CDBB]/70 bg-white">
                    <div className="text-xs font-semibold text-[#4E7D96]">04. Plan, Upload &amp; Export</div>
                    <p className="text-xs text-[#556B60] mt-1 leading-relaxed">
                      Adjust targets in Production Planning, import your own CSV/Excel files in Data Upload, and download reports.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeSection === 'features' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FEATURE_GUIDE.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[#B8CDBB]/70 bg-white p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[#34483F]">{item.title}</h3>
                    <p className="text-xs text-[#556B60] mt-1 leading-relaxed">{item.summary}</p>
                    <ol className="mt-3 space-y-1.5 text-xs text-[#34483F]/90 list-decimal list-inside">
                      {item.steps.map((s, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {s}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab(item.tab);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#34483F] hover:text-[#25352E] cursor-pointer self-start"
                  >
                    <span>Open {item.title}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'faq' && (
            <div className="space-y-3">
              {FAQ_ITEMS.map((faq, idx) => {
                const expanded = openFaqIndex === idx;
                return (
                  <div key={faq.question} className="border border-[#B8CDBB]/70 rounded-2xl overflow-hidden bg-white">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(expanded ? null : idx)}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-3 hover:bg-[#E8F0E8]/40 transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#34483F]">{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#556B60] shrink-0 transition-transform duration-200 ${
                          expanded ? 'rotate-180 text-[#34483F]' : ''
                        }`}
                      />
                    </button>
                    {expanded && (
                      <div className="px-5 pb-4 text-xs text-[#556B60] leading-relaxed border-t border-[#E8F0E8] pt-3">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
