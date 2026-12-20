import { useEffect } from 'react';
import { AlertTriangle, FileText, X } from 'lucide-react';

interface PrivacyPolicyModalProps {
  open: boolean;
  onClose: () => void;
}

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mitos-privacy-policy-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-[28px] border shadow-xl flex flex-col overflow-hidden text-left"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)',
        }}
      >
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <FileText className="w-5 h-5 shrink-0" style={{ color: 'var(--brand-ink)' }} aria-hidden="true" />
            <h2
              id="mitos-privacy-policy-title"
              className="text-lg sm:text-xl font-extrabold font-display"
              style={{ color: 'var(--brand-ink)' }}
            >
              Πολιτική Απορρήτου
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Κλείσιμο Πολιτικής Απορρήτου"
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 text-sm leading-relaxed">
          {/* Mandatory Draft Legal Review Notice */}
          <div
            role="note"
            className="p-4 rounded-2xl border-2 flex items-start gap-3"
            style={{
              backgroundColor: 'var(--status-alert-bg)',
              borderColor: 'var(--status-alert)',
              color: 'var(--status-alert)',
            }}
          >
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1 text-xs sm:text-sm font-bold">
              <div>ΠΡΟΣΧΕΔΙΟ — ΑΠΑΙΤΕΙΤΑΙ ΝΟΜΙΚΟΣ ΕΛΕΓΧΟΣ</div>
              <p className="font-semibold">
                Το παρόν κείμενο αποτελεί απλό προσχέδιο Πολιτικής Απορρήτου και πρέπει να ελεγχθεί
                και να οριστικοποιηθεί από νομικό σύμβουλο (συμμόρφωση GDPR / ευαίσθητα δεδομένα
                προσβασιμότητας και ανηλίκων) πριν από τη δημόσια διάθεση της εφαρμογής.
              </p>
            </div>
          </div>

          <section className="space-y-1.5">
            <h3 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              1. Ποια δεδομένα αποθηκεύονται
            </h3>
            <p style={{ color: 'var(--text-secondary)' }}>
              Για τη λειτουργία του Μίτου αποθηκεύονται <strong>τοπικά στη συσκευή σου</strong> (στον
              browser μέσω localStorage / IndexedDB):
            </p>
            <ul className="list-disc pl-5 space-y-1" style={{ color: 'var(--text-secondary)' }}>
              <li>Στοιχεία προφίλ: όνομα χρήστη, email και κρυπτογραφημένο αποτύπωμα κωδικού.</li>
              <li>
                Προφίλ προσβασιμότητας &amp; ανάγνωσης: επιλεγμένη λειτουργία (version), μέγεθος
                γραμματοσειράς, αντίθεση/θέμα, προτιμήσεις γλώσσας και ρυθμίσεις φωνητικής ανάγνωσης.
              </li>
              <li>
                Καθημερινή οργάνωση: προτεραιότητες, εβδομαδιαίο πρόγραμμα, επαναλαμβανόμενες
                υπενθυμίσεις, φάρμακα (εφόσον τα καταχωρήσεις), επαφές SOS και φωτογραφίες/σύμβολα
                που ανεβάζεις.
              </li>
            </ul>
            <p style={{ color: 'var(--text-secondary)' }}>
              Δεν λειτουργεί κεντρική βάση δεδομένων χρηστών για το προφίλ σου· τα στοιχεία παραμένουν
              τοπικά στη συσκευή σου.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              2. Αποστολή δεδομένων στο Google Gemini (AI &amp; Φωνητική Ανάγνωση)
            </h3>
            <p style={{ color: 'var(--text-secondary)' }}>
              Όταν χρησιμοποιείς τις λειτουργίες τεχνητής νοημοσύνης (διάσπαση βημάτων, κάρτες
              ανάγνωσης/μελέτης, τεστάκια, επίλυση ασκήσεων, προτεραιοποίηση, πρόγραμμα, Buddy,
              υπαγόρευση ή φωνητική ανάγνωση), το κείμενο, οι φωτογραφίες, τα αρχεία PDF, ο ήχος και
              οι λειτουργικές ρυθμίσεις προσβασιμότητας που σχετίζονται με το αίτημα αποστέλλονται
              μέσω του διακομιστή μας στην υπηρεσία <strong>Gemini API της Google</strong> για να
              παραχθεί η απάντηση ή ο ήχος.
            </p>
            <p style={{ color: 'var(--text-secondary)' }}>
              Ο διακομιστής διατηρεί μόνο προσωρινή μνήμη cache στη RAM (έως 30 λεπτά για απαντήσεις
              AI και έως 24 ώρες για παραγόμενο ήχο φωνητικής ανάγνωσης) ώστε να αποφεύγονται
              περιττές επαναλαμβανόμενες κλήσεις. Από τις ρυθμίσεις Απορρήτου μπορείς να ενεργοποιήσεις
              ανά πάσα στιγμή τη <strong>«Λειτουργία μόνο τοπικά»</strong> για να διακόπτεται κάθε
              αποστολή προς το Gemini.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              3. Ευαίσθητα δεδομένα &amp; ασφαλής χρήση
            </h3>
            <p style={{ color: 'var(--text-secondary)' }}>
              Οι ρυθμίσεις προσβασιμότητας και οι υπενθυμίσεις φαρμάκων ενδέχεται να συνιστούν
              ευαίσθητα προσωπικά δεδομένα. Η επεξεργασία γίνεται αποκλειστικά με τη ρητή συγκατάθεσή
              σου (ή του γονέα/φροντιστή για ανήλικους χρήστες) και μόνο για την παροχή της
              εξατομικευμένης βοήθειας. Ο Μίτος δεν αποτελεί ιατρική συσκευή και δεν παρέχει
              διαγνώσεις. Συνιστάται να μην εισάγεις ΑΜΚΑ, ΑΦΜ, τραπεζικά στοιχεία ή κωδικούς στα
              πεδία κειμένου που στέλνονται στο AI.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              4. Τα δικαιώματά σου (GDPR)
            </h3>
            <p style={{ color: 'var(--text-secondary)' }}>
              Έχεις δικαίωμα πρόσβασης, διόρθωσης, ανάκλησης συγκατάθεσης και πλήρους διαγραφής των
              δεδομένων σου ανά πάσα στιγμή. Μέσα από την ενότητα{' '}
              <strong>Απόρρητο &amp; Δεδομένα</strong> μπορείς να καθαρίσεις τα τοπικά δεδομένα, να
              διαγράψεις τυχόν ψευδωνυμοποιημένο ιστορικό HFA-Safe ή να κάνεις πλήρη επαναφορά της
              εφαρμογής.
            </p>
          </section>

          <section className="space-y-1.5">
            <h3 className="text-base font-extrabold font-display" style={{ color: 'var(--brand-ink)' }}>
              5. Υπεύθυνος Επεξεργασίας &amp; Επικοινωνία
            </h3>
            <p style={{ color: 'var(--text-secondary)' }}>
              [Να συμπληρωθεί πριν την κυκλοφορία: Επωνυμία/Ονοματεπώνυμο Υπεύθυνου Επεξεργασίας,
              διεύθυνση και email επικοινωνίας για αιτήματα απορρήτου.]
            </p>
          </section>
        </div>

        <div
          className="px-5 py-3.5 border-t flex justify-end shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-6 rounded-full text-sm font-extrabold cursor-pointer"
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--accent-text)',
            }}
          >
            Κλείσιμο
          </button>
        </div>
      </div>
    </div>
  );
}
