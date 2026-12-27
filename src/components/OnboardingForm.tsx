import React, { useState, useEffect } from 'react';
import { useUser } from '../context/UserContext';
import {
  ShieldCheck,
  User as UserIcon,
  Lock,
  TrainFront,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  KeyRound,
  X,
} from 'lucide-react';
import {
  RAILWAY_ZONES,
  RAILWAY_DEPARTMENTS,
  PAY_LEVELS,
  MEDICAL_CATEGORIES,
  RECRUITMENT_TYPES,
  SOCIAL_CATEGORIES,
  QUALIFICATION_OPTIONS,
  COMMON_POSTS_BY_DEPT,
  getDivisionsForZone,
} from '../data/railwayMasterData';
import { apiFetch } from '../lib/api';

export default function OnboardingForm({
  onComplete,
  initialMode = 'register',
  onClose,
  promptReason,
}: {
  onComplete: () => void;
  initialMode?: 'login' | 'register';
  onClose?: () => void;
  promptReason?: string;
}) {
  const { setUser, setTransferRequest } = useUser();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotForm, setForgotForm] = useState({
    hrmsId: '',
    mobile: '',
    currentZone: 'Northern Railway',
    newPassword: '',
  });
  const [forgotMsg, setForgotMsg] = useState('');
  const [forgotErr, setForgotErr] = useState('');

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotErr('');
    setForgotMsg('');
    setLoading(true);
    try {
      const { ok, data } = await apiFetch('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(forgotForm),
      });
      if (!ok) {
        setForgotErr(data?.message || 'Could not reset password.');
      } else {
        setForgotMsg(data?.message || 'Password reset successfully! Please sign in.');
        setLoginHrms(forgotForm.hrmsId.toUpperCase());
        setLoginPassword('');
        setTimeout(() => setShowForgot(false), 1600);
      }
    } catch {
      setForgotErr('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Login state
  const [loginHrms, setLoginHrms] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [requireAdminPin, setRequireAdminPin] = useState(false);
  const [adminPin, setAdminPin] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Register state
  const [formData, setFormData] = useState({
    hrmsId: '',
    name: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    zone: 'Northern Railway',
    division: 'Delhi',
    station: '',
    department: 'Operating (Traffic)',
    post: 'Station Master',
    gradePay: '4200',
    category: 'UR',
    appointedAgainstCategory: 'UR',
    medicalCategory: 'A2',
    recruitmentType: 'Direct Recruitment (RRB/RRC)',
    educationalQualifications: ['Graduate'] as string[],
    probationCompleted: true,
    isPromoted: false,
    initialGradePay: '4200',
    isPwBD: false,
    spouseGround: false,
    hasQuarters: false,
    wantedZones: [] as string[],
    wantedDivisions: '',
    wantedStations: '',
  });

  const divisionsForCurrentZone = getDivisionsForZone(formData.zone);
  const suggestedPosts = COMMON_POSTS_BY_DEPT[formData.department] || [];

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      const checked = (e.target as HTMLInputElement).checked;
      setFormData((prev) => ({ ...prev, [name]: checked }));
      return;
    }
    if (name === 'zone') {
      const divs = getDivisionsForZone(value);
      setFormData((prev) => ({ ...prev, zone: value, division: divs[0] || '' }));
      return;
    }
    if (name === 'department') {
      const posts = COMMON_POSTS_BY_DEPT[value] || [];
      setFormData((prev) => ({ ...prev, department: value, post: posts[0] || '' }));
      return;
    }
    if (name === 'hrmsId') {
      setFormData((prev) => ({ ...prev, hrmsId: value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) }));
      return;
    }
    if (name === 'category') {
      setFormData((prev) => ({ ...prev, category: value, appointedAgainstCategory: value }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const toggleQualification = (q: string) => {
    setFormData((prev) => ({
      ...prev,
      educationalQualifications: prev.educationalQualifications.includes(q)
        ? prev.educationalQualifications.filter((x) => x !== q)
        : [...prev.educationalQualifications, q],
    }));
  };

  const toggleWantedZone = (zoneName: string) => {
    setFormData((prev) => ({
      ...prev,
      wantedZones: prev.wantedZones.includes(zoneName)
        ? prev.wantedZones.filter((z) => z !== zoneName)
        : [...prev.wantedZones, zoneName],
    }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload: Record<string, string> = {
        hrmsId: loginHrms.trim().toUpperCase(),
        password: loginPassword,
      };
      if (requireAdminPin && adminPin.trim()) {
        payload.adminPin = adminPin.trim();
      }
      const { ok, data } = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (!ok) {
        setError(data?.message || 'Sign in failed. Please check your credentials.');
        return;
      }
      if (data?.requireAdminPin) {
        setRequireAdminPin(true);
        setError('');
        return;
      }
      localStorage.setItem('hrmsId', data.user.hrmsId);
      localStorage.setItem('token', data.token);
      setUser(data.user);
      setTransferRequest(data.transferRequest || null);
      setRequireAdminPin(false);
      setAdminPin('');
      onComplete();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const validateStep = (currentStep: number): string | null => {
    if (currentStep === 1) {
      if (!/^[A-Z0-9]{5,10}$/.test(formData.hrmsId)) return 'HRMS ID must be 5–10 letters/numbers (e.g. ABCXYZ).';
      if (formData.name.trim().length < 2) return 'Enter your full name.';
      if (!/^[6-9]\d{9}$/.test(formData.mobile)) return 'Enter a valid 10-digit Indian mobile number.';
      if (formData.password.length < 8 || !/\d/.test(formData.password) || !/[A-Za-z]/.test(formData.password)) {
        return 'Password must be 8+ characters with at least one letter and one number.';
      }
      if (formData.password !== formData.confirmPassword) return 'Passwords do not match.';
    }
    if (currentStep === 2) {
      if (!formData.zone || !formData.division || !formData.station.trim()) {
        return 'Zone, Division, and Station/HQ are required.';
      }
      if (!formData.department || !formData.post.trim() || !formData.gradePay) {
        return 'Department, Post, and Pay Level are required.';
      }
    }
    if (currentStep === 3) {
      if (formData.wantedZones.length === 0) return 'Please select at least one wanted railway zone.';
    }
    return null;
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }

    if (step < 3) {
      setStep(step + 1);
      return;
    }

    setLoading(true);
    try {
      const payload = {
        hrmsId: formData.hrmsId.toUpperCase(),
        name: formData.name.trim(),
        mobile: formData.mobile.trim(),
        password: formData.password,
        zone: formData.zone,
        division: formData.division,
        station: formData.station.trim().toUpperCase(),
        department: formData.department,
        post: formData.post.trim(),
        gradePay: formData.gradePay,
        category: formData.category,
        appointedAgainstCategory: formData.appointedAgainstCategory,
        medicalCategory: formData.medicalCategory,
        recruitmentType: formData.recruitmentType,
        educationalQualifications: formData.educationalQualifications,
        probationCompleted: formData.probationCompleted,
        isPromoted: formData.isPromoted,
        initialGradePay: formData.initialGradePay || formData.gradePay,
        isPwBD: formData.isPwBD,
        spouseGround: formData.spouseGround,
        hasQuarters: formData.hasQuarters,
        wantedZones: formData.wantedZones,
        wantedDivisions: formData.wantedDivisions.split(',').map((s) => s.trim()).filter(Boolean),
        wantedStations: formData.wantedStations.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
      };

      const { ok, data } = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!ok) {
        const firstIssue = data?.errors?.[0]?.message;
        setError(firstIssue || data?.message || 'Registration failed.');
        return;
      }

      localStorage.setItem('hrmsId', data.user.hrmsId);
      localStorage.setItem('token', data.token);
      setUser(data.user);
      setTransferRequest(data.transferRequest || null);
      onComplete();
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto bg-[#FFFDF9] rounded-3xl shadow-2xl border border-[#DFD2C0] overflow-hidden my-6">
      {/* Hero Top Bar */}
      <div className="forest-panel p-6 sm:p-8 text-[#FAF6EF] relative">
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="absolute top-5 right-5 w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            aria-label="Close authentication modal"
          >
            <X size={18} />
          </button>
        )}
        <div className="flex items-center gap-3 mb-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center">
            <TrainFront className="text-blue-300" size={24} />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight">IRMutual</h1>
            <p className="text-xs text-blue-200/80 font-medium">All 18 Indian Railways Zones • IREM Vol-I Para 226 Verified</p>
          </div>
        </div>
        {promptReason && (
          <div className="mt-3 p-3 rounded-xl bg-sky-500/20 border border-sky-300/30 text-xs text-sky-100 font-medium">
            {promptReason}
          </div>
        )}
        <div className="flex gap-2 mt-5 bg-white/10 p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); setRequireAdminPin(false); }}
            className={`px-5 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${mode === 'register' ? 'bg-white text-slate-900 shadow' : 'text-blue-100 hover:text-white'}`}
          >
            New Registration
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setRequireAdminPin(false); }}
            className={`px-5 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${mode === 'login' ? 'bg-white text-slate-900 shadow' : 'text-blue-100 hover:text-white'}`}
          >
            Sign In
          </button>
        </div>
      </div>

      <div className="p-6 sm:p-8">
        {error && (
          <div className="mb-6 p-4 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-sm flex items-start gap-2 font-medium">
            <AlertCircle size={18} className="shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-5 max-w-md mx-auto py-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">HRMS ID</label>
              <div className="relative">
                <UserIcon className="absolute left-3.5 top-3 text-slate-400" size={18} />
                <input
                  required
                  type="text"
                  value={loginHrms}
                  onChange={(e) => setLoginHrms(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10))}
                  placeholder="e.g. ABCXYZ"
                  className="w-full pl-11 pr-4 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none uppercase font-semibold tracking-wide"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 text-slate-400" size={18} />
                <input
                  required
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  disabled={requireAdminPin}
                  placeholder="Enter your password"
                  className="w-full pl-11 pr-4 py-2.5 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none disabled:bg-slate-100"
                />
              </div>
            </div>
            {requireAdminPin && (
              <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-black text-indigo-800 uppercase tracking-wider">
                  <ShieldCheck size={16} className="text-indigo-600" /> Admin 2-Factor Verification
                </div>
                <p className="text-xs text-indigo-700">
                  Enter your <strong>Admin Security PIN</strong> to complete sign-in.
                </p>
                <div className="relative">
                  <KeyRound className="absolute left-3.5 top-3 text-indigo-400" size={18} />
                  <input
                    required
                    autoFocus
                    type="password"
                    value={adminPin}
                    onChange={(e) => setAdminPin(e.target.value)}
                    placeholder="Enter Admin Security PIN"
                    className="w-full pl-11 pr-4 py-2.5 bg-white border border-indigo-300 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none font-bold tracking-widest"
                  />
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={loading}
              className="btn-shimmer w-full py-3 bg-[#0F4C4C] hover:bg-[#0A3939] text-[#FAF6EF] rounded-xl font-bold shadow-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              {loading ? 'Verifying...' : requireAdminPin ? 'Verify Admin PIN & Sign In' : 'Sign In Securely'}
            </button>
            <div className="text-center">
              <button
                type="button"
                onClick={() => {
                  setShowForgot((v) => !v);
                  setForgotErr('');
                  setForgotMsg('');
                }}
                className="text-xs font-bold text-[#0D6B5E] hover:underline cursor-pointer"
              >
                {showForgot ? 'Hide Password Recovery' : 'Forgot Password? Recover Account'}
              </button>
            </div>
            {showForgot && (
              <div className="p-4 rounded-2xl bg-[#F3EFE7] border border-[#0A2E2E]/15 space-y-2.5 text-left">
                <div className="text-xs font-extrabold text-[#0A2E2E] uppercase tracking-wider">
                  Self-Service Password Recovery
                </div>
                <p className="text-[11px] text-[#5C625F]">
                  Verify your HRMS ID, registered 10-digit mobile &amp; current zone to set a new password.
                </p>
                {forgotErr && <div className="text-xs text-rose-600 font-semibold">{forgotErr}</div>}
                {forgotMsg && <div className="text-xs text-emerald-700 font-semibold">{forgotMsg}</div>}
                <input
                  value={forgotForm.hrmsId}
                  onChange={(e) => setForgotForm((p) => ({ ...p, hrmsId: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) }))}
                  placeholder="HRMS ID"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs uppercase font-semibold"
                />
                <input
                  value={forgotForm.mobile}
                  onChange={(e) => setForgotForm((p) => ({ ...p, mobile: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                  placeholder="Registered 10-digit Mobile"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
                <select
                  value={forgotForm.currentZone}
                  onChange={(e) => setForgotForm((p) => ({ ...p, currentZone: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                >
                  {RAILWAY_ZONES.map((z) => (
                    <option key={z.name} value={z.name}>{z.name}</option>
                  ))}
                </select>
                <input
                  type="password"
                  value={forgotForm.newPassword}
                  onChange={(e) => setForgotForm((p) => ({ ...p, newPassword: e.target.value }))}
                  placeholder="New Password (min 8 chars)"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs"
                />
                <button
                  type="button"
                  onClick={handleForgotSubmit}
                  disabled={loading}
                  className="w-full py-2 rounded-xl bg-[#C85A26] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Reset Password
                </button>
              </div>
            )}
            <div className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-2">
              <ShieldCheck size={14} className="text-emerald-500" /> Encrypted sign-in &amp; employee privacy protection
            </div>
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-6">
            <div>
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                <span>Step {step} of 3</span>
                <span>{step === 1 ? 'Account & Service Details' : step === 2 ? 'Current Posting & Cadre' : 'Desired Transfer Zones'}</span>
              </div>
              <div className="flex gap-2">
                {[1, 2, 3].map((n) => (
                  <div key={n} className={`h-2 flex-1 rounded-full transition-colors ${step >= n ? 'bg-blue-600' : 'bg-slate-200'}`} />
                ))}
              </div>
            </div>

            {step === 1 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">HRMS ID *</label>
                    <input required name="hrmsId" value={formData.hrmsId} onChange={handleChange} placeholder="e.g. ABXCDE" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 uppercase font-semibold" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Full Name *</label>
                    <input required name="name" value={formData.name} onChange={handleChange} placeholder="As per Service Record" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Mobile Number (Private until mutual contact share) *</label>
                  <input required type="tel" name="mobile" value={formData.mobile} onChange={handleChange} maxLength={10} placeholder="10-digit Indian mobile number" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Create Password *</label>
                    <input required type="password" name="password" value={formData.password} onChange={handleChange} placeholder="Min 8 chars, letters + number" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Confirm Password *</label>
                    <input required type="password" name="confirmPassword" value={formData.confirmPassword} onChange={handleChange} placeholder="Re-enter password" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Category *</label>
                    <select name="category" value={formData.category} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {SOCIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Appointed Against</label>
                    <select name="appointedAgainstCategory" value={formData.appointedAgainstCategory} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {SOCIAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}{c === 'UR' ? ' (Merit/UR)' : ''}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Medical Category *</label>
                    <select name="medicalCategory" value={formData.medicalCategory} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {MEDICAL_CATEGORIES.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Current Zone (All 18 Zones) *</label>
                    <select name="zone" value={formData.zone} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {RAILWAY_ZONES.map((z) => <option key={z.code} value={z.name}>{z.name} ({z.code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Division *</label>
                    <select name="division" value={formData.division} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {divisionsForCurrentZone.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Station Code / HQ *</label>
                    <input required name="station" value={formData.station} onChange={handleChange} placeholder="e.g. NDLS, BCT, HWH" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 uppercase" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Department *</label>
                    <select name="department" value={formData.department} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {RAILWAY_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Post / Designation *</label>
                    <input required list="post-suggestions" name="post" value={formData.post} onChange={handleChange} placeholder="e.g. Station Master" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
                    <datalist id="post-suggestions">
                      {suggestedPosts.map((p) => <option key={p} value={p} />)}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Current Pay Level / GP *</label>
                    <select name="gradePay" value={formData.gradePay} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {PAY_LEVELS.map((p) => <option key={p.gradePay} value={p.gradePay}>{p.label}</option>)}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Recruitment Type</label>
                    <select name="recruitmentType" value={formData.recruitmentType} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {RECRUITMENT_TYPES.map((rt) => <option key={rt} value={rt}>{rt}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Initial Appointment GP</label>
                    <select name="initialGradePay" value={formData.initialGradePay} onChange={handleChange} className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white outline-none focus:ring-2 focus:ring-blue-500">
                      {PAY_LEVELS.map((p) => <option key={p.gradePay} value={p.gradePay}>{p.label}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">Educational Qualifications (for accurate reversion rule check)</label>
                  <div className="flex flex-wrap gap-2">
                    {QUALIFICATION_OPTIONS.map((q) => {
                      const active = formData.educationalQualifications.includes(q);
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => toggleQualification(q)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${active ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
                        >
                          {q}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {[
                    { name: 'probationCompleted', label: 'Probation Completed' },
                    { name: 'isPromoted', label: 'Promoted Employee' },
                    { name: 'isPwBD', label: 'PwBD Priority' },
                    { name: 'hasQuarters', label: 'Have Rly Quarters' },
                  ].map((item) => (
                    <label key={item.name} className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200 cursor-pointer">
                      <input type="checkbox" name={item.name} checked={(formData as any)[item.name]} onChange={handleChange} />
                      {item.label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-2">
                    Select Wanted Railway Zones * ({formData.wantedZones.length} selected)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-60 overflow-y-auto p-1 custom-scrollbar">
                    {RAILWAY_ZONES.map((z) => {
                      const selected = formData.wantedZones.includes(z.name);
                      return (
                        <button
                          key={z.code}
                          type="button"
                          onClick={() => toggleWantedZone(z.name)}
                          className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left text-xs font-bold transition-all ${selected ? 'bg-blue-600 text-white border-blue-600 shadow-sm' : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'}`}
                        >
                          <span className="truncate">{z.name}</span>
                          <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded ${selected ? 'bg-white/20' : 'bg-slate-100 text-slate-500'}`}>{z.code}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Preferred Divisions (Optional)</label>
                    <input name="wantedDivisions" value={formData.wantedDivisions} onChange={handleChange} placeholder="e.g. Jaipur, Ajmer, Kota" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Preferred Stations (Optional)</label>
                    <input name="wantedStations" value={formData.wantedStations} onChange={handleChange} placeholder="e.g. JP, AII, KOTA" className="w-full px-4 py-2.5 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 uppercase" />
                  </div>
                </div>
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-800 flex items-start gap-2.5">
                  <CheckCircle2 size={18} className="shrink-0 mt-0.5 text-emerald-600" />
                  <span>
                    <strong>Privacy Guarantee:</strong> Your mobile number is never displayed publicly. It is unlocked only when both you and a mutual transfer partner click "Share Contact".
                  </span>
                </div>
              </div>
            )}

            <div className="flex justify-between items-center pt-5 border-t border-slate-100">
              {step > 1 ? (
                <button type="button" onClick={() => { setStep(step - 1); setError(''); }} className="px-5 py-2.5 border border-slate-300 rounded-xl font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                  <ArrowLeft size={16} /> Back
                </button>
              ) : (
                <span className="text-xs text-slate-400">Already registered? Click Sign In above.</span>
              )}
              <button
                type="submit"
                disabled={loading}
                className="btn-shimmer px-7 py-2.5 bg-[#0F4C4C] hover:bg-[#0A3939] text-[#FAF6EF] rounded-xl font-bold shadow-lg transition-colors flex items-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {loading ? 'Creating account...' : step === 3 ? 'Complete Registration' : <>Next <ArrowRight size={16} /></>}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
