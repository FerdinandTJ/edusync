export type UserRole = 'dosen' | 'asisten';

export type Profile = {
  id: string;
  email: string;
  role: UserRole;
};

export type Course = {
  id: string;
  name: string;
  code: string;
  has_groups: boolean;
  created_at?: string;
  updated_at?: string;
};

export type Group = {
  id: string;
  course_id: string;
  name: string;
  created_at?: string;
  updated_at?: string;
};

export type Student = {
  id: string;
  student_number: string;
  name: string;
  course_id: string;
  group_id: string | null;
  created_at?: string;
  updated_at?: string;
};

export type Grade = {
  id: string;
  student_id: string;
  grader_id: string;
  assignment_name: string;
  score: number;
  feedback: string | null;
  created_at?: string;
  updated_at?: string;
};

export type GradeInput = Omit<Grade, 'id'> & { id?: string };

export type GradeDraft = {
  student_id: string;
  assignment_name: string;
  score: number;
  feedback: string;
  updated_at: string;
};

export type GradeMutation = {
  local_id?: number;
  student_id: string;
  grader_id: string;
  assignment_name: string;
  score: number;
  feedback: string | null;
  created_at: string;
  updated_at: string;
  attempts: number;
  last_error?: string;
};

export type SyncState = 'offline' | 'syncing' | 'synced' | 'error';
