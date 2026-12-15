export const subjects = [
  'Data Structures and Algorithms',
  'Operating Systems',
  'DBMS',
  'Computer Networks',
  'Computer Organization and Architecture',
  'Machine Learning',
  'Python Programming',
  'C++ Programming',
] as const;
export type Subject = typeof subjects[number];
export type VivaSetup = { subject: Subject; difficulty: 'Beginner' | 'Intermediate' | 'Advanced'; duration: 5 | 10 | 15 };
export const defaultSetup: VivaSetup = { subject: 'Machine Learning', difficulty: 'Intermediate', duration: 10 };
export const demoSessions = [
  { id: 'ml', subject: 'Machine Learning', topic: 'Supervised learning & neural networks', difficulty: 'Intermediate', date: 'Today, 10:30 AM', duration: '10 min', score: 86, icon: 'brain' },
  { id: 'dsa', subject: 'Data Structures & Algorithms', topic: 'Trees, graphs & time complexity', difficulty: 'Advanced', date: 'Yesterday, 4:15 PM', duration: '15 min', score: 78, icon: 'code' },
  { id: 'os', subject: 'Operating Systems', topic: 'Processes & memory management', difficulty: 'Intermediate', date: 'Dec 8, 11:00 AM', duration: '10 min', score: 82, icon: 'cpu' },
];
export function validateSetup(value: VivaSetup): boolean {
  return subjects.includes(value.subject) && ['Beginner', 'Intermediate', 'Advanced'].includes(value.difficulty) && [5, 10, 15].includes(value.duration);
}
export function routeHead(title: string, description: string) {
  return { meta: [{ title: `${title} | VivaMate` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} | VivaMate` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] };
}
