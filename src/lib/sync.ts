import { supabase } from './supabase';
import { cacheGrades, db } from './localDb';
import type { Course, Grade, Group, Student } from './types';

export async function pullAcademicData() {
  const [coursesResult, groupsResult, studentsResult] = await Promise.all([
    supabase.from('courses').select('*').order('code', { ascending: true }),
    supabase.from('groups').select('*').order('name', { ascending: true }),
    supabase.from('students').select('*').order('student_number', { ascending: true }),
  ]);

  if (coursesResult.error) throw coursesResult.error;
  if (groupsResult.error) throw groupsResult.error;
  if (studentsResult.error) throw studentsResult.error;

  return {
    courses: (coursesResult.data ?? []) as Course[],
    groups: (groupsResult.data ?? []) as Group[],
    students: (studentsResult.data ?? []) as Student[],
  };
}

export async function pullGrades(graderId: string) {
  const { data, error } = await supabase
    .from('grades')
    .select('*')
    .eq('grader_id', graderId)
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return (data ?? []) as Grade[];
}

export async function syncPendingGrades() {
  const pending = await db.gradeMutations.orderBy('updated_at').toArray();
  for (const mutation of pending) {
    const { local_id, attempts, created_at } = mutation;
    const { data: remote, error: remoteError } = await supabase
      .from('grades')
      .select('id,updated_at')
      .eq('student_id', mutation.student_id)
      .eq('grader_id', mutation.grader_id)
      .eq('assignment_name', mutation.assignment_name)
      .maybeSingle();

    if (remoteError) {
      await db.gradeMutations.update(local_id!, {
        attempts: attempts + 1,
        last_error: remoteError.message,
        updated_at: new Date().toISOString(),
      });
      throw remoteError;
    }

    if (remote?.updated_at && new Date(remote.updated_at).getTime() > new Date(mutation.updated_at).getTime()) {
      await db.gradeMutations.delete(local_id!);
      continue;
    }

    const { error } = await supabase
      .from('grades')
      .upsert(
        {
          student_id: mutation.student_id,
          grader_id: mutation.grader_id,
          assignment_name: mutation.assignment_name,
          score: mutation.score,
          feedback: mutation.feedback,
          updated_at: mutation.updated_at,
          created_at,
        },
        { onConflict: 'student_id,grader_id,assignment_name' },
      )
      .select('id')
      .single();

    if (error) {
      await db.gradeMutations.update(local_id!, {
        attempts: attempts + 1,
        last_error: error.message,
        updated_at: new Date().toISOString(),
      });
      throw error;
    }

    await db.gradeMutations.delete(local_id!);
  }
}

export async function refreshGrades(graderId: string) {
  const grades = await pullGrades(graderId);
  await cacheGrades(grades);
  return grades;
}
