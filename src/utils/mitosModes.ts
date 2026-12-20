import type {
  AchievementRecord,
  MitosMode,
  PriorityDomainId,
} from '../types/accessibility';

export interface ModeMetadata {
  id: MitosMode;
  label: string;
  shortDesc: string;
  isStudyMode: boolean;
  isMinorByDefault: boolean;
  alwaysShowSos: boolean;
  buttons: {
    stepView: string;
    taskView: string;
    scheduleView: string;
    modeModule: string;
  };
  encouragementPhrases: string[];
}

export const MITOS_MODES: Record<MitosMode, ModeMetadata> = {
  kids_elementary: {
    id: 'kids_elementary',
    label: 'Δημοτικό',
    shortDesc: 'Παιχνιδιάρικες αποστολές, μικρά βήματα & ήπιο διάβασμα.',
    isStudyMode: true,
    isMinorByDefault: true,
    alwaysShowSos: false,
    buttons: {
      stepView: 'Βήμα-Βήμα',
      taskView: 'Τώρα',
      scheduleView: 'Όλες οι Αποστολές',
      modeModule: 'Ώρα για Διάβασμα',
    },
    encouragementPhrases: [
      'Τέλεια προσπάθεια! Κάθε μικρή αποστολή μετράει σαν αστέρι.',
      'Τα πας υπέροχα! Ένα μικρό βήμα τη φορά είναι υπερδύναμη.',
      'Μπράβο που προσπαθείς — ο Buddy είναι περήφανος για σένα!',
    ],
  },
  kids_highschool: {
    id: 'kids_highschool',
    label: 'Γυμνάσιο-Λύκειο',
    shortDesc: 'Οργάνωση διαβάσματος, κάρτες, τεστάκια και ήρεμη συγκέντρωση.',
    isStudyMode: true,
    isMinorByDefault: true,
    alwaysShowSos: false,
    buttons: {
      stepView: 'Καθοδήγησέ με',
      taskView: 'Οργάνωσε τη μέρα μου',
      scheduleView: 'To Do List',
      modeModule: 'Βοηθός Μελέτης',
    },
    encouragementPhrases: [
      'Έχεις ήδη κάνει σημαντική πρόοδο — συνέχισε στον δικό σου ρυθμό.',
      'Κάθε κομμάτι που ολοκληρώνεις σε φέρνει πιο κοντά στον στόχο σου.',
      'Δεν χρειάζεται να γίνουν όλα τέλεια. Το ότι προχωράς μετράει πραγματικά.',
    ],
  },
  university: {
    id: 'university',
    label: 'Φοιτητής / Πανεπιστήμιο',
    shortDesc: 'Πλήρη εργαλεία μελέτης, PDF σημειώσεις, κάρτες, ενεργή ανάκληση & τεστάκια.',
    isStudyMode: true,
    isMinorByDefault: false,
    alwaysShowSos: false,
    buttons: {
      stepView: 'Καθοδήγησέ με',
      taskView: 'Οργάνωσε τη μέρα μου',
      scheduleView: 'To Do List',
      modeModule: 'Βοηθός Μελέτης',
    },
    encouragementPhrases: [
      'Χτίζεις σταθερό ρυθμό μελέτης χωρίς εξουθένωση — μπράβο σου.',
      'Κάθε ολοκληρωμένο βήμα είναι πραγματική πρόοδος για την εξεταστική και τη μέρα σου.',
      'Ακόμα και τα μικρά βήματα κρατούν τη ροή ζωντανή. Συνέχισε έτσι!',
    ],
  },
  elderly: {
    id: 'elderly',
    label: 'Ηλικιωμένοι',
    shortDesc: 'Καθαρή βοήθεια βήμα-βήμα, φάρμακα με φωτογραφία, SOS και συντροφιά.',
    isStudyMode: false,
    isMinorByDefault: false,
    alwaysShowSos: true,
    buttons: {
      stepView: 'Βοήθεια Βήμα-Βήμα',
      taskView: 'Τώρα',
      scheduleView: 'Το Πρόγραμμά μου',
      modeModule: 'Εξάσκηση Μυαλού & Παρέα',
    },
    encouragementPhrases: [
      'Φροντίζεις όμορφα τον εαυτό σου σήμερα. Κάθε μικρή φροντίδα έχει αξία.',
      'Με ηρεμία και στον δικό σου χρόνο, τα καταφέρνεις θαυμάσια.',
      'Είμαστε μαζί σε κάθε βήμα της ημέρας σου. Μπράβο σου!',
    ],
  },
  workers: {
    id: 'workers',
    label: 'Εργαζόμενοι',
    shortDesc: 'Ξεμπλοκάρισμα εργασιών, προτεραιότητες και ήρεμη αποσυμπίεση.',
    isStudyMode: false,
    isMinorByDefault: false,
    alwaysShowSos: false,
    buttons: {
      stepView: 'Ξεμπλόκαρέ με',
      taskView: 'Οργάνωσε τη μέρα μου',
      scheduleView: 'To Do List',
      modeModule: 'Focus & Αποσυμπίεση',
    },
    encouragementPhrases: [
      'Κάνεις ουσιαστική πρόοδο — ένα πράγμα τη φορά φέρνει καθαρό μυαλό.',
      'Δικαιούσαι να αναγνωρίσεις όσα ήδη πέτυχες τις τελευταίες 48 ώρες.',
      'Η συνέπεια χωρίς πίεση είναι η πιο βιώσιμη παραγωγικότητα.',
    ],
  },
  parents: {
    id: 'parents',
    label: 'Γονείς',
    shortDesc: 'Οικογενειακή λίστα, κοινό πρόγραμμα μελέτης και χρόνος φροντίδας για σένα.',
    isStudyMode: false,
    isMinorByDefault: false,
    alwaysShowSos: false,
    buttons: {
      stepView: 'Βήμα-Βήμα',
      taskView: 'Οργάνωσε τη μέρα μου',
      scheduleView: 'Οικογενειακή Λίστα',
      modeModule: 'Χρόνος για Μένα',
    },
    encouragementPhrases: [
      'Φροντίζεις τόσα πολλά κάθε μέρα — άξιζες κάθε ανάσα και κάθε μπράβο.',
      'Κάθε μικρή στιγμή που ολοκληρώνεις κρατά το σπίτι σε ισορροπία.',
      'Και η δική σου φροντίδα μετράει εξίσου. Τα πας εξαιρετικά!',
    ],
  },
  general: {
    id: 'general',
    label: 'Καθημερινότητα',
    shortDesc: 'Ήρεμη καθοδήγηση, προτεραιότητες, συγκέντρωση και καθημερινές συνήθειες.',
    isStudyMode: false,
    isMinorByDefault: false,
    alwaysShowSos: false,
    buttons: {
      stepView: 'Καθοδήγησέ με',
      taskView: 'Οργάνωσε τη μέρα μου',
      scheduleView: 'To Do List',
      modeModule: 'Συγκέντρωση & Συνήθειες',
    },
    encouragementPhrases: [
      'Κάθε μικρή κίνηση που έκανες μετράει — χτίζεις μια πιο ήρεμη καθημερινότητα.',
      'Δεν χρειάζεται βιασύνη. Προχωράς σταθερά στον δικό σου ρυθμό.',
      'Είμαστε περήφανοι για τα βήματα που ολοκλήρωσες τις τελευταίες 48 ώρες!',
    ],
  },
};

export const MITOS_MODE_LIST: ModeMetadata[] = [
  MITOS_MODES.kids_elementary,
  MITOS_MODES.kids_highschool,
  MITOS_MODES.university,
  MITOS_MODES.elderly,
  MITOS_MODES.workers,
  MITOS_MODES.parents,
  MITOS_MODES.general,
];

export interface ModeOnboardingQuestion {
  id: string;
  question: string;
  placeholder: string;
  quickOptions: string[];
}

export const MODE_ONBOARDING_QUESTIONS: Record<MitosMode, ModeOnboardingQuestion[]> = {
  kids_elementary: [
    {
      id: 'q1',
      question: 'Τι ώρα ξυπνάς και τι ώρα φεύγεις για το σχολείο;',
      placeholder: 'π.χ. Ξυπνάω στις 07:15 και φεύγω στις 08:00...',
      quickOptions: ['07:00 – 08:00', '07:30 – 08:10', 'Ξυπνάω νωρίς με ηρεμία'],
    },
    {
      id: 'q2',
      question: 'Ποιες μέρες έχεις απογευματινές δραστηριότητες (αγγλικά, αθλητισμό);',
      placeholder: 'π.χ. Αγγλικά Δευτέρα & Τετάρτη, ποδόσφαιρο Παρασκευή...',
      quickOptions: ['Δευτέρα & Τετάρτη', 'Τρίτη & Πέμπτη', 'Καθημερινά απόγευμα', 'Καμία για τώρα'],
    },
    {
      id: 'q3',
      question: 'Ποιο μάθημα σου φαίνεται πιο δύσκολο και ποιο είναι το αγαπημένο σου;',
      placeholder: 'π.χ. Δύσκολο: Μαθηματικά · Αγαπημένο: Γεωγραφία ή Εικαστικά...',
      quickOptions: ['Δύσκολο: Μαθηματικά', 'Δύσκολο: Γλώσσα', 'Δύσκολο: Ιστορία', 'Αγαπημένο: Φυσική / Εικαστικά'],
    },
    {
      id: 'q4',
      question: 'Πώς προτιμάς να διαβάζεις (αμέσως μετά το φαγητό ή μετά από λίγη ξεκούραση);',
      placeholder: 'π.χ. Μετά από 30 λεπτά ξεκούραση...',
      quickOptions: ['Αμέσως μετά το φαγητό', 'Μετά από λίγη ξεκούραση', 'Μικρά κομμάτια 15 λεπτών'],
    },
    {
      id: 'q5',
      question: 'Τι επιβράβευση σε κάνει πιο χαρούμενο (αστεράκια, αυτοκόλλητα ή χρόνο παιχνιδιού);',
      placeholder: 'π.χ. Αστεράκια και 20 λεπτά παιχνίδι...',
      quickOptions: ['Αστεράκια', 'Αυτοκόλλητα', 'Χρόνος παιχνιδιού'],
    },
  ],
  kids_highschool: [
    {
      id: 'q1',
      question: 'Ποιες ώρες είσαι στο σχολείο και ποιες στο φροντιστήριο;',
      placeholder: 'π.χ. Σχολείο 08:15–14:15, φροντιστήριο 17:00–19:30...',
      quickOptions: ['Σχολείο πρωί, φροντιστήριο απόγευμα', 'Φροντιστήριο 2-3 μέρες', 'Μόνο σχολείο (χωρίς φροντιστήριο)'],
    },
    {
      id: 'q2',
      question: 'Ποια μαθήματα έχουν αυτή τη στιγμή τη μεγαλύτερη προτεραιότητα;',
      placeholder: 'π.χ. Μαθηματικά, Φυσική, Έκθεση, Αρχαία...',
      quickOptions: ['Μαθηματικά / Φυσική', 'Έκθεση / Αρχαία / Ιστορία', 'Χημεία / Βιολογία', 'Ξένες γλώσσες'],
    },
    {
      id: 'q3',
      question: "Πόσο χρόνο μπορείς να συγκεντρωθείς συνεχόμενα (25' ή 50');",
      placeholder: 'π.χ. 25 λεπτά διάβασμα και 5 λεπτά διάλειμμα...',
      quickOptions: ["25' (25 λεπτά διάβασμα, 5 διάλειμμα)", "50' (50 λεπτά διάβασμα, 10 διάλειμμα)", "15' για πιο δύσκολα μαθήματα"],
    },
    {
      id: 'q4',
      question: 'Πότε αποδίδεις καλύτερα στο διάβασμα (απόγευμα ή βράδυ);',
      placeholder: 'π.χ. Νωρίς το απόγευμα ή μετά τις 20:00...',
      quickOptions: ['Απόγευμα', 'Βράδυ', 'Και τα δύο ανάλογα τη μέρα'],
    },
    {
      id: 'q5',
      question: 'Θέλεις προαιρετική σύνδεση με τον γονέα ή πλήρη αυτονομία;',
      placeholder: 'π.χ. Πλήρη αυτονομία ή προαιρετική σύνδεση μόνο στα βασικά...',
      quickOptions: ['Πλήρης αυτονομία', 'Προαιρετική σύνδεση με γονέα'],
    },
  ],
  university: [
    {
      id: 'q1',
      question: 'Ποια μαθήματα ή εργασίες έχουν πιο κοντινά deadlines;',
      placeholder: 'π.χ. Εργασία Στατιστικής την Παρασκευή, πρόοδος Βιολογίας...',
      quickOptions: ['Εργασία αυτή την εβδομάδα', 'Εξεταστική / Πρόοδοι', 'Πτυχιακή / Εργαστήρια'],
    },
    {
      id: 'q2',
      question: 'Συνδυάζεις σπουδές με δουλειά ή άλλη σταθερή υποχρέωση;',
      placeholder: 'π.χ. Ναι, part-time δουλειά 4 μέρες την εβδομάδα...',
      quickOptions: ['Μόνο σπουδές', 'Σπουδές + Part-time δουλειά', 'Σπουδές + Full-time δουλειά', 'Άλλη σταθερή υποχρέωση'],
    },
    {
      id: 'q3',
      question: 'Ποιες ώρες της ημέρας έχεις τη μεγαλύτερη διαύγεια για διάβασμα;',
      placeholder: 'π.χ. 09:00–13:00 ή αργά το βράδυ...',
      quickOptions: ['Πρωί', 'Μεσημέρι', 'Απόγευμα', 'Βράδυ'],
    },
    {
      id: 'q4',
      question: 'Πώς διαβάζεις συνήθως (PDF/διαφάνειες, σημειώσεις ή παλιά θέματα);',
      placeholder: 'π.χ. PDF διαφάνειες και παλιά θέματα εξεταστικής...',
      quickOptions: ['PDF / Διαφάνειες', 'Σημειώσεις', 'Παλιά θέματα'],
    },
    {
      id: 'q5',
      question: 'Ποια εργαλεία θέλεις πρώτα (Χρονόμετρο Διαβάσματος, τεστάκια, Σημειώσεις ή Κάρτες);',
      placeholder: 'π.χ. Κάρτες επανάληψης και Χρονόμετρο Διαβάσματος...',
      quickOptions: ['Χρονόμετρο Διαβάσματος', 'Τεστάκια', 'Σημειώσεις', 'Κάρτες'],
    },
  ],
  elderly: [
    {
      id: 'q1',
      question: 'Τι ώρα ξυπνάτε συνήθως και ποιες είναι οι ώρες των γευμάτων σας;',
      placeholder: 'π.χ. Ξύπνημα 08:00, πρωινό 08:30, μεσημεριανό 14:00, βραδινό 20:00...',
      quickOptions: ['Πρωινό 08:00 · Μεσημεριανό 13:30', 'Πρωινό 09:00 · Μεσημεριανό 14:30', 'Σταθερές ώρες κάθε μέρα'],
    },
    {
      id: 'q2',
      question: 'Ποιος είναι ο βασικός συγγενής/φροντιστής για το κουμπί άμεσης κλήσης (SOS);',
      placeholder: 'π.χ. Η κόρη μου Μαρία ή ο γιος μου Νίκος...',
      quickOptions: ['Παιδί (κόρη / γιος)', 'Σύζυγος', 'Αδελφός / Αδελφή', 'Φροντιστής / Γείτονας'],
    },
    {
      id: 'q3',
      question: 'Κάνετε κάποια καθημερινή βόλτα, φυσικοθεραπεία ή άλλη σταθερή δραστηριότητα;',
      placeholder: 'π.χ. Πρωινή βόλτα 20 λεπτά, φυσικοθεραπεία Τρίτη & Πέμπτη...',
      quickOptions: ['Καθημερινή βόλτα', 'Φυσικοθεραπεία', 'Ψώνια / Καφές στη γειτονιά', 'Ήρεμη μέρα στο σπίτι'],
    },
    {
      id: 'q4',
      question: 'Θέλετε οι υπενθυμίσεις να εμφανίζονται με φωτογραφίες από το σπίτι σας;',
      placeholder: 'π.χ. Ναι, φωτογραφία από το κουτί των φαρμάκων και την κουζίνα...',
      quickOptions: ['Ναι, με δικές μου φωτογραφίες', 'Ναι, κυρίως για τα φάρμακα', 'Όχι, αρκούν καθαρά γράμματα'],
    },
    {
      id: 'q5',
      question: 'Τι σας ευχαριστεί περισσότερο για παρέα (σταυρόλεξα, μνήμη ή κουίζ);',
      placeholder: 'π.χ. Σταυρόλεξα και ήπια κουίζ γνώσεων...',
      quickOptions: ['Σταυρόλεξα', 'Ασκήσεις μνήμης', 'Ήπια κουίζ', 'Όλα τα παραπάνω'],
    },
  ],
  workers: [
    {
      id: 'q1',
      question: 'Ποιο είναι το βασικό ωράριο εργασίας σου (γραφείο, σπίτι ή υβριδικά);',
      placeholder: 'π.χ. 09:00–17:00 υβριδικά (3 μέρες γραφείο, 2 σπίτι)...',
      quickOptions: ['Γραφείο (09:00–17:00)', 'Από το σπίτι (τηλεργασία)', 'Υβριδικά', 'Βάρδιες / Κυλιόμενο'],
    },
    {
      id: 'q2',
      question: 'Ποιες ώρες χρειάζεσαι προστατευμένο χρόνο για deep work;',
      placeholder: 'π.χ. 10:00–12:30 χωρίς συναντήσεις...',
      quickOptions: ['09:30 – 12:00', '11:00 – 13:30', '14:00 – 16:00', 'Ανάλογα τη μέρα'],
    },
    {
      id: 'q3',
      question: 'Τι σε μπλοκάρει περισσότερο (υπερφόρτωση, αναβλητικότητα ή διακοπές);',
      placeholder: 'π.χ. Πολλές διακοπές από μηνύματα και υπερφόρτωση...',
      quickOptions: ['Υπερφόρτωση', 'Αναβλητικότητα', 'Διακοπές / Ειδοποιήσεις'],
    },
    {
      id: 'q4',
      question: 'Τι ώρα θέλεις υπενθύμιση για να κλείσεις τον υπολογιστή;',
      placeholder: 'π.χ. Στις 17:30 κάθε απόγευμα...',
      quickOptions: ['17:00', '17:30', '18:00', '19:00'],
    },
    {
      id: 'q5',
      question: 'Ποιες συνήθειες θες να προστατεύεις μετά τη δουλειά (άσκηση, βόλτα σκύλου);',
      placeholder: 'π.χ. Βόλτα σκύλου στις 18:30 και 30 λεπτά γυμναστική...',
      quickOptions: ['Άσκηση / Γυμναστική', 'Βόλτα σκύλου', 'Χρόνος με οικογένεια / φίλους', 'Ξεκούραση χωρίς οθόνες'],
    },
  ],
  parents: [
    {
      id: 'q1',
      question: 'Πόσα παιδιά έχετε και ποιες είναι οι βασικές τους ηλικίες/ώρες σχολείου;',
      placeholder: 'π.χ. 2 παιδιά (7 και 11 ετών), σχολείο 08:15–13:15...',
      quickOptions: ['1 παιδί (Δημοτικό)', '2 παιδιά (Δημοτικό / Γυμνάσιο)', 'Μικρά παιδιά (Νηπιαγωγείο)', 'Έφηβοι'],
    },
    {
      id: 'q2',
      question: 'Μοιράζεστε το πρόγραμμα και τη λίστα σπιτιού με σύντροφο/άλλο μέλος;',
      placeholder: 'π.χ. Ναι, με τον/την σύντροφό μου...',
      quickOptions: ['Ναι, με σύντροφο', 'Ναι, με άλλο μέλος οικογένειας', 'Όχι, το διαχειρίζομαι μόνος/η'],
    },
    {
      id: 'q3',
      question: 'Ποια ώρα της ημέρας είναι η πιο πιεστική (πρωί, απόγευμα ή βράδυ);',
      placeholder: 'π.χ. Το πρωινό ξύπνημα και το απογευματινό διάβασμα...',
      quickOptions: ['Πρωί', 'Απόγευμα', 'Βράδυ'],
    },
    {
      id: 'q4',
      question: 'Θέλετε κοινές φωτογραφίες προϊόντων για τη λίστα του σούπερ μάρκετ;',
      placeholder: 'π.χ. Ναι, για να βρίσκουμε ακριβώς τη μάρκα που θέλουμε...',
      quickOptions: ['Ναι, πολύ χρήσιμο!', 'Μόνο για συγκεκριμένα προϊόντα', 'Όχι, αρκεί απλή λίστα'],
    },
    {
      id: 'q5',
      question: 'Πότε θα μπορούσατε να κλέβετε 5-10 λεπτά τη μέρα για εσάς;',
      placeholder: 'π.χ. Μόλις φύγουν τα παιδιά το πρωί ή στις 21:30 το βράδυ...',
      quickOptions: ['Νωρίς το πρωί', 'Μεσημέρι / Καφές', 'Βράδυ αφού κοιμηθούν'],
    },
  ],
  general: [
    {
      id: 'q1',
      question: 'Πώς είναι χοντρικά η καθημερινή σου ρουτίνα (ξύπνημα, υποχρεώσεις, ύπνος);',
      placeholder: 'π.χ. Ξυπνάω 08:00, δουλειές ως το απόγευμα, ύπνος 23:30...',
      quickOptions: ['Σταθερό πρωινό πρόγραμμα', 'Ευέλικτο πρόγραμμα', 'Διαφορετικό κάθε μέρα'],
    },
    {
      id: 'q2',
      question: 'Υπάρχουν σταθερές ευθύνες (π.χ. βόλτα σκύλου, φροντίδα σπιτιού);',
      placeholder: 'π.χ. Βόλτα σκύλου πρωί-βράδυ, μαγείρεμα, λογαριασμοί...',
      quickOptions: ['Βόλτα σκύλου / Κατοικίδιο', 'Φροντίδα σπιτιού', 'Φροντίδα συγγενή', 'Δουλειές & ψώνια'],
    },
    {
      id: 'q3',
      question: 'Τι σε δυσκολεύει περισσότερο (να ξεκινήσεις, να οργανωθείς ή να συγκεντρωθείς);',
      placeholder: 'π.χ. Να κάνω το πρώτο βήμα όταν έχω πολλά μαζί...',
      quickOptions: ['Να ξεκινήσω', 'Να οργανωθώ', 'Να συγκεντρωθώ'],
    },
    {
      id: 'q4',
      question: 'Ποιες 1-3 συνήθειες θέλεις να παρακολουθείς (νερό, περπάτημα, διάβασμα, ύπνος);',
      placeholder: 'π.χ. Νερό, περπάτημα, ύπνος...',
      quickOptions: ['Νερό', 'Περπάτημα', 'Διάβασμα', 'Ύπνος'],
    },
    {
      id: 'q5',
      question: 'Θέλεις δικές σου φωτογραφίες από το σπίτι ή έτοιμα πακέτα εικονιδίων;',
      placeholder: 'π.χ. Έτοιμα πακέτα εικονιδίων και μερικές δικές μου φωτογραφίες...',
      quickOptions: ['Έτοιμα πακέτα εικονιδίων', 'Δικές μου φωτογραφίες από το σπίτι', 'Συνδυασμός και των δύο'],
    },
  ],
};

export interface PriorityDomainMeta {
  id: PriorityDomainId;
  label: string;
  hint: string;
}

export const PRIORITY_DOMAINS: Record<PriorityDomainId, PriorityDomainMeta> = {
  health: { id: 'health', label: 'Υγεία', hint: 'Φάρμακα, νερό, ξεκούραση, ραντεβού' },
  family: { id: 'family', label: 'Οικογένεια', hint: 'Παιδιά, αγαπημένα πρόσωπα, φροντίδα' },
  work_study: { id: 'work_study', label: 'Δουλειά / Σπουδές', hint: 'Μαθήματα, εργασίες, επαγγελματικές υποχρεώσεις' },
  home: { id: 'home', label: 'Σπίτι', hint: 'Μαγείρεμα, ψώνια, τακτοποίηση, λογαριασμοί' },
  pet: { id: 'pet', label: 'Κατοικίδιο', hint: 'Βόλτα, φαγητό, φροντίδα ζώου' },
  leisure: { id: 'leisure', label: 'Ελεύθερος χρόνος', hint: 'Ξεκούραση, χόμπι, προσωπικός χρόνος' },
};

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRolling48hAchievements(records: AchievementRecord[]): AchievementRecord[] {
  const cutoff = Date.now() - 48 * 60 * 60 * 1000;
  return (records || []).filter((item) => {
    const ts = Date.parse(item.timestamp);
    return Number.isFinite(ts) && ts >= cutoff;
  });
}

export function isAutonomousAdultMode(mode: MitosMode, isMinorOrVulnerable: boolean): boolean {
  if (isMinorOrVulnerable) return false;
  return (
    mode === 'university' ||
    mode === 'workers' ||
    mode === 'parents' ||
    mode === 'general' ||
    mode === 'elderly'
  );
}

export function shouldShowGlobalSos(mode: MitosMode, caregiverPaired: boolean, hasSosContacts: boolean): boolean {
  return mode === 'elderly' || caregiverPaired || hasSosContacts;
}

export function parseAnchorsFromText(rawText: string): Array<{ title: string; time: string; category: 'meds' | 'pet_kids' | 'routine' }> {
  const segments = rawText
    .split(/[\n,;.]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);

  return segments.slice(0, 8).map((seg) => {
    const timeMatch = seg.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/);
    const time = timeMatch ? `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}` : 'Καθημερινά';
    const lower = seg.toLowerCase();
    const category: 'meds' | 'pet_kids' | 'routine' =
      /φαρμακ|χαπ|insulin|ινσουλιν|πιεσ|med/.test(lower)
        ? 'meds'
        : /σκυλ|γατ|κατοικιδ|παιδ|σχολει|βολτα|λουρ|pet|kid/.test(lower)
        ? 'pet_kids'
        : 'routine';
    return { title: seg, time, category };
  });
}
