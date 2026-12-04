// ⚠️ TEMPORARY student names — replace with the real team before presenting.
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
    { name: 'سارة أحمد', role: 'المحتوى التأهيلي والسيناريوهات', slug: 'student-1' },
    { name: 'يوسف محمود', role: 'تطوير تطبيق الواقع الافتراضي', slug: 'student-2' },
    { name: 'مريم خالد', role: 'لغة الإشارة المصرية ومراجعة الإشارات', slug: 'student-3' },
    { name: 'عمر حسن', role: 'تطبيق الأخصائي ولوحة المتابعة', slug: 'student-4' },
    { name: 'نور الهدى سامي', role: 'تصميم الشخصيات والبيئات ثلاثية الأبعاد', slug: 'student-5' },
    { name: 'آدم طارق', role: 'تجربة المستخدم والقصص المصوّرة', slug: 'student-6' },
  ] as Student[],
};

/** Line under the presenters, e.g. «كلية … · جامعة …» — empty until confirmed. */
export const affiliation = (): string => [credits.faculty, credits.university].filter(Boolean).join(' · ');
