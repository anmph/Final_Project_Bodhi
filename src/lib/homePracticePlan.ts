export type HomePracticeGoal =
  | "calm"
  | "focus"
  | "grief"
  | "purpose"
  | "sleep"
  | "exploring"
  | "other";

export type HomePracticeExperience =
  | "new"
  | "few_times"
  | "somewhat_regular"
  | "longtime";

export type HomePracticeMinutesPerDay = 5 | 10 | 20 | 30;

export type HomePracticeTimeOfDay =
  | "morning"
  | "midday"
  | "evening"
  | "before_sleep"
  | "flexible";

export type HomePracticeTradition =
  | "any"
  | "theravada"
  | "mahayana"
  | "vajrayana"
  | "unsure";

export type HomePracticeInputs = {
  goal: HomePracticeGoal;
  goalOther?: string;
  experience: HomePracticeExperience;
  minutesPerDay: HomePracticeMinutesPerDay;
  timeOfDay: HomePracticeTimeOfDay;
  tradition: HomePracticeTradition;
};

export type HomePracticeDay = {
  day: number;
  title: string;
  practice: string;
  intention: string;
};

export type HomePracticePlan = {
  summary: string;
  dailyMinutes: number;
  days: HomePracticeDay[];
  nextSteps: string[];
};
