import React, { useState, useMemo } from 'react';
import {
  Calculator,
  Scale,
  IndianRupee,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '../lib/cn';

const PAY_MATRIX_START: Record<string, { label: string; gp: string; cells: number[] }> = {
  L1: { label: 'Level 1 (GP ₹1800)', gp: '1800', cells: [18000, 18500, 19100, 19700, 20300, 20900, 21500, 22100, 22800, 23500, 24200, 24900] },
  L2: { label: 'Level 2 (GP ₹1900)', gp: '1900', cells: [19900, 20500, 21100, 21700, 22400, 23100, 23800, 24500, 25200, 26000, 26800, 27600] },
  L3: { label: 'Level 3 (GP ₹2000)', gp: '2000', cells: [21700, 22400, 23100, 23800, 24500, 25200, 26000, 26800, 27600, 28400, 29300, 30200] },
  L4: { label: 'Level 4 (GP ₹2400)', gp: '2400', cells: [25500, 26300, 27100, 27900, 28700, 29600, 30500, 31400, 32300, 33300, 34300, 35300] },
  L5: { label: 'Level 5 (GP ₹2800)', gp: '2800', cells: [29200, 30100, 31000, 31900, 32900, 33900, 34900, 35900, 37000, 38100, 39200, 40400] },
  L6: { label: 'Level 6 (GP ₹4200)', gp: '4200', cells: [35400, 36500, 37600, 38700, 39900, 41100, 42300, 43600, 44900, 46200, 47600, 49000] },
  L7: { label: 'Level 7 (GP ₹4600)', gp: '4600', cells: [44900, 46200, 47600, 49000, 50500, 52000, 53600, 55200, 56900, 58600, 60400, 62200] },
  L8: { label: 'Level 8 (GP ₹4800)', gp: '4800', cells: [47600, 49000, 50500, 52000, 53600, 55200, 56900, 58600, 60400, 62200, 64100, 66000] },
};

const MED_RANK: Record<string, number> = { A1: 7, A2: 6, A3: 5, B1: 4, B2: 3, C1: 2, C2: 1 };

export default function SeniorityPayCalculator({
  onNavigate,
}: {
  onNavigate?: (tab: string) => void;
}) {
  const [tab, setTab] = useState<'seniority' | 'pay'>('seniority');

  // Seniority & Roster Simulator State
  const [doaA, setDoaA] = useState('2021-06-15');
  const [doaB, setDoaB] = useState('2019-03-10');
  const [catA, setCatA] = useState('UR');
  const [catB, setCatB] = useState('UR');
  const [againstA, setAgainstA] = useState('UR');
  const [againstB, setAgainstB] = useState('UR');
  const [medA, setMedA] = useState('A1');
  const [medB, setMedB] = useState('B1');
  const [modeA, setModeA] = useState<'direct' | 'promotee'>('direct');
  const [modeB, setModeB] = useState<'direct' | 'promotee'>('direct');

  // Pay Protection Calculator State
  const [curLevel, setCurLevel] = useState('L6');
  const [curCellIdx, setCurCellIdx] = useState(2);
  const [revLevel, setRevLevel] = useState('L6');
  const [daPct, setDaPct] = useState(53);
  const [hraPct, setHraPct] = useState(20);

  const seniorityResult = useMemo(() => {
    const tA = new Date(doaA).getTime();
    const tB = new Date(doaB).getTime();
    const seniorIs = Number.isNaN(tA) || Number.isNaN(tB) ? 'equal' : tA < tB ? 'A' : tB < tA ? 'B' : 'equal';
    const juniorDate = seniorIs === 'A' ? doaB : doaA;

    // Roster check (RBE 131/2017 & 22/2018)
    const effA = againstA === 'UR' ? 'UR' : catA === 'SC' || catA === 'ST' ? catA : 'UR';
    const effB = againstB === 'UR' ? 'UR' : catB === 'SC' || catB === 'ST' ? catB : 'UR';
    const rosterOk = effA === effB;

    // Medical check
    const rA = MED_RANK[medA] || 0;
    const rB = MED_RANK[medB] || 0;
    const medAtoB = rA >= rB;
    const medBtoA = rB >= rA;

    // Reversion check
    const needsReversion = modeA !== modeB;

    return { seniorIs, juniorDate, rosterOk, effA, effB, medAtoB, medBtoA, needsReversion };
  }, [doaA, doaB, catA, catB, againstA, againstB, medA, medB, modeA, modeB]);

  const payResult = useMemo(() => {
    const curArr = PAY_MATRIX_START[curLevel].cells;
    const curBasic = curArr[Math.min(curCellIdx, curArr.length - 1)];
    const curDa = Math.round((curBasic * daPct) / 100);
    const curHra = Math.round((curBasic * hraPct) / 100);
    const curGross = curBasic + curDa + curHra;

    const revArr = PAY_MATRIX_START[revLevel].cells;
    // Closest cell <= curBasic in lower/same level; any remainder is protected as Personal Pay (FR 15(a))
    const lowerEq = [...revArr].reverse().find((c) => c <= curBasic) || revArr[0];
    const isReversion = revLevel !== curLevel && PAY_MATRIX_START[revLevel].cells[0] < PAY_MATRIX_START[curLevel].cells[0];
    const postBasic = isReversion ? lowerEq : curBasic;
    const personalPay = isReversion && curBasic > lowerEq ? curBasic - lowerEq : 0;
    const postDa = Math.round(((postBasic + personalPay) * daPct) / 100);
    const postHra = Math.round((postBasic * hraPct) / 100);
    const postGross = postBasic + personalPay + postDa + postHra;

    return { curBasic, curDa, curHra, curGross, postBasic, personalPay, postDa, postHra, postGross, isReversion };
  }, [curLevel, curCellIdx, revLevel, daPct, hraPct]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="glass-layer-1 rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#0A2E2E] dark:bg-teal-500 text-[#FBF8F3] dark:text-[#061D1D] flex items-center justify-center shrink-0">
            <Calculator size={24} />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A2E2E] dark:text-[#F4F1EA]">
              Seniority, Roster &amp; 7th CPC Pay Calculator
            </h1>
            <p className="text-xs sm:text-sm text-[#5C625F] dark:text-[#98A29E] mt-0.5">
              Simulate Para 310 bottom seniority, RBE 131/2017 roster rules, IRMM medical fit &amp; reversion pay protection
            </p>
          </div>
        </div>
        <div className="flex gap-1.5 p-1 glass-chip rounded-xl self-start">
          <button
            type="button"
            onClick={() => setTab('seniority')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'seniority' ? 'bg-[#0A2E2E] text-white' : 'text-[#5C625F]'
            )}
          >
            <Scale size={13} /> Seniority &amp; Roster
          </button>
          <button
            type="button"
            onClick={() => setTab('pay')}
            className={cn(
              'px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer',
              tab === 'pay' ? 'bg-[#0A2E2E] text-white' : 'text-[#5C625F]'
            )}
          >
            <IndianRupee size={13} /> 7th CPC Pay Protection
          </button>
        </div>
      </div>

      {tab === 'seniority' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            {[
              {
                title: 'Employee A (You)',
                color: 'text-[#0A2E2E] dark:text-teal-300',
                doa: doaA,
                setDoa: setDoaA,
                cat: catA,
                setCat: setCatA,
                against: againstA,
                setAgainst: setAgainstA,
                med: medA,
                setMed: setMedA,
                mode: modeA,
                setMode: setModeA,
              },
              {
                title: 'Employee B (Partner)',
                color: 'text-[#C85A26]',
                doa: doaB,
                setDoa: setDoaB,
                cat: catB,
                setCat: setCatB,
                against: againstB,
                setAgainst: setAgainstB,
                med: medB,
                setMed: setMedB,
                mode: modeB,
                setMode: setModeB,
              },
            ].map((emp) => (
              <div key={emp.title} className="glass-porcelain rounded-2xl p-4 space-y-3">
                <h2 className={cn('text-xs font-extrabold uppercase tracking-wider', emp.color)}>
                  {emp.title}
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <label className="block col-span-2 sm:col-span-1">
                    <span className="text-[10px] font-bold text-[#5C625F]">DOA / Promo Date</span>
                    <input
                      type="date"
                      value={emp.doa}
                      onChange={(e) => emp.setDoa(e.target.value)}
                      className="mt-0.5 w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold text-[#5C625F]">Community</span>
                    <select
                      value={emp.cat}
                      onChange={(e) => emp.setCat(e.target.value)}
                      className="mt-0.5 w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                    >
                      {['UR', 'OBC', 'SC', 'ST', 'EWS'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold text-[#5C625F]">Appointed Against</span>
                    <select
                      value={emp.against}
                      onChange={(e) => emp.setAgainst(e.target.value)}
                      className="mt-0.5 w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                    >
                      {['UR', 'OBC', 'SC', 'ST'].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-bold text-[#5C625F]">Medical Class</span>
                    <select
                      value={emp.med}
                      onChange={(e) => emp.setMed(e.target.value)}
                      className="mt-0.5 w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                    >
                      {Object.keys(MED_RANK).map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </label>
                  <label className="block col-span-2">
                    <span className="text-[10px] font-bold text-[#5C625F]">Recruitment Mode</span>
                    <select
                      value={emp.mode}
                      onChange={(e) => emp.setMode(e.target.value as 'direct' | 'promotee')}
                      className="mt-0.5 w-full px-2.5 py-2 rounded-lg bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                    >
                      <option value="direct">Direct Recruitment (RRB / RRC)</option>
                      <option value="promotee">Departmental Promotee</option>
                    </select>
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-2xl bg-[#0A2E2E] text-[#FBF8F3] p-5 space-y-2">
              <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-300">
                Para 310 IREM Vol-I • Rule 230 IREC Vol-I
              </div>
              <h3 className="text-lg font-extrabold">
                {seniorityResult.seniorIs === 'equal'
                  ? 'Both employees share the same appointment date.'
                  : `Employee ${seniorityResult.seniorIs} will take the junior seniority (${seniorityResult.juniorDate}).`}
              </h3>
              <p className="text-xs text-[#CBE0DC] leading-relaxed">
                On mutual exchange, the senior employee forfeits excess seniority and assumes the
                junior employee&apos;s seniority date in the receiving unit. The junior retains
                their own relative seniority position.
              </p>
            </div>

            <div className={cn('rounded-2xl border p-4 flex gap-3 items-start', seniorityResult.rosterOk ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200' : 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/30 dark:border-rose-800 dark:text-rose-200')}>
              {seniorityResult.rosterOk ? <CheckCircle2 size={20} className="shrink-0 mt-0.5" /> : <XCircle size={20} className="shrink-0 mt-0.5" />}
              <div className="text-xs space-y-1">
                <div className="font-extrabold">
                  Reservation Roster Check (RBE 131/2017 &amp; 22/2018):{' '}
                  {seniorityResult.rosterOk ? 'Compatible' : 'Roster Mismatch'}
                </div>
                <p>
                  Effective rosters: Employee A = <strong>{seniorityResult.effA}</strong>, Employee B ={' '}
                  <strong>{seniorityResult.effB}</strong>.{' '}
                  {seniorityResult.rosterOk
                    ? 'Both occupy equivalent roster slots (including UR merit exception).'
                    : 'SC/ST roster seats normally require same-category exchange unless appointed against an Unreserved (UR) merit vacancy.'}
                </p>
              </div>
            </div>

            <div className={cn('rounded-2xl border p-4 flex gap-3 items-start', seniorityResult.medAtoB && seniorityResult.medBtoA ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/30 dark:border-emerald-800 dark:text-emerald-200' : 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200')}>
              {seniorityResult.medAtoB && seniorityResult.medBtoA ? <ShieldCheck size={20} className="shrink-0 mt-0.5" /> : <AlertTriangle size={20} className="shrink-0 mt-0.5" />}
              <div className="text-xs space-y-1">
                <div className="font-extrabold">Medical Fitness Check (IRMM Vol-I)</div>
                <p>
                  A ({medA}) → B&apos;s post ({medB}): <strong>{seniorityResult.medAtoB ? 'Eligible' : 'Restricted'}</strong>
                  <br />
                  B ({medB}) → A&apos;s post ({medA}): <strong>{seniorityResult.medBtoA ? 'Eligible' : 'Restricted'}</strong>
                </p>
              </div>
            </div>

            {seniorityResult.needsReversion && (
              <div className="rounded-2xl border bg-amber-50 border-amber-200 text-amber-950 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-200 p-4 flex gap-3 items-start text-xs">
                <AlertTriangle size={20} className="shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold">Promotee Reversion Rule Triggered (RBE 134/2007)</div>
                  <p className="mt-0.5">
                    If the Promotee lacks prescribed Direct Recruitment qualification (ITI / Diploma /
                    B.Tech / Act Apprentice), written Reversion Consent Letter is mandatory before
                    forwarding.
                  </p>
                </div>
              </div>
            )}

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('forms')}
                className="w-full py-3 rounded-xl bg-[#C85A26] hover:opacity-90 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                <FileCheck2 size={15} /> Generate Joint Annexure-A &amp; Affidavit PDF
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 glass-porcelain rounded-2xl p-5 space-y-4 text-xs">
            <h2 className="font-extrabold uppercase tracking-wider text-[#0A2E2E] dark:text-teal-300">
              7th CPC Pay Inputs
            </h2>
            <label className="block">
              <span className="text-[10px] font-bold text-[#5C625F]">Current Pay Level</span>
              <select
                value={curLevel}
                onChange={(e) => setCurLevel(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
              >
                {Object.entries(PAY_MATRIX_START).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-bold text-[#5C625F]">Current Pay Matrix Cell (Increment Step)</span>
              <select
                value={curCellIdx}
                onChange={(e) => setCurCellIdx(Number(e.target.value))}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
              >
                {PAY_MATRIX_START[curLevel].cells.map((val, idx) => (
                  <option key={val} value={idx}>Cell {idx + 1} — ₹{val.toLocaleString('en-IN')}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-[10px] font-bold text-[#5C625F]">Post-Transfer / Reversion Level (FR 15(a))</span>
              <select
                value={revLevel}
                onChange={(e) => setRevLevel(e.target.value)}
                className="mt-1 w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
              >
                {Object.entries(PAY_MATRIX_START).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-[10px] font-bold text-[#5C625F]">DA % (current est.)</span>
                <input
                  type="number"
                  value={daPct}
                  onChange={(e) => setDaPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-bold text-[#5C625F]">HRA City Class</span>
                <select
                  value={hraPct}
                  onChange={(e) => setHraPct(Number(e.target.value))}
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-[#0A2E2E]/15"
                >
                  <option value={30}>X City (30%)</option>
                  <option value={20}>Y City (20%)</option>
                  <option value={10}>Z City (10%)</option>
                </select>
              </label>
            </div>
          </div>

          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white dark:bg-[#101818] border border-[#0A2E2E]/15 p-5 space-y-2.5">
              <div className="text-[10px] font-mono uppercase font-bold text-[#5C625F]">
                Before Transfer ({curLevel})
              </div>
              <div className="text-3xl font-extrabold text-[#0A2E2E] dark:text-white tabular-nums">
                ₹{payResult.curGross.toLocaleString('en-IN')}
              </div>
              <div className="text-xs space-y-1 text-[#5C625F] pt-2 border-t border-slate-100 dark:border-white/10">
                <div className="flex justify-between"><span>Basic Pay</span><strong className="text-[#0A2E2E] dark:text-white">₹{payResult.curBasic.toLocaleString('en-IN')}</strong></div>
                <div className="flex justify-between"><span>DA ({daPct}%)</span><strong>₹{payResult.curDa.toLocaleString('en-IN')}</strong></div>
                <div className="flex justify-between"><span>HRA ({hraPct}%)</span><strong>₹{payResult.curHra.toLocaleString('en-IN')}</strong></div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0A2E2E] text-[#FBF8F3] p-5 space-y-2.5">
              <div className="text-[10px] font-mono uppercase font-bold text-emerald-300">
                After Transfer ({revLevel})
              </div>
              <div className="text-3xl font-extrabold tabular-nums">
                ₹{payResult.postGross.toLocaleString('en-IN')}
              </div>
              <div className="text-xs space-y-1 text-[#CBE0DC] pt-2 border-t border-white/10">
                <div className="flex justify-between"><span>Basic Pay</span><strong className="text-white">₹{payResult.postBasic.toLocaleString('en-IN')}</strong></div>
                {payResult.personalPay > 0 && (
                  <div className="flex justify-between text-amber-300"><span>Protected Personal Pay</span><strong>+₹{payResult.personalPay.toLocaleString('en-IN')}</strong></div>
                )}
                <div className="flex justify-between"><span>DA ({daPct}%)</span><strong>₹{payResult.postDa.toLocaleString('en-IN')}</strong></div>
                <div className="flex justify-between"><span>HRA ({hraPct}%)</span><strong>₹{payResult.postHra.toLocaleString('en-IN')}</strong></div>
              </div>
            </div>

            <div className="sm:col-span-2 rounded-2xl bg-[#F3EFE7] dark:bg-white/5 border border-[#0A2E2E]/10 p-4 text-xs text-[#1D2B2A] dark:text-slate-200 leading-relaxed">
              <strong>Note:</strong> Calculation excludes Transport Allowance (TA), Night Duty /
              Running Allowance (for ALP/LP/Guards), and NPS deductions. On reversion under{' '}
              <strong>FR 15(a)</strong>, pay drawn in the higher post is normally protected via
              Personal Pay adjustment (subject to Sr. DPO / Accounts verification).
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
