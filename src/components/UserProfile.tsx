import React, { useState, useEffect } from 'react';
import { useUser } from '../context/UserContext';
import { User, MapPin, Briefcase, Edit2, Check, X, FileText, ShieldCheck, AlertCircle, Download, KeyRound, PauseCircle, CheckCircle2, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import CoverLetterGenerator from './CoverLetterGenerator';
import { apiFetch, escapeHtml, openPrintableDocument } from '../lib/api';
import { downloadOrShareTransferPoster } from '../lib/posterGenerator';
import {
  RAILWAY_ZONES,
  RAILWAY_DEPARTMENTS,
  PAY_LEVELS,
  MEDICAL_CATEGORIES,
  RECRUITMENT_TYPES,
  SOCIAL_CATEGORIES,
  QUALIFICATION_OPTIONS,
  getDivisionsForZone,
  getPayLevelLabel,
} from '../data/railwayMasterData';

export default function UserProfile() {
  const { user, transferRequest, setUser, setTransferRequest } = useUser();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const buildInitialForm = () => ({
    name: user?.name || '',
    mobile: user?.mobile || '',
    zone: transferRequest?.zone || 'Northern Railway',
    division: transferRequest?.division || 'Delhi',
    station: transferRequest?.station || '',
    department: transferRequest?.department || 'Operating (Traffic)',
    post: transferRequest?.post || '',
    gradePay: transferRequest?.gradePay || '4200',
    category: transferRequest?.category || 'UR',
    appointedAgainstCategory: user?.appointedAgainstCategory || transferRequest?.category || 'UR',
    recruitmentType: user?.recruitmentType || 'Direct Recruitment (RRB/RRC)',
    medicalCategory: user?.medicalCategory || 'B1',
    educationalQualifications: user?.educationalQualifications || [],
    initialGradePay: user?.initialAppointment?.gradePay || transferRequest?.gradePay || '4200',
    probationCompleted: transferRequest?.probationCompleted ?? true,
    isPromoted: transferRequest?.currentStatus?.isPromoted ?? false,
    isPwBD: Boolean(user?.isPwBD),
    spouseGround: Boolean(user?.spouseGround),
    hasQuarters: Boolean(user?.hasQuarters),
    hasPendingVigilanceOrDAR: Boolean(user?.hasPendingVigilanceOrDAR),
    wantedZones: transferRequest?.wantedZones || [],
    wantedDivisions: (transferRequest?.wantedDivisions || []).join(', '),
    wantedStations: (transferRequest?.wantedStations || []).join(', '),
  });

  const [formData, setFormData] = useState(buildInitialForm);
  const [statusBusy, setStatusBusy] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwdBusy, setPwdBusy] = useState(false);

  const handleStatusChange = async (status: 'active' | 'paused' | 'completed') => {
    if (!user) return;
    setStatusBusy(true);
    try {
      const { ok, data } = await apiFetch(`/api/users/${user.hrmsId}/transfer-status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!ok) {
        toast.error(data?.message || 'Could not update listing status.');
        return;
      }
      if (data?.transferRequest) setTransferRequest(data.transferRequest);
      toast.success(data?.message || 'Listing status updated!');
    } finally {
      setStatusBusy(false);
    }
  };

  const handleDownloadPoster = async () => {
    if (!user || !transferRequest) return;
    try {
      await downloadOrShareTransferPoster({
        name: user.name,
        hrmsId: user.hrmsId,
        zone: transferRequest.zone,
        division: transferRequest.division,
        station: transferRequest.station,
        department: transferRequest.department,
        post: transferRequest.post,
        gradePay: transferRequest.gradePay,
        category: transferRequest.category,
        wantedZones: transferRequest.wantedZones || [],
        wantedDivisions: transferRequest.wantedDivisions || [],
        listingType: 'you',
      }, 'download');
      toast.success('Your shareable transfer poster PNG is downloaded!');
    } catch {
      toast.error('Could not generate poster PNG.');
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwdForm.newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    setPwdBusy(true);
    try {
      const { ok, data } = await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(pwdForm),
      });
      if (!ok) {
        toast.error(data?.message || 'Could not change password.');
        return;
      }
      setPwdForm({ currentPassword: '', newPassword: '' });
      toast.success(data?.message || 'Password updated!');
    } finally {
      setPwdBusy(false);
    }
  };

  useEffect(() => {
    setFormData(buildInitialForm());
  }, [user, transferRequest]);

  if (!user) return null;

  const divisions = getDivisionsForZone(formData.zone);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target;
    if (type === 'checkbox') {
      setFormData((p) => ({ ...p, [name]: (e.target as HTMLInputElement).checked }));
      return;
    }
    if (name === 'zone') {
      const divs = getDivisionsForZone(value);
      setFormData((p) => ({ ...p, zone: value, division: divs[0] || '' }));
      return;
    }
    setFormData((p) => ({ ...p, [name]: value }));
  };

  const toggleQual = (q: string) => {
    setFormData((p) => ({
      ...p,
      educationalQualifications: p.educationalQualifications.includes(q)
        ? p.educationalQualifications.filter((x) => x !== q)
        : [...p.educationalQualifications, q],
    }));
  };

  const toggleWantedZone = (z: string) => {
    setFormData((p) => ({
      ...p,
      wantedZones: p.wantedZones.includes(z) ? p.wantedZones.filter((x) => x !== z) : [...p.wantedZones, z],
    }));
  };

  const handleSave = async () => {
    setFeedback(null);
    if (formData.wantedZones.length === 0) {
      setFeedback({ type: 'err', text: 'Please select at least one wanted zone.' });
      return;
    }
    setLoading(true);
    try {
      const payload = {
        ...formData,
        wantedDivisions: formData.wantedDivisions.split(',').map((s) => s.trim()).filter(Boolean),
        wantedStations: formData.wantedStations.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
      };
      const { ok, data } = await apiFetch(`/api/users/${user.hrmsId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (!ok) {
        setFeedback({ type: 'err', text: data?.message || 'Failed to save changes.' });
        return;
      }
      setUser(data.user);
      setTransferRequest(data.transferRequest);
      setIsEditing(false);
      setFeedback({ type: 'ok', text: 'Profile updated successfully.' });
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving profile.' });
    } finally {
      setLoading(false);
    }
  };

  const handlePrintNOC = () => {
    const html = `
      <h1>Application for Mutual Transfer (IREM Vol-I Para 226)</h1>
      <div class="row"><span class="label">1. Name of Employee:</span> ${escapeHtml(user.name)}</div>
      <div class="row"><span class="label">2. HRMS ID:</span> ${escapeHtml(user.hrmsId)}</div>
      <div class="row"><span class="label">3. Category / Appointed Against:</span> ${escapeHtml(formData.category)} / ${escapeHtml(formData.appointedAgainstCategory)}</div>
      <div class="row"><span class="label">4. Medical Category:</span> ${escapeHtml(formData.medicalCategory)}</div>
      <div class="row"><span class="label">5. Present Posting:</span> ${escapeHtml(formData.station)}, ${escapeHtml(formData.division)} Division, ${escapeHtml(formData.zone)}</div>
      <div class="row"><span class="label">6. Department & Post:</span> ${escapeHtml(formData.department)} — ${escapeHtml(formData.post)} (${escapeHtml(getPayLevelLabel(formData.gradePay))})</div>
      <div class="box">
        I hereby declare that I am willing to go on mutual transfer to __________________________ on my own request. I unconditionally accept bottom seniority in the receiving unit and acknowledge that withdrawal after issue of transfer orders is strictly prohibited under RBE 131/2017 & 08/2019.
      </div>
      <div class="footer">
        <div>Date: ${escapeHtml(new Date().toLocaleDateString('en-IN'))}</div>
        <div>Signature of Employee</div>
      </div>
    `;
    openPrintableDocument(`NOC Application - ${user.hrmsId}`, html);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">My Profile</h1>
          <p className="text-slate-500 text-sm mt-0.5">Manage service record details & transfer preferences</p>
        </div>
        {!isEditing ? (
          <button
            onClick={() => { setIsEditing(true); setFeedback(null); }}
            className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold text-sm"
          >
            <Edit2 size={16} /> Edit Profile
          </button>
        ) : (
          <div className="flex gap-2">
            <button
              onClick={() => { setIsEditing(false); setFormData(buildInitialForm()); }}
              className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl font-bold text-sm"
              disabled={loading}
            >
              <X size={16} /> Cancel
            </button>
            <button
              onClick={handleSave}
              className="flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-bold text-sm shadow-lg"
              disabled={loading}
            >
              <Check size={16} /> {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>

      {feedback && (
        <div className={`p-3.5 rounded-xl border text-sm font-semibold flex items-center gap-2 ${feedback.type === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
          {feedback.type === 'ok' ? <ShieldCheck size={16} /> : <AlertCircle size={16} />}
          {feedback.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Overview */}
        <div className="lg:col-span-1 space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6 text-center">
            <div className="w-20 h-20 mx-auto bg-gradient-to-br from-blue-100 to-indigo-100 rounded-2xl flex items-center justify-center mb-4">
              <User size={36} className="text-blue-600" />
            </div>
            {!isEditing ? (
              <>
                <h2 className="text-xl font-bold text-slate-800 dark:text-white">{user.name}</h2>
                <p className="text-slate-500 text-sm font-medium">HRMS: {user.hrmsId}</p>
                <p className="text-slate-400 text-xs mt-1">📱 {user.mobile}</p>
                <div className={`inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase mt-3 ${user.isVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                  {user.status}
                </div>
                <button
                  onClick={handlePrintNOC}
                  className="w-full mt-6 py-2.5 bg-slate-900 dark:bg-blue-600 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 hover:opacity-90"
                >
                  <FileText size={16} /> Generate NOC Form
                </button>
              </>
            ) : (
              <div className="space-y-3 text-left mt-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Full Name</label>
                  <input name="name" value={formData.name} onChange={handleChange} className="w-full px-3 py-2 border border-slate-300 rounded-xl mt-1 text-sm" />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 uppercase">Mobile Number</label>
                  <input name="mobile" value={formData.mobile} onChange={handleChange} maxLength={10} className="w-full px-3 py-2 border border-slate-300 rounded-xl mt-1 text-sm" />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Details */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2 mb-5">
              <MapPin className="text-blue-500" size={18} /> Service & Posting Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <Field label="Zone" name="zone" value={formData.zone} isEditing={isEditing} onChange={handleChange} options={RAILWAY_ZONES.map((z) => ({ value: z.name, label: `${z.name} (${z.code})` }))} />
              <Field label="Division" name="division" value={formData.division} isEditing={isEditing} onChange={handleChange} options={divisions} />
              <Field label="Station / HQ" name="station" value={formData.station} isEditing={isEditing} onChange={handleChange} />
              <Field label="Department" name="department" value={formData.department} isEditing={isEditing} onChange={handleChange} options={[...RAILWAY_DEPARTMENTS]} />
              <Field label="Post / Designation" name="post" value={formData.post} isEditing={isEditing} onChange={handleChange} />
              <Field label="Current Pay Level / GP" name="gradePay" value={formData.gradePay} displayValue={getPayLevelLabel(formData.gradePay)} isEditing={isEditing} onChange={handleChange} options={PAY_LEVELS.map((p) => ({ value: p.gradePay, label: p.label }))} />
              <Field label="Category" name="category" value={formData.category} isEditing={isEditing} onChange={handleChange} options={[...SOCIAL_CATEGORIES]} />
              <Field label="Appointed Against" name="appointedAgainstCategory" value={formData.appointedAgainstCategory} isEditing={isEditing} onChange={handleChange} options={[...SOCIAL_CATEGORIES]} />
              <Field label="Recruitment Type" name="recruitmentType" value={formData.recruitmentType} isEditing={isEditing} onChange={handleChange} options={[...RECRUITMENT_TYPES]} />
              <Field label="Initial Appointment GP" name="initialGradePay" value={formData.initialGradePay} displayValue={getPayLevelLabel(formData.initialGradePay)} isEditing={isEditing} onChange={handleChange} options={PAY_LEVELS.map((p) => ({ value: p.gradePay, label: p.label }))} />
              <Field label="Medical Category" name="medicalCategory" value={formData.medicalCategory} isEditing={isEditing} onChange={handleChange} options={[...MEDICAL_CATEGORIES]} />
            </div>

            <div className="mt-5">
              <div className="text-[11px] font-bold text-slate-400 uppercase mb-2">Educational Qualifications</div>
              <div className="flex flex-wrap gap-2">
                {isEditing
                  ? QUALIFICATION_OPTIONS.map((q) => (
                    <button key={q} type="button" onClick={() => toggleQual(q)} className={`px-3 py-1 rounded-lg text-xs font-bold border ${formData.educationalQualifications.includes(q) ? 'bg-blue-600 text-white border-blue-600' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                      {q}
                    </button>
                  ))
                  : formData.educationalQualifications.length > 0
                    ? formData.educationalQualifications.map((q) => (
                      <span key={q} className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold">{q}</span>
                    ))
                    : <span className="text-xs text-slate-400">Not added yet</span>}
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {[
                { name: 'probationCompleted', label: 'Probation Completed' },
                { name: 'isPromoted', label: 'Promotee' },
                { name: 'isPwBD', label: 'PwBD Priority' },
                { name: 'spouseGround', label: 'Spouse Ground' },
                { name: 'hasQuarters', label: 'Railway Quarters' },
                { name: 'hasPendingVigilanceOrDAR', label: 'Pending Vigilance/D&AR' },
              ].map((item) => (
                <label key={item.name} className={`flex items-center gap-2 p-2.5 rounded-xl border font-semibold ${isEditing ? 'cursor-pointer border-slate-200 bg-slate-50 dark:bg-slate-800' : 'border-transparent bg-slate-50/70 dark:bg-slate-800/50'}`}>
                  <input type="checkbox" disabled={!isEditing} name={item.name} checked={(formData as any)[item.name]} onChange={handleChange} />
                  <span className="text-slate-700 dark:text-slate-200">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm p-6">
            <h3 className="text-base font-bold text-slate-800 dark:text-white flex items-center gap-2 mb-5">
              <Briefcase className="text-indigo-500" size={18} /> Transfer Preferences
            </h3>
            <div className="space-y-4">
              <div>
                <div className="text-[11px] font-bold text-slate-400 uppercase mb-2">Wanted Zones ({formData.wantedZones.length})</div>
                {isEditing ? (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-1 custom-scrollbar">
                    {RAILWAY_ZONES.map((z) => {
                      const active = formData.wantedZones.includes(z.name);
                      return (
                        <button key={z.code} type="button" onClick={() => toggleWantedZone(z.name)} className={`px-2.5 py-2 rounded-lg text-xs font-bold border text-left truncate ${active ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-700 border-slate-200'}`}>
                          {z.name} ({z.code})
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {formData.wantedZones.map((z) => (
                      <span key={z} className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-lg text-xs font-bold border border-indigo-100">{z}</span>
                    ))}
                  </div>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-4 text-sm">
                <Field label="Wanted Divisions (comma separated)" name="wantedDivisions" value={formData.wantedDivisions} isEditing={isEditing} onChange={handleChange} />
                <Field label="Wanted Stations (comma separated)" name="wantedStations" value={formData.wantedStations} isEditing={isEditing} onChange={handleChange} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Listing Lifecycle Status & Viral Poster Export */}
      {transferRequest && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
              Listing Visibility Status
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'active', label: 'Active (Live)', icon: PlayCircle, activeCls: 'bg-emerald-600 text-white border-emerald-600' },
                  { id: 'paused', label: 'Paused', icon: PauseCircle, activeCls: 'bg-amber-500 text-white border-amber-500' },
                  { id: 'completed', label: 'Transfer Completed', icon: CheckCircle2, activeCls: 'bg-[#0A2E2E] text-white border-[#0A2E2E]' },
                ] as const
              ).map((s) => {
                const currentStatus = (transferRequest as any).transferStatus || (transferRequest.isActive ? 'active' : 'paused');
                const isSelected = currentStatus === s.id;
                const Icon = s.icon;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={statusBusy}
                    onClick={() => handleStatusChange(s.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                      isSelected
                        ? s.activeCls
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon size={14} /> {s.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadPoster}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C85A26] hover:opacity-90 text-white text-xs font-extrabold cursor-pointer shrink-0"
          >
            <Download size={15} /> Download My Poster (PNG)
          </button>
        </div>
      )}

      {/* Change Password Card */}
      <form
        onSubmit={handlePasswordChange}
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-sm space-y-3"
      >
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800 dark:text-white">
          <KeyRound size={17} className="text-[#0D6B5E]" /> Change Account Password
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="password"
            required
            value={pwdForm.currentPassword}
            onChange={(e) => setPwdForm((p) => ({ ...p, currentPassword: e.target.value }))}
            placeholder="Current Password"
            className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none"
          />
          <input
            type="password"
            required
            value={pwdForm.newPassword}
            onChange={(e) => setPwdForm((p) => ({ ...p, newPassword: e.target.value }))}
            placeholder="New Password (min 8 chars)"
            className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm outline-none"
          />
          <button
            type="submit"
            disabled={pwdBusy}
            className="py-2.5 px-4 rounded-xl bg-[#0A2E2E] hover:bg-[#0D6B5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {pwdBusy ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>

      <CoverLetterGenerator />
    </div>
  );
}

function Field({ label, name, value, displayValue, isEditing, onChange, options }: any) {
  return (
    <div>
      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">{label}</label>
      {isEditing ? (
        options ? (
          <select name={name} value={value} onChange={onChange} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl outline-none text-sm font-medium">
            {options.map((opt: any) => (
              <option key={opt.value || opt} value={opt.value || opt}>{opt.label || opt}</option>
            ))}
          </select>
        ) : (
          <input name={name} value={value} onChange={onChange} className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl outline-none text-sm font-medium" />
        )
      ) : (
        <div className="font-bold text-slate-800 dark:text-white">{displayValue || value || '—'}</div>
      )}
    </div>
  );
}
