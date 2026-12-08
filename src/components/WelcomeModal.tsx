import { ArrowRight, Compass, Factory, X } from 'lucide-react';

interface WelcomeModalProps {
  open: boolean;
  onStartTour: () => void;
  onSkip: () => void;
}

export function WelcomeModal({ open, onStartTour, onSkip }: WelcomeModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#F7F5EF] text-[#34483F] flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tf-welcome-heading"
    >
      {/* Sophisticated Abstract Industrial Data & Forecasting SVG Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 15% 20%, rgba(223, 236, 243, 0.85) 0%, transparent 48%), radial-gradient(circle at 85% 25%, rgba(232, 240, 232, 0.9) 0%, transparent 46%), radial-gradient(circle at 60% 85%, rgba(184, 205, 187, 0.35) 0%, transparent 50%)',
          }}
        />

        <svg
          viewBox="0 0 1440 820"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full opacity-90"
        >
          <defs>
            <pattern id="tf-grid" width="72" height="72" patternUnits="userSpaceOnUse">
              <path
                d="M 72 0 L 0 0 0 72"
                fill="none"
                stroke="#B8CDBB"
                strokeOpacity="0.28"
                strokeWidth="1"
              />
            </pattern>
            <linearGradient id="tf-curve-grad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B8CDBB" stopOpacity="0.35" />
              <stop offset="50%" stopColor="#34483F" stopOpacity="0.7" />
              <stop offset="100%" stopColor="#5B8296" stopOpacity="0.55" />
            </linearGradient>
            <linearGradient id="tf-area-fill" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#DFECF3" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#F7F5EF" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect width="1440" height="820" fill="url(#tf-grid)" />

          {/* Soft Forecast Area Silhouette */}
          <path
            d="M 0 650 C 210 610, 320 520, 520 535 C 720 550, 840 410, 1040 385 C 1220 362, 1340 270, 1440 235 L 1440 820 L 0 820 Z"
            fill="url(#tf-area-fill)"
          />

          {/* Connected Industrial Flow Line */}
          <path
            d="M 60 660 C 240 620, 340 530, 520 535 C 700 540, 840 420, 1030 390 C 1210 360, 1320 275, 1420 240"
            fill="none"
            stroke="url(#tf-curve-grad)"
            strokeWidth="2.5"
            className="tf-forecast-draw"
          />

          {/* Secondary Dashed Prediction Trajectory */}
          <path
            d="M 100 710 C 310 675, 450 585, 650 580 C 850 575, 1020 470, 1210 430 C 1320 408, 1385 370, 1440 340"
            fill="none"
            stroke="#34483F"
            strokeOpacity="0.22"
            strokeWidth="1.5"
            className="tf-flow-line"
          />

          {/* Subtle Connected System Nodes */}
          <g fill="#FFFFFF" stroke="#34483F" strokeOpacity="0.45" strokeWidth="2">
            <circle cx="240" cy="605" r="5" />
            <circle cx="520" cy="535" r="6" />
            <circle cx="820" cy="452" r="5" />
            <circle cx="1030" cy="390" r="6.5" />
            <circle cx="1290" cy="295" r="5" />
          </g>

          {/* Gentle Flowing Data Particles */}
          <g fill="#34483F" fillOpacity="0.28">
            <circle cx="180" cy="210" r="3" className="tf-particle" />
            <circle cx="380" cy="140" r="4" className="tf-particle" style={{ animationDelay: '0.8s' }} />
            <circle cx="1110" cy="180" r="3.5" className="tf-particle" style={{ animationDelay: '1.6s' }} />
            <circle cx="1260" cy="520" r="4" className="tf-particle" style={{ animationDelay: '2.2s' }} />
            <circle cx="310" cy="440" r="3" className="tf-particle" style={{ animationDelay: '1.1s' }} />
          </g>
        </svg>
      </div>

      {/* Main Architectural Card */}
      <div className="relative z-10 w-full max-w-4xl bg-white/90 backdrop-blur-md border border-[#B8CDBB]/70 rounded-3xl shadow-[0_24px_64px_-20px_rgba(52,72,63,0.22)] p-6 sm:p-10 md:p-12">
        <button
          type="button"
          onClick={onSkip}
          aria-label="Enter Dashboard"
          className="tf-btn absolute top-5 right-5 p-2 text-[#34483F]/70 hover:text-[#34483F] hover:bg-[#E8F0E8] rounded-xl cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Brand Header */}
        <div className="tf-welcome-title flex items-center gap-3.5 mb-8">
          <div className="w-12 h-12 rounded-2xl bg-[#34483F] text-[#F7F5EF] flex items-center justify-center shadow-md shadow-[#34483F]/20 shrink-0">
            <Factory className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold tracking-[0.22em] text-[#34483F]">
              TRACKFLOW
            </div>
            <div className="text-xs sm:text-sm font-medium text-[#34483F]/75 mt-0.5">
              Intelligent Production Forecasting
            </div>
          </div>
        </div>

        {/* Main Visual Attraction Quote */}
        <div className="tf-welcome-quote space-y-5 max-w-3xl">
          <h1
            id="tf-welcome-heading"
            className="text-3xl sm:text-5xl md:text-[3.25rem] font-bold tracking-tight leading-[1.15] text-[#34483F] text-balance"
          >
            &ldquo;
            <span className="inline-block px-3 py-1 rounded-2xl bg-[#E8F0E8] text-[#25352E] border border-[#B8CDBB]/70 mr-2 mb-2">
              Precision Today.
            </span>{' '}
            <span className="inline-block px-3 py-1 rounded-2xl bg-[#DFECF3] text-[#25352E] border border-[#B8CDBB]/60 mb-2">
              Progress Tomorrow.
            </span>
            &rdquo;
          </h1>

          <p className="text-sm sm:text-base text-[#34483F]/80 leading-relaxed max-w-2xl">
            Centralize multi-branch sales and factory inventory, forecast SKU demand with verified holdout accuracy,
            simulate production scenarios, and rebalance stock across plants before bottlenecks occur.
          </p>
        </div>

        {/* Clean 3-Pillar Feature Summary */}
        <div className="tf-welcome-cta mt-8 grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-xs">
          <div className="rounded-2xl bg-[#F7F5EF] border border-[#B8CDBB]/60 p-4">
            <div className="font-semibold text-[#34483F]">Predictive Demand Models</div>
            <p className="text-[#34483F]/75 mt-1 leading-relaxed">
              Out-of-sample verified forecasts across products and factory branches.
            </p>
          </div>
          <div className="rounded-2xl bg-[#E8F0E8]/75 border border-[#B8CDBB]/70 p-4">
            <div className="font-semibold text-[#34483F]">What-if &amp; AI Assistant</div>
            <p className="text-[#34483F]/75 mt-1 leading-relaxed">
              Test demand shifts safely and review clear, actionable recommendations.
            </p>
          </div>
          <div className="rounded-2xl bg-[#DFECF3]/75 border border-[#B8CDBB]/60 p-4">
            <div className="font-semibold text-[#34483F]">Smart Stock Rebalancing</div>
            <p className="text-[#34483F]/75 mt-1 leading-relaxed">
              Detect overproduction and shortages early across 5 connected plants.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="tf-welcome-cta mt-8 pt-6 border-t border-[#B8CDBB]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-xs text-[#34483F]/70">
            Open Demo Workspace · 5 Branches · 6 Industrial SKUs · 90-Day Dataset
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={onStartTour}
              className="tf-btn inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-[#34483F] bg-[#E8F0E8] hover:bg-[#DFECF3] border border-[#B8CDBB] rounded-xl cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-4 h-4" />
              <span>Start Guided Tour</span>
            </button>

            <button
              type="button"
              onClick={onSkip}
              className="tf-btn inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-[#F7F5EF] bg-[#34483F] hover:bg-[#25352E] rounded-xl shadow-md shadow-[#34483F]/20 cursor-pointer whitespace-nowrap"
            >
              <span>Get Started</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
