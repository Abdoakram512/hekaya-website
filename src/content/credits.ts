// Fill this file with the real data. Names are read from here only — never hard-coded in scenes.
export interface Student {
  name: string;
  role: string;
  /** slug for signs/names/<slug>.webm and img/team/<slug>.webp */
  slug: string;
}

export const credits = {
  university: '[اسم الجامعة]',
  faculty: '[اسم الكلية]',
  department: '[القسم]',
  supervisor: { name: '[اسم المشرف]', title: '[اللقب العلمي]' },
  students: [
    { name: '[اسم الطالب ١]', role: '[الدور]', slug: 'student-1' },
    { name: '[اسم الطالب ٢]', role: '[الدور]', slug: 'student-2' },
  ] as Student[],
};
