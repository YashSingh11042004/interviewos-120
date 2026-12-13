export const JOBS_KEY = "jobs";
export const COMPANIES_KEY = "companies";

export const LOCATIONS = ["Ahmedabad", "Gandhinagar", "GIFT City", "Bengaluru", "Hyderabad", "Pune", "Gurgaon", "Noida", "Mumbai", "Remote India", "Other"] as const;
export const STATUSES = ["Wishlist", "Applied", "Screening", "Interview", "Offer", "Rejected", "Withdrawn"] as const;
export type Status = (typeof STATUSES)[number];
export type SalaryFlag = "stated" | "estimated" | "undisclosed";

export type Job = {
  id: string;
  company: string;
  title: string;
  url: string;
  location: string;
  salaryMin: string; // LPA, user-entered
  salaryMax: string;
  salaryFlag: SalaryFlag;
  experience: string;
  skills: string;
  appliedDate: string; // YYYY-MM-DD
  referral: string;
  status: Status;
  interviewDates: string; // one per line, free text
  questions: string;
  feedback: string;
  followUp: string; // YYYY-MM-DD
  offer: string;
  notes: string;
};

export type SourcedItem = { id: string; text: string; sourceUrl: string; date: string };

export type Company = {
  id: string;
  name: string;
  product: string;
  team: string;
  role: string;
  stack: string;
  culture: string;
  funding: SourcedItem[];
  layoffs: SourcedItem[];
  interviews: SourcedItem[];
};
