import Dexie, { type Table } from 'dexie';
import type { Course, Grade, GradeDraft, GradeMutation, Group, Student } from './types';

export class EduSyncDatabase extends Dexie {
  courses!: Table<Course, string>;
  groups!: Table<Group, string>;
  students!: Table<Student, string>;
  grades!: Table<Grade, string>;
  gradeDrafts!: Table<GradeDraft, string>;
  gradeMutations!: Table<GradeMutation, number>;

  constructor() {
    super('edusync');
    this.version(1).stores({
      courses: 'id, code, updated_at',
      groups: 'id, course_id, name',
      students: 'id, course_id, group_id, student_number, name',
      gradeDrafts: '[student_id+assignment_name], student_id, updated_at',
      gradeMutations: '++local_id, student_id, grader_id, assignment_name, updated_at, attempts',
    });
    this.version(2).stores({
      courses: 'id, code, updated_at',
      groups: 'id, course_id, name',
      students: 'id, course_id, group_id, student_number, name',
      grades: 'id, [student_id+assignment_name], student_id, grader_id, assignment_name, updated_at',
      gradeDrafts: '[student_id+assignment_name], student_id, updated_at',
      gradeMutations: '++local_id, student_id, grader_id, assignment_name, updated_at, attempts',
    });
  }
}

export const db = new EduSyncDatabase();

export async function cacheAcademicData(courses: Course[], groups: Group[], students: Student[]) {
  await db.transaction('rw', db.courses, db.groups, db.students, async () => {
    await db.courses.clear();
    await db.groups.clear();
    await db.students.clear();
    await db.courses.bulkPut(courses);
    await db.groups.bulkPut(groups);
    await db.students.bulkPut(students);
  });
}

export async function cacheGrades(grades: Grade[]) {
  const pending = await db.gradeMutations.toArray();
  const pendingKeys = new Set(pending.map((item) => `${item.student_id}:${item.assignment_name}`));
  const safeGrades = grades.filter((grade) => !pendingKeys.has(`${grade.student_id}:${grade.assignment_name}`));

  await db.transaction('rw', db.grades, db.gradeDrafts, async () => {
    await db.grades.clear();
    await db.grades.bulkPut(safeGrades);
    await Promise.all(
      safeGrades.map((grade) =>
        db.gradeDrafts.put({
          student_id: grade.student_id,
          assignment_name: grade.assignment_name,
          score: Number(grade.score),
          feedback: grade.feedback ?? '',
          updated_at: grade.updated_at ?? new Date().toISOString(),
        }),
      ),
    );
  });
}
