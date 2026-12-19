// Demo: a Year 2 student in May. Six 20-credit modules; Semester 1 finished, three Semester 2 exams to come.
const a = (name, weight, mark = null) => ({ name, weight, mark });
export const demoState = () => ({
  course: 'Finance (demo)',
  year: 2,
  modules: [
    { id: 'cf', code: 'CF', name: 'Corporate finance', credits: 20, semester: 1, assessments: [a('Group project', 40, 68), a('Exam', 60, 64)] },
    { id: 'fa', code: 'FA', name: 'Financial accounting', credits: 20, semester: 1, assessments: [a('Coursework', 30, 71), a('Exam', 70, 62)] },
    { id: 'pm', code: 'PM', name: 'Portfolio management', credits: 20, semester: 1, assessments: [a('Coursework', 40, 58), a('Exam', 60, 66)] },
    { id: 'ma', code: 'MA', name: 'Management accounting', credits: 20, semester: 2, assessments: [a('Group project', 20, 72), a('Exam', 80)] },
    { id: 'tf', code: 'TF', name: 'Trends in finance', credits: 20, semester: 2, assessments: [a('Group presentation', 40, 66), a('Exam', 60)] },
    { id: 'dm', code: 'DM', name: 'Debt markets', credits: 20, semester: 2, assessments: [a('Individual essay', 40, 61), a('Exam', 60)] },
  ],
});
