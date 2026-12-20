import { useRef, useState } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Printer,
  Image as ImageIcon,
  Pill,
  CalendarClock,
  Footprints,
  ShoppingCart,
  Camera,
  Users,
} from 'lucide-react';
import type {
  AccessibilityProfile,
  DailyTaskItem,
  GroceryItem,
  PriorityDomainId,
} from '../types/accessibility';
import {
  MITOS_MODES,
  PRIORITY_DOMAINS,
  getTodayIsoDate,
} from '../utils/mitosModes';
import { exportScheduleToA4Pdf } from '../utils/syncService';
import { notifyTodoOutcome } from '../utils/hfaClient';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { ReadAloudButton } from './ReadAloudButton';

interface FullScheduleViewProps {
  profile: AccessibilityProfile;
  onUpdateProfile: (patch: Partial<AccessibilityProfile>) => void;
  onRecordAchievement: (label: string, kind: 'task' | 'med') => void;
  onBreakDownInStepView: (taskTitle: string) => void;
}

const QUICK_GROCERY_PRESETS = ['Γάλα', 'Ψωμί', 'Αυγά', 'Φρούτα', 'Γιαούρτι', 'Πάνες / Χαρτικά'];

export function FullScheduleView({
  profile,
  onUpdateProfile,
  onRecordAchievement,
  onBreakDownInStepView,
}: FullScheduleViewProps) {
  const modeMeta = MITOS_MODES[profile.mode] || MITOS_MODES.general;
  const isParentsMode = profile.mode === 'parents';
  const todayIso = getTodayIsoDate();

  const [activeSection, setActiveSection] = useState<'schedule' | 'grocery'>('schedule');

  // Schedule form state
  const [newTitle, setNewTitle] = useState('');
  const [newTimeSlot, setNewTimeSlot] = useState('');
  const [newDomain, setNewDomain] = useState<PriorityDomainId>(
    profile.priorities[0] || 'home'
  );
  const [newPhotoUrl, setNewPhotoUrl] = useState<string | undefined>(undefined);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Shared Grocery List state (Parents «Οικογενειακή Λίστα» + available to all)
  const [groceryName, setGroceryName] = useState('');
  const [groceryQty, setGroceryQty] = useState('');
  const [groceryPhotoUrl, setGroceryPhotoUrl] = useState<string | undefined>(undefined);
  const groceryFileRef = useRef<HTMLInputElement | null>(null);
  const groceryCameraRef = useRef<HTMLInputElement | null>(null);

  const readImageFile = (file: File | undefined, cb: (url: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTitle.trim();
    if (!clean) return;

    const item: DailyTaskItem = {
      id: `sched-${Date.now()}`,
      title: clean,
      priority: 'normal',
      domain: newDomain,
      timeSlot: newTimeSlot.trim() || undefined,
      estimatedMinutes: 15,
      status: 'pending',
      photoDataUrl: newPhotoUrl,
      createdAt: new Date().toISOString(),
    };

    onUpdateProfile({ dailyTasks: [item, ...profile.dailyTasks] });
    setNewTitle('');
    setNewTimeSlot('');
    setNewPhotoUrl(undefined);
    setStatusNote('Η εργασία προστέθηκε στο πρόγραμμα.');
  };

  const handleAddGrocery = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = groceryName.trim();
    if (!clean) return;
    const item: GroceryItem = {
      id: `groc-${Date.now()}`,
      name: clean,
      quantity: groceryQty.trim() || undefined,
      checked: false,
      photoDataUrl: groceryPhotoUrl,
      addedBy: profile.account?.displayName || 'Οικογένεια',
      createdAt: new Date().toISOString(),
    };
    onUpdateProfile({ groceryItems: [item, ...(profile.groceryItems || [])] });
    setGroceryName('');
    setGroceryQty('');
    setGroceryPhotoUrl(undefined);
  };

  const toggleGroceryChecked = (id: string) => {
    const next = (profile.groceryItems || []).map((g) =>
      g.id === id ? { ...g, checked: !g.checked } : g
    );
    onUpdateProfile({ groceryItems: next });
  };

  const deleteGrocery = (id: string) => {
    onUpdateProfile({
      groceryItems: (profile.groceryItems || []).filter((g) => g.id !== id),
    });
  };

  const toggleTaskDone = (task: DailyTaskItem) => {
    const nextStatus = task.status === 'done' ? 'pending' : 'done';
    const nextTasks = profile.dailyTasks.map((t) =>
      t.id === task.id
        ? {
            ...t,
            status: nextStatus as DailyTaskItem['status'],
            completedAt: nextStatus === 'done' ? new Date().toISOString() : undefined,
          }
        : t
    );
    onUpdateProfile({ dailyTasks: nextTasks });
    if (nextStatus === 'done') {
      onRecordAchievement(task.title, task.isCritical ? 'med' : 'task');
      notifyTodoOutcome(true);
    }
  };

  const toggleMedTakenToday = (medId: string, medName: string) => {
    const nextMeds = profile.medications.map((m) => {
      if (m.id !== medId) return m;
      const already = (m.takenDates || []).includes(todayIso);
      return {
        ...m,
        takenDates: already
          ? m.takenDates.filter((d) => d !== todayIso)
          : [...(m.takenDates || []), todayIso],
      };
    });
    onUpdateProfile({ medications: nextMeds });
    onRecordAchievement(`Φάρμακο: ${medName}`, 'med');
  };

  const deleteTask = (task: DailyTaskItem) => {
    if (task.isCritical) return;
    onUpdateProfile({
      dailyTasks: profile.dailyTasks.filter((t) => t.id !== task.id),
    });
    notifyTodoOutcome(false);
  };

  const moveBetweenTodayAndTomorrow = (task: DailyTaskItem) => {
    if (task.isCritical) return;
    const nextStatus = task.status === 'tomorrow' ? 'pending' : 'tomorrow';
    onUpdateProfile({
      dailyTasks: profile.dailyTasks.map((t) =>
        t.id === task.id ? { ...t, status: nextStatus } : t
      ),
    });
  };

  const todayTasks = profile.dailyTasks.filter((t) => t.status !== 'tomorrow');
  const tomorrowTasks = profile.dailyTasks.filter((t) => t.status === 'tomorrow');
  const groceries = profile.groceryItems || [];

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-5 pt-2 pb-10 space-y-6 text-left">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
            {modeMeta.buttons.scheduleView}
          </h1>
          <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {isParentsMode
              ? 'Οικογενειακό πρόγραμμα, κοινή λίστα σούπερ μάρκετ με φωτογραφίες προϊόντων & A4 PDF.'
              : 'Όλες οι εργασίες, τα κρίσιμα φάρμακα και οι φωτογραφίες σε μία καθαρή προβολή.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => exportScheduleToA4Pdf(profile)}
          className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl text-sm font-extrabold cursor-pointer min-h-[48px] border"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--brand-ink)',
          }}
        >
          <Printer className="w-4 h-4" aria-hidden="true" />
          <span>Εκτύπωση A4 PDF</span>
        </button>
      </div>

      {/* Parents Mode (and optional for others): Switcher between Schedule & Shared Grocery List with Product Photos */}
      {isParentsMode && (
        <div
          role="tablist"
          aria-label="Ενότητες Οικογενειακής Λίστας"
          className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl"
          style={{ backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'schedule'}
            onClick={() => setActiveSection('schedule')}
            className="min-h-[54px] px-3 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: activeSection === 'schedule' ? 'var(--bg-surface)' : 'transparent',
              color: activeSection === 'schedule' ? 'var(--brand-ink)' : 'var(--text-secondary)',
            }}
          >
            <CalendarClock className="w-4 h-4" />
            <span>Πρόγραμμα ({todayTasks.length})</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSection === 'grocery'}
            onClick={() => setActiveSection('grocery')}
            className="min-h-[54px] px-3 rounded-xl text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            style={{
              backgroundColor: activeSection === 'grocery' ? 'var(--bg-surface)' : 'transparent',
              color: activeSection === 'grocery' ? 'var(--brand-ink)' : 'var(--text-secondary)',
            }}
          >
            <ShoppingCart className="w-4 h-4" />
            <span>Σούπερ Μάρκετ ({groceries.length})</span>
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* SHARED GROCERY LIST WITH PRODUCT PHOTOS (Parents Button 3)        */}
      {/* ================================================================= */}
      {isParentsMode && activeSection === 'grocery' && (
        <section className="space-y-4">
          <form
            onSubmit={handleAddGrocery}
            className="p-5 rounded-[26px] border space-y-3.5 shadow-xs"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-5 h-5" style={{ color: 'var(--brand-ink)' }} />
                <h2 className="text-base font-extrabold" style={{ color: 'var(--brand-ink)' }}>
                  Κοινή Λίστα Σούπερ Μάρκετ με Φωτογραφίες Προϊόντων
                </h2>
              </div>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-900">
                <Users className="w-3 h-3" /> Κοινή
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_GROCERY_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGroceryName(preset)}
                  className="px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                >
                  + {preset}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={groceryName}
                onChange={(e) => setGroceryName(e.target.value)}
                placeholder="Προϊόν (π.χ. Γάλα χωρίς λακτόζη)"
                className="flex-1 px-4 py-3 rounded-2xl border text-base"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              />
              <VoiceRecorderButton
                variant="green-pill"
                label="Φωνή"
                onTranscript={(t) => setGroceryName((p) => (p ? `${p} ${t}` : t))}
              />
            </div>

            <input
              type="text"
              value={groceryQty}
              onChange={(e) => setGroceryQty(e.target.value)}
              placeholder="Ποσότητα / Μάρκα (π.χ. 2 συσκευασίες)"
              className="w-full px-4 py-2.5 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
            />

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={groceryCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => readImageFile(e.target.files?.[0], setGroceryPhotoUrl)}
              />
              <input
                ref={groceryFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => readImageFile(e.target.files?.[0], setGroceryPhotoUrl)}
              />
              <button
                type="button"
                onClick={() => groceryCameraRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold border cursor-pointer min-h-[44px]"
                style={{ backgroundColor: 'var(--tile-study-bg)', color: 'var(--tile-study-sub)', borderColor: 'var(--border-hairline)' }}
              >
                <Camera className="w-4 h-4" />
                <span>Φωτό προϊόντος (Κάμερα)</span>
              </button>
              <button
                type="button"
                onClick={() => groceryFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border cursor-pointer min-h-[44px]"
                style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
              >
                <ImageIcon className="w-4 h-4" />
                <span>Από τη συλλογή</span>
              </button>
            </div>

            {groceryPhotoUrl && (
              <img
                src={groceryPhotoUrl}
                alt="Φωτογραφία προϊόντος"
                className="w-24 h-24 rounded-2xl object-cover border"
                style={{ borderColor: 'var(--border-hairline)' }}
              />
            )}

            <button
              type="submit"
              className="w-full min-h-[80px] rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Plus className="w-5 h-5" />
              <span>Προσθήκη στη Λίστα Σούπερ Μάρκετ</span>
            </button>
          </form>

          {groceries.length === 0 ? (
            <div
              className="p-5 rounded-2xl border text-sm font-semibold"
              style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              Η κοινή λίστα σούπερ μάρκετ είναι άδεια. Πρόσθεσε προϊόντα με φωτογραφία για να βρίσκει κάθε μέλος ακριβώς το σωστό!
            </div>
          ) : (
            <div className="space-y-2.5">
              {groceries.map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-2xl border flex items-center justify-between gap-3"
                  style={{
                    backgroundColor: g.checked ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    opacity: g.checked ? 0.75 : 1,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleGroceryChecked(g.id)}
                    className="flex-1 flex items-center gap-3 text-left cursor-pointer min-w-0"
                  >
                    <span
                      className="w-9 h-9 rounded-xl border-2 flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: g.checked ? 'var(--tile-guide-sub)' : 'transparent',
                        borderColor: g.checked ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                        color: '#FFFFFF',
                      }}
                    >
                      {g.checked && <Check className="w-5 h-5" />}
                    </span>
                    {g.photoDataUrl && (
                      <img
                        src={g.photoDataUrl}
                        alt={g.name}
                        className="w-16 h-16 rounded-xl object-cover border shrink-0"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      />
                    )}
                    <div className="min-w-0">
                      <div className={`font-extrabold text-base ${g.checked ? 'line-through' : ''}`}>
                        {g.name}
                      </div>
                      <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {g.quantity ? `${g.quantity} · ` : ''}
                        Προστέθηκε από {g.addedBy || 'Οικογένεια'}
                      </div>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <ReadAloudButton compact text={`${g.name} ${g.quantity || ''}`} label="Άκουσε" />
                    <button
                      type="button"
                      onClick={() => deleteGrocery(g.id)}
                      aria-label="Διαγραφή προϊόντος"
                      className="p-2 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ================================================================= */}
      {/* FULL SCHEDULE & CRITICAL MEDS SECTION                             */}
      {/* ================================================================= */}
      {(!isParentsMode || activeSection === 'schedule') && (
        <>
          <form
            onSubmit={handleAddTask}
            className="p-5 rounded-[26px] border space-y-3.5 shadow-xs"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
          >
            <div className="text-sm font-extrabold" style={{ color: 'var(--brand-ink)' }}>
              Προσθήκη νέας εργασίας
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Τι θέλεις να προσθέσεις;"
                className="flex-1 px-4 py-3 rounded-2xl border text-base"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <VoiceRecorderButton
                variant="green-pill"
                label="Φωνή"
                onTranscript={(t) => setNewTitle((p) => (p ? `${p} ${t}` : t))}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={newTimeSlot}
                onChange={(e) => setNewTimeSlot(e.target.value)}
                placeholder="Ώρα (π.χ. 17:00)"
                className="px-3.5 py-2.5 rounded-xl border text-sm"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              />
              <select
                value={newDomain}
                onChange={(e) => setNewDomain(e.target.value as PriorityDomainId)}
                aria-label="Κατηγορία προτεραιότητας"
                className="px-3.5 py-2.5 rounded-xl border text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                {profile.priorities.map((pid) => (
                  <option key={pid} value={pid}>
                    {PRIORITY_DOMAINS[pid]?.label || pid}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => readImageFile(e.target.files?.[0], setNewPhotoUrl)}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer min-h-[42px]"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                <ImageIcon className="w-4 h-4" />
                <span>{newPhotoUrl ? 'Αλλαγή φωτογραφίας' : 'Προσθήκη φωτογραφίας'}</span>
              </button>

              {profile.homePhotos.slice(0, 3).map((hp) => (
                <button
                  key={hp.id}
                  type="button"
                  onClick={() => setNewPhotoUrl(hp.dataUrl)}
                  className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
                  style={{
                    backgroundColor: newPhotoUrl === hp.dataUrl ? 'var(--tile-guide-bg)' : 'var(--bg-subtle)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Φωτό: {hp.label}
                </button>
              ))}
            </div>

            {newPhotoUrl && (
              <img
                src={newPhotoUrl}
                alt="Προεπισκόπηση"
                className="w-20 h-20 rounded-xl object-cover border"
                style={{ borderColor: 'var(--border-hairline)' }}
              />
            )}

            <button
              type="submit"
              className="w-full min-h-[80px] rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
            >
              <Plus className="w-5 h-5" />
              <span>Προσθήκη στο πρόγραμμα</span>
            </button>

            {statusNote && (
              <p className="text-xs font-bold" style={{ color: 'var(--tile-guide-sub)' }}>
                {statusNote}
              </p>
            )}
          </form>

          {/* Group 1: CRITICAL Medications */}
          {profile.medications.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-base font-extrabold flex items-center gap-2 text-red-700 dark:text-red-400">
                <Pill className="w-5 h-5" />
                <span>Κρίσιμα Φάρμακα (Δεν αναβάλλονται αυτόματα)</span>
              </h2>
              {profile.medications.map((med) => {
                const taken = (med.takenDates || []).includes(todayIso);
                return (
                  <div
                    key={med.id}
                    className="p-4 rounded-2xl border-2 flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: taken ? 'var(--tile-guide-bg)' : '#FEF2F2',
                      borderColor: taken ? 'var(--tile-guide-sub)' : '#EF4444',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {med.photoDataUrl && (
                        <img
                          src={med.photoDataUrl}
                          alt={med.name}
                          className="w-14 h-14 rounded-xl object-cover border shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-extrabold text-base text-[#1f1b24]">{med.name}</div>
                        <div className="text-xs font-bold text-[#524763]">{med.timeOrContext}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <ReadAloudButton compact text={`Κρίσιμο φάρμακο ${med.name}, ${med.timeOrContext}`} label="Άκουσε" />
                      <button
                        type="button"
                        onClick={() => toggleMedTakenToday(med.id, med.name)}
                        className="px-4 py-2.5 rounded-2xl text-sm font-extrabold cursor-pointer min-h-[48px]"
                        style={{
                          backgroundColor: taken ? '#15803D' : '#DC2626',
                          color: '#FFFFFF',
                        }}
                      >
                        {taken ? 'Πήρα ✓' : 'Το πήρα'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* Group 2: Today's Tasks */}
          <section className="space-y-2.5">
            <h2 className="text-base font-extrabold flex items-center gap-2" style={{ color: 'var(--brand-ink)' }}>
              <CalendarClock className="w-5 h-5" />
              <span>Σημερινό Πρόγραμμα ({todayTasks.length})</span>
            </h2>

            {todayTasks.length === 0 ? (
              <div
                className="p-5 rounded-2xl border text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                Δεν υπάρχουν ακόμη εργασίες για σήμερα. Πρόσθεσε μία παραπάνω!
              </div>
            ) : (
              todayTasks.map((task) => {
                const done = task.status === 'done';
                return (
                  <div
                    key={task.id}
                    className="p-4 rounded-2xl border flex flex-col gap-3"
                    style={{
                      backgroundColor: done ? 'var(--bg-subtle)' : 'var(--bg-surface)',
                      borderColor: 'var(--border-hairline)',
                      opacity: done ? 0.8 : 1,
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleTaskDone(task)}
                        aria-label={done ? 'Αναίρεση ολοκλήρωσης' : 'Ολοκλήρωση εργασίας'}
                        className="w-10 h-10 rounded-xl border-2 flex items-center justify-center shrink-0 cursor-pointer"
                        style={{
                          backgroundColor: done ? 'var(--tile-guide-sub)' : 'transparent',
                          borderColor: done ? 'var(--tile-guide-sub)' : 'var(--border-hairline)',
                          color: '#FFFFFF',
                        }}
                      >
                        {done && <Check className="w-5 h-5" />}
                      </button>

                      {task.photoDataUrl && (
                        <img
                          src={task.photoDataUrl}
                          alt={task.title}
                          className="w-12 h-12 rounded-xl object-cover border shrink-0"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        />
                      )}

                      <div className="flex-1 min-w-0">
                        <div
                          className={`font-extrabold text-base ${done ? 'line-through' : ''}`}
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {task.title}
                        </div>
                        <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                          {task.domain ? PRIORITY_DOMAINS[task.domain]?.label : 'Γενικό'}
                          {task.timeSlot ? ` · ${task.timeSlot}` : ''} · ~{task.estimatedMinutes} λεπτά
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pl-12">
                      <ReadAloudButton compact text={task.title} label="Άκουσε" />
                      {!done && (
                        <button
                          type="button"
                          onClick={() => onBreakDownInStepView(task.title)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
                          style={{ backgroundColor: 'var(--tile-guide-bg)', color: 'var(--tile-guide-sub)' }}
                        >
                          <Footprints className="w-3.5 h-3.5" />
                          <span>Βήμα-Βήμα</span>
                        </button>
                      )}
                      {!task.isCritical && !done && (
                        <button
                          type="button"
                          onClick={() => moveBetweenTodayAndTomorrow(task)}
                          className="px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-hairline)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Για αύριο
                        </button>
                      )}
                      {!task.isCritical && (
                        <button
                          type="button"
                          onClick={() => deleteTask(task)}
                          aria-label="Διαγραφή εργασίας"
                          className="ml-auto p-2 rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* Group 3: Parking Lot («Για αύριο») */}
          {tomorrowTasks.length > 0 && (
            <section className="space-y-2.5">
              <h2 className="text-base font-extrabold" style={{ color: 'var(--text-secondary)' }}>
                Για αύριο / Parking Lot ({tomorrowTasks.length})
              </h2>
              {tomorrowTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-3.5 rounded-2xl border flex items-center justify-between gap-2"
                  style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
                >
                  <span className="text-sm font-bold">{task.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveBetweenTodayAndTomorrow(task)}
                      className="px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--accent-text)' }}
                    >
                      Φέρε σήμερα
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTask(task)}
                      aria-label="Διαγραφή"
                      className="p-1.5 text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}
