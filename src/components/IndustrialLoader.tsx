import { BrainCircuit } from 'lucide-react';

interface IndustrialLoaderProps {
  title?: string;
  subtitle?: string;
}

export function IndustrialLoader({
  title = 'Running Industrial AI Analysis',
  subtitle = 'Evaluating historical demand trends, plant output, and capacity constraints...',
}: IndustrialLoaderProps) {
  return (
    <div className="tf-glass border border-[#B8CDBB]/70 rounded-2xl p-10 text-center shadow-xs">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-[#34483F] text-[#F7F5EF] flex items-center justify-center shadow-md shadow-[#34483F]/20">
        <BrainCircuit className="w-7 h-7" />
      </div>
      <h3 className="text-sm font-bold text-[#34483F] mt-4">{title}</h3>
      <p className="text-xs text-[#34483F]/75 mt-1 max-w-md mx-auto">{subtitle}</p>
      <div className="mt-5 max-w-xs mx-auto h-1.5 bg-[#E8F0E8] rounded-full overflow-hidden relative">
        <div className="tf-progress-sheen absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-[#B8CDBB] via-[#34483F] to-[#B8CDBB]" />
      </div>
    </div>
  );
}
