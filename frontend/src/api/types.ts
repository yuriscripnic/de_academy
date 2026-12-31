export interface Profile {
  total_xp: number;
  level: number;
  xp_into_level: number;
  xp_for_next: number;
  current_streak: number;
  longest_streak: number;
  solved_count: number;
  mastered_count: number;
}

export interface Meta {
  app_version: string;
  tutor_enabled: boolean;
  tutor_provider: string;
  tutor_model: string;
}

export interface SourceRef {
  name: string;
  ref: string;
  url: string | null;
  attribution: string | null;
}

export interface ParameterSpec {
  name: string;
  type: string;
}

export interface TopicSummary {
  slug: string;
  title: string;
  description: string;
  question_count: number;
}

export interface TrackSummary {
  slug: string;
  title: string;
  description: string;
  order: number;
  topics: TopicSummary[];
  total_questions: number;
  mastered: number;
  solved_with_hints: number;
  in_progress: number;
}

export interface QuestionSummary {
  slug: string;
  title: string;
  type: "coding" | "conceptual";
  engine: "python" | "sql" | "pyspark" | null;
  difficulty: string;
  topic: string;
  estimated_minutes: number;
  mastery_state: string;
  has_source: boolean;
}

export interface TrackDetail {
  slug: string;
  title: string;
  description: string;
  order: number;
  topics: TopicSummary[];
  questions: QuestionSummary[];
}

export interface Progress {
  question_slug: string;
  mastery_state: string;
  best_solve_hint_level: number | null;
  max_hint_level: number;
  solve_count: number;
  first_solved_at: string | null;
  last_pass_at: string | null;
}

export interface ConceptReview {
  question_slug: string;
  reveal_count: number;
  first_revealed_at: string | null;
  last_revealed_at: string | null;
  rating: "got-it" | "needs-review" | null;
}

export interface Hint {
  level: number;
  text: string;
}

export interface QuestionDetail {
  slug: string;
  title: string;
  track: string;
  topic: string;
  type: "coding" | "conceptual";
  difficulty: string;
  estimated_minutes: number;
  tags: string[];
  source: SourceRef | null;
  statement: string;
  engine: "python" | "sql" | "pyspark" | null;
  function_name: string | null;
  parameters: ParameterSpec[];
  return_type: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
  starter_code: string | null;
  hints_revealed: Hint[];
  progress: Progress;
  approach_available: boolean;
  last_code: string | null;
  draft_code?: string | null;
  concept_review: ConceptReview | null;
}

export interface Approach {
  approach: string;
}

export interface ConceptReveal {
  answer: string;
  review: ConceptReview;
}

export interface CaseResult {
  name: string;
  visible: boolean;
  passed: boolean;
  duration_ms: number;
  error_type: string | null;
  error_message: string | null;
  expected: unknown;
  actual: unknown;
  traceback?: string | null;
  stdout?: string | null;
  stderr?: string | null;
}

export interface RunSummary {
  total: number;
  passed: number;
  failed: number;
  duration_ms: number;
}

export interface RunError {
  type: string;
  message: string;
  traceback?: string | null;
}

export interface RunResponse {
  attempt_id: number;
  status: string;
  cases: CaseResult[];
  summary: RunSummary;
  xp_awarded: number;
  mistake_type: string | null;
  profile: Profile;
  progress: Progress;
  error: RunError | null;
  stdout?: string;
  stderr?: string;
}

export interface RecentAttempt {
  id: number;
  question_slug: string;
  question_title: string;
  mode: string;
  status: string;
  passed: number;
  total: number;
  created_at: string;
}

export interface ContinueQuestion {
  slug: string;
  title: string;
  track: string;
  type: "coding" | "conceptual";
  last_attempt_at: string;
}

export interface ConceptReviews {
  total: number;
  got_it: number;
  needs_review: number;
}

export interface Dashboard {
  profile: Profile;
  tracks: TrackSummary[];
  continue_question: ContinueQuestion | null;
  recent_activity: RecentAttempt[];
  concept_reviews: ConceptReviews;
}

export interface QuizOption {
  text: string;
  correct: boolean;
}

export interface QuizItem {
  id: string;
  prompt: string;
  options: QuizOption[];
  explanation: string;
  multi: boolean;
  community_recall: boolean;
  source: SourceRef | null;
}

export interface QuizBankSummary {
  slug: string;
  title: string;
  track: string;
  description: string;
  item_count: number;
}

export interface QuizBank {
  slug: string;
  title: string;
  track: string;
  description: string;
  items: QuizItem[];
}

export interface InterviewQuestion {
  slug: string;
  title: string;
  statement: string;
  engine: "python" | "sql" | "pyspark" | null;
  starter_code: string | null;
  difficulty: string;
}

export interface InterviewStart {
  session_id: number;
  question: InterviewQuestion;
  track: string;
  difficulty: string;
  time_limit_s: number;
  started_at: string;
  status: string;
}

export interface InterviewMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export interface InterviewSession {
  session_id: number;
  question: InterviewQuestion;
  track: string;
  difficulty: string;
  time_limit_s: number;
  started_at: string;
  finished_at: string | null;
  status: string;
  messages: InterviewMessage[];
  report: string | null;
  verdict: string | null;
}

export interface InterviewReport {
  report: string;
  verdict: string;
  status: string;
}

export interface LeetCodeTag {
  name: string;
  slug: string;
}

export interface LeetCodeSummary {
  slug: string;
  frontend_id: number | null;
  title: string;
  difficulty: string;
  tags: LeetCodeTag[];
  ac_rate: number | null;
  paid_only: boolean;
  study_plans: string[];
  user_status: string | null;
  has_statement: boolean;
  source_url: string;
}

export interface LeetCodeList {
  total: number;
  items: LeetCodeSummary[];
  attribution: string;
}

export interface LeetCodeDetail extends LeetCodeSummary {
  statement_markdown: string | null;
  example_testcases: string | null;
  fetched_at: string;
}

export interface LeetCodeFilters {
  q?: string;
  difficulty?: string;
  tag?: string;
  plan?: string;
  status?: string;
  has_statement?: boolean;
  limit?: number;
  offset?: number;
}
