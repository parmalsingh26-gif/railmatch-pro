import React from 'react';
import { Database, Server, Code, Layout, ShieldCheck, Box } from 'lucide-react';

export default function ArchitectureDocs() {
  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in zoom-in-95 duration-500">
      <div className="bg-gradient-to-br from-slate-900 to-indigo-950 p-10 rounded-3xl text-white shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
          <Database size={240} />
        </div>
        <div className="relative z-10">
          <h1 className="text-4xl font-black mb-4">Ultimate IREM Rules Engine Architecture</h1>
          <p className="text-indigo-200 text-lg max-w-2xl leading-relaxed">
            A comprehensive, friction-free mutual transfer platform powered by a deep Railway rules engine, Node.js, and MongoDB.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white/80 backdrop-blur-xl p-8 rounded-3xl border border-white/60 shadow-lg">
          <h3 className="text-xl font-bold text-slate-800 flex items-center gap-3 mb-6">
            <Server className="text-blue-500" /> 20+ Enterprise Modules
          </h3>
          <ul className="space-y-3 text-sm text-slate-600 font-medium h-96 overflow-y-auto pr-4 custom-scrollbar">
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Medical Standard Cross-matching.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Lien Tracking & Division NOC Status.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Automated Seniority Loss Calculator.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Auto-translation (Regional Languages).</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Quarters Swap Indicator.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> CG specific rule exceptions.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Sports/Cultural Quota blocks.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Probation Period Countdown.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Tenure Posting Rules (NF Region).</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Department Trade Mapping.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> E-Sign & Aadhaar verification.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Digital Mutual Transfer NOC (QR codes).</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> WhatsApp & Email Alerts.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Tripartite/Chain Transfer Graph.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Route/Distance Estimator.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Admin/HR Clerk Portal.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Spam & Fake HRMS ID bans.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Chat moderation (Blur numbers).</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Verified Profile Badges.</li>
            <li className="flex items-start gap-2"><div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" /> Demand Heatmaps (Analytics).</li>
          </ul>
        </div>

        <div className="bg-white/80 backdrop-blur-xl p-8 rounded-3xl border border-white/60 shadow-lg">
          <h3 className="text-xl font-bold text-slate-800 flex items-center gap-3 mb-6">
            <Database className="text-indigo-500" /> Database Schema Strategy
          </h3>
          <div className="bg-slate-900 rounded-xl p-4 overflow-x-auto text-sm text-green-400 font-mono">
            <pre>
{`const masterProfileSchema = new Schema({
  hrmsId: { type: String, unique: true },
  name: String, category: String, isPwBD: Boolean,
  medicalCategory: { type: String, enum: ['A1', 'A2', 'B1', 'B2', 'C1'] },
  educationalQualifications: [String],
  initialAppointment: {
    date: Date, gradePay: String, post: String,
    department: String, recruitmentType: String
  },
  currentStatus: {
    gradePay: String, post: String, 
    dateOfPromotion: Date, isPromoted: Boolean
  },
  cadre: { lienMaintained: Boolean, division: String, zone: String },
  probationCompleted: Boolean,
  hasQuarters: Boolean,
  tenureStatus: { isNFRegion: Boolean, yearsCompleted: Number }
});`}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
