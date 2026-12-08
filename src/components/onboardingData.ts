export interface TourStep {
  id: string;
  tab: string;
  targetSelector: string;
  title: string;
  moduleLabel: string;
  whatItDoes: string;
  howToUse: string;
}

export interface FeatureGuideItem {
  id: string;
  tab: string;
  title: string;
  summary: string;
  steps: string[];
}

export interface FaqItem {
  question: string;
  answer: string;
}

export const ONBOARDING_STORAGE_KEY = 'trackflow_onboarding_status_v1';

export type OnboardingStatus = 'completed' | 'skipped' | null;

export function getOnboardingStatus(): OnboardingStatus {
  try {
    const val = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (val === 'completed' || val === 'skipped') return val;
    return null;
  } catch {
    return null;
  }
}

export function setOnboardingStatus(status: 'completed' | 'skipped'): void {
  try {
    window.localStorage.setItem(ONBOARDING_STORAGE_KEY, status);
  } catch {
    // Ignore storage errors in restricted browser contexts
  }
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: 'dashboard-kpis',
    tab: 'dashboard',
    targetSelector: '[data-tour="dashboard-kpis"]',
    title: 'Real-Time Operations KPIs',
    moduleLabel: 'Dashboard',
    whatItDoes:
      'Summarizes your entire multi-branch manufacturing network at a glance: total SKUs, branches, 30-day predicted demand, actual output, available inventory, warehouse utilization, and active alerts.',
    howToUse:
      'Scan the amber and rose alert cards first to immediately spot branches producing too much or risking a stockout.',
  },
  {
    id: 'dashboard-charts',
    tab: 'dashboard',
    targetSelector: '[data-tour="dashboard-charts"]',
    title: 'Demand vs Production & Storage Charts',
    moduleLabel: 'Dashboard Analytics',
    whatItDoes:
      'Compares daily demand against production output over the past 30 days and contrasts each plant’s current inventory against its maximum storage capacity.',
    howToUse:
      'Hover over any point or bar for exact unit counts, or click Open Forecast and Manage Storage to inspect details.',
  },
  {
    id: 'forecasting-controls',
    tab: 'forecasting',
    targetSelector: '[data-tour="forecasting-controls"]',
    title: 'AI/ML Demand Forecasting',
    moduleLabel: 'Demand Forecasting',
    whatItDoes:
      'Predicts future product demand using Linear Regression with seasonality, Holt Double Exponential Smoothing, or Weighted Moving Average, and checks accuracy via an 80/20 holdout test.',
    howToUse:
      'Choose a Product, Branch Scope, Horizon (7–90 days), and Algorithm. Review the dashed forecast line, 95% confidence band, and MAE/RMSE/MAPE scores.',
  },
  {
    id: 'planning-table',
    tab: 'planning',
    targetSelector: '[data-tour="planning-table"]',
    title: 'Smart Production Planning',
    moduleLabel: 'Production Planning',
    whatItDoes:
      'Calculates exact recommended production quantities using forecasted demand, pending orders, safety stock, available inventory, and each branch’s remaining storage capacity.',
    howToUse:
      'Filter by Shortage Risk or Overproduction, then click Edit on any row to adjust Pending Orders, Safety Stock, or log a completed production run.',
  },
  {
    id: 'inventory-storage',
    tab: 'inventory',
    targetSelector: '[data-tour="inventory-storage"]',
    title: 'Inventory & Storage Monitoring',
    moduleLabel: 'Inventory & Storage',
    whatItDoes:
      'Tracks real-time storage utilization across every factory branch and flags Low Stock and Excess Stock conditions before warehouses overflow or run dry.',
    howToUse:
      'Check the color-coded utilization bars, search SKUs below, and click Edit to update stock levels directly in SQLite.',
  },
  {
    id: 'distribution-transfers',
    tab: 'distribution',
    targetSelector: '[data-tour="distribution-transfers"]',
    title: 'Smart Distribution & Transfers',
    moduleLabel: 'Smart Distribution',
    whatItDoes:
      'Matches branches holding surplus stock with branches facing shortages so you can rebalance existing goods instead of manufacturing unnecessary new units.',
    howToUse:
      'Review each recommended route and storage check, then click Execute Transfer to move stock and log the action automatically.',
  },
  {
    id: 'data-upload-zone',
    tab: 'upload',
    targetSelector: '[data-tour="data-upload-zone"]',
    title: 'Data Upload, Reports & Templates',
    moduleLabel: 'Data Upload',
    whatItDoes:
      'Lets you download sample CSV/Excel templates, upload your own plant spreadsheets with strict validation, restore the 90-day Demo Data, and export operational reports.',
    howToUse:
      'Download a sample spreadsheet or drop a .csv/.xlsx file below to preview validation checks before committing rows to the database.',
  },
];

export const FEATURE_GUIDE: FeatureGuideItem[] = [
  {
    id: 'dashboard',
    tab: 'dashboard',
    title: 'Executive Dashboard',
    summary: 'Centralized snapshot of KPIs, 30-day demand vs production trends, branch capacity, and active imbalance alerts.',
    steps: [
      'Open the Dashboard from the left sidebar to view all 8 real-time operational KPIs.',
      'Check the Overproduction and Underproduction Alert cards and table at the bottom.',
      'Use quick-action buttons on the hero banner or charts to jump directly to Forecasting, Storage, or Distribution.',
    ],
  },
  {
    id: 'forecasting',
    tab: 'forecasting',
    title: 'Demand Forecasting',
    summary: 'Time-series demand predictions with real out-of-sample holdout metrics (MAE, RMSE, MAPE, R²).',
    steps: [
      'Select a Product and either All Branches or an individual factory branch.',
      'Pick a Forecast Horizon between 7 and 90 days and choose an algorithm (or Auto-Select Best).',
      'Compare historical actual demand (solid line) against predicted demand (dashed line) and the 95% confidence band.',
    ],
  },
  {
    id: 'planning',
    tab: 'planning',
    title: 'Smart Production Planning',
    summary: 'Turns demand forecasts into storage-safe factory production targets with clear written rationale.',
    steps: [
      'Filter by planning window (14, 30, or 60 days), branch, or status (Shortage Risk, Overproduction, Optimal).',
      'Review Recommended Production alongside Available Stock, Pending Orders, and Safety Stock.',
      'Click Edit on any row to update Pending Orders, Safety Stock, or log new factory output.',
    ],
  },
  {
    id: 'inventory',
    tab: 'inventory',
    title: 'Inventory & Storage',
    summary: 'Live warehouse utilization meters and SKU-level stock management across every plant.',
    steps: [
      'Inspect branch storage bars at the top to see used vs remaining capacity.',
      'Search by branch, SKU, or product name, or filter by Low Stock / Excess Stock.',
      'Click Edit on a row to adjust stock or safety thresholds and recalculate alerts.',
    ],
  },
  {
    id: 'branches',
    tab: 'branches',
    title: 'Branch Management',
    summary: 'Side-by-side comparison of factory plants and onboarding for new manufacturing locations.',
    steps: [
      'Compare historical demand, total production, current stock, and utilization across branches in the chart and table.',
      'Click Add Branch to register a new factory plant and link it to the SKU catalog.',
    ],
  },
  {
    id: 'distribution',
    tab: 'distribution',
    title: 'Smart Distribution',
    summary: 'Inter-branch stock rebalancing engine that eliminates avoidable production while honoring storage limits.',
    steps: [
      'Review the summary metrics showing recommended transfers and unnecessary production avoided.',
      'Inspect suggested routes (Source Branch → Destination Branch) and click Execute Transfer to apply them immediately.',
      'Check Post-Transfer Directives for any remaining output needed after rebalancing.',
    ],
  },
  {
    id: 'upload',
    tab: 'upload',
    title: 'Data Upload & Management',
    summary: 'Validated CSV/Excel ingestion pipeline plus one-click Demo Data templates and reset.',
    steps: [
      'Click Sample CSV or Sample Excel (.xlsx) to download ready-to-edit templates.',
      'Upload a spreadsheet to inspect validation counts, missing-value handling, and duplicate checks before importing.',
      'Use Restore Demo Data anytime to reset the 5-branch, 6-product, 90-day demonstration dataset.',
    ],
  },
  {
    id: 'reports',
    tab: 'reports',
    title: 'Reports & Analytics',
    summary: 'Aggregated operational reports exportable as CSV or Excel (.xlsx).',
    steps: [
      'Choose a Report Category (Demand vs Production, Branch Performance, Inventory & Storage, or Forecast Summary).',
      'Select Daily, Weekly, or Monthly aggregation where applicable and click Export CSV or Export Excel (.xlsx).',
    ],
  },
  {
    id: 'accuracy',
    tab: 'accuracy',
    title: 'Forecast Accuracy Monitor',
    summary: 'Side-by-side holdout verification comparing forecasted vs. actual historical demand.',
    steps: [
      'Select a Product and Branch scope to evaluate all three algorithms on the 20% holdout window.',
      'Inspect MAE, RMSE, MAPE, R², and point-by-point daily residuals in the chart and table.',
    ],
  },
  {
    id: 'what-if',
    tab: 'what-if',
    title: 'What-if Simulator',
    summary: 'Risk-free scenario sandbox testing demand surges or slowdowns without altering saved data.',
    steps: [
      'Use the demand % slider or preset scenarios and adjust the safety stock buffer.',
      'Compare Simulated Results against baseline production targets, ending stock, and storage capacity.',
    ],
  },
  {
    id: 'assistant',
    tab: 'assistant',
    title: 'AI Decision Assistant',
    summary: 'Explains identified production problems, why they occurred, recommended actions, and expected benefits.',
    steps: [
      'Filter recommendations by category (Rebalance & Transfer, Throttle Overproduction, Scale Up Production).',
      'Click Take Action on any card to jump directly to Smart Distribution or Production Planning.',
    ],
  },
  {
    id: 'notifications',
    tab: 'notifications',
    title: 'Smart Alert & Notification Center',
    summary: 'Detects overproduction, underproduction, demand shifts, excess stock, and shortage risks with read history.',
    steps: [
      'Click the Notification Bell in the top header or open Smart Notifications from the sidebar.',
      'Filter by alert category or severity and mark individual or all alerts as read.',
    ],
  },
  {
    id: 'smart-reports',
    tab: 'smart-reports',
    title: 'Smart Reports',
    summary: 'Executive multi-sheet Excel (.xlsx) and CSV downloads combining forecasts, gaps, alerts, and AI recommendations.',
    steps: [
      'Switch between Forecasting Results, Production Gaps, Notifications, and AI Recommendations tabs.',
      'Click Download CSV or Download Excel (.xlsx) to export the unified operational report.',
    ],
  },
];

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: 'Do I need to sign in or create an account to test TrackFlow?',
    answer:
      'No. TrackFlow opens directly in Guest Demo Mode with realistic 90-day multi-branch Demo Data loaded so hackathon judges and visitors can explore every operational module right away.',
  },
  {
    question: 'How does TrackFlow calculate recommended production?',
    answer:
      'For each branch and product, TrackFlow computes: Recommended = max(0, Predicted Demand + Pending Orders + Safety Stock − Available Stock), and caps that recommendation at the branch’s remaining warehouse storage capacity.',
  },
  {
    question: 'How reliable are the demand forecasts?',
    answer:
      'TrackFlow never assumes accuracy without testing. Whenever 10 or more days of history exist, it holds out the most recent 20% of data and computes real MAE, RMSE, MAPE, and R² error scores before generating future forecasts.',
  },
  {
    question: 'What happens when I click Execute Transfer in Smart Distribution?',
    answer:
      'The backend runs an atomic SQLite transaction that deducts stock from the surplus branch, adds stock to the shortage branch (verifying storage limits), and records an entry in the Executed Transfer Audit Log.',
  },
  {
    question: 'Is any private user data exposed in Demo Mode?',
    answer:
      'No. In Demo Mode, Access Control displays only the role permission overview and blocks access to private registered user emails or credentials.',
  },
];
