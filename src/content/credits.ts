// The project team, in the order the team gave. Roles are left empty until the team confirms them.
// Names are read from here only; nothing is hard-coded in the scenes.
export interface Student {
  name: string;
  role: string;
  /** slug for signs/names/<slug>.webm and img/team/<slug>.webp */
  slug: string;
}

export const credits = {
  /** Shown in the opening credits as «<presenters> يقدّمون». Add the faculty/university here when confirmed. */
  presenters: 'فريق مشروع حكاية',
  university: '',
  faculty: '',
  supervisor: { name: 'الدكتور عطية محمد', title: 'المشرف الأكاديمي على مشروع حكاية' },
  students: [
    { name: 'مريم جمال عبدالمجيد صادق', role: '', slug: 'mariam-gamal' },
    { name: 'الشيماء السيد محمد كمال', role: '', slug: 'elshaimaa' },
    { name: 'شروق أشرف محمد السيد', role: '', slug: 'shorouk' },
    { name: 'شفاء يوسف عبدالسلام محمد', role: '', slug: 'shefaa' },
    { name: 'تبارك يوسف عبدالسلام محمد', role: '', slug: 'tabarak' },
    { name: 'نغم عبدالمنعم حسن محمد', role: '', slug: 'naghm' },
    { name: 'هناء محمد محمد أحمد', role: '', slug: 'hanaa-mohamed' },
    { name: 'هناء إبراهيم إسماعيل إبراهيم', role: '', slug: 'hanaa-ibrahim' },
    { name: 'عبدالله محمد حسن محمد', role: '', slug: 'abdullah' },
    { name: 'مازن محمد رمضان أحمد', role: '', slug: 'mazen' },
  ] as Student[],
};

/** The two developers of the project (a section of their own after the film). */
export const developers = {
  title: 'مطوّرين المشروع',
  people: [
    { name: 'أكرم', role: 'مطوّر المشروع', slug: 'akram' },
    { name: 'أبو القاسم', role: 'مطوّر المشروع', slug: 'abulqasem' },
  ],
  phone: '01115240237',
};

/** Line under the presenters, e.g. «كلية … · جامعة …» — empty until confirmed. */
export const affiliation = (): string => [credits.faculty, credits.university].filter(Boolean).join(' · ');
