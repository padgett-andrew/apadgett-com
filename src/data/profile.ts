export interface ExperienceItem {
  role: string;
  organization: string;
  period: string;
  location: string;
  summary: string;
  highlights: string[];
}

export interface EducationItem {
  degree: string;
  institution: string;
  period?: string;
  notes?: string[];
}

export interface SkillGroup {
  label: string;
  items: string[];
}

export interface ProfileConfig {
  name: string;
  monogram: string;
  headline: string;
  location: string;
  homeBio: string;
  cvSummary: string;
  links: {
    github: string;
    linkedin: string;
    /**
     * Set to a dedicated public alias (e.g. "hello@apadgett.com") once
     * Cloudflare Email Routing or a domain inbox is configured.
     * Keep null to omit email links from the public site.
     */
    email: string | null;
  };
  experience: ExperienceItem[];
  education: EducationItem[];
  skills: SkillGroup[];
}

/**
 * Public-only professional profile for apadgett.com.
 * PRIVACY RULE: Never add home addresses, personal phone numbers,
 * personal email addresses, internal hostnames, or homelab URLs here.
 */
export const profile: ProfileConfig = {
  name: "Andrew Padgett",
  monogram: "AP",
  headline: "Product Leader · Payments, Data & AI Systems",
  location: "Minneapolis, MN",
  homeBio:
    "I lead Bill Pay product strategy at Optum Financial, moving $600M+ a year for over 500k monthly users. Across payments platforms, consumer tools, and statistical models, I pair deterministic engineering with practical AI so people have clear, honest context for confident decisions.",
  cvSummary:
    "Payments and financial product leader with a data science background. I take platforms from initial architecture to scale, backed by hands-on analytics, AI tooling, and full-stack engineering.",
  links: {
    github: "https://github.com/padgett-andrew",
    linkedin: "https://www.linkedin.com/in/andrew--padgett/",
    email: "hello@apadgett.com",
  },
  experience: [
    {
      role: "Product Manager, Bill Pay",
      organization: "Optum Financial",
      period: "Aug 2025 – Present",
      location: "Minneapolis, MN",
      summary:
        "Recruited back to Optum via a third off-cycle promotion to own strategy and execution for the Bill Pay platform.",
      highlights: [
        "Scaled a greenfield Bill Pay platform to 500k+ monthly active users and $600M+ in annual volume, sustaining 30% YoY user growth.",
        "Built an internal AI network health tool to score payee reliability and used LLMs for automated repository analysis to surface latent backend defects.",
        "Led product strategy and engineering delivery across clients and operations to ship AI IVR flows, proactive fraud detection, Elasticsearch search upgrades, and payment processing improvements.",
        "Partnered with external financial services providers to integrate Bill Pay into existing payment rails.",
        "Built transaction monitoring, error tracking, and product analytics dashboards in SQL, Python, and Tableau.",
      ],
    },
    {
      role: "Product Owner, Annuity Optimization",
      organization: "Allianz Life Insurance",
      period: "Jan 2024 – Jun 2025",
      location: "Minneapolis, MN",
      summary:
        "Led a 20-person team owning the core operational platform for annuity new business, inforce servicing, and claims.",
      highlights: [
        "Owned roadmap prioritization and delivery across internal and external engineering teams for core annuity servicing workflows.",
        "Consolidated three engineering teams into one during organizational and budget shifts while preserving delivery velocity.",
        "Managed feature intake, production incident triage, and stakeholder readiness across operations and leadership.",
      ],
    },
    {
      role: "Technical Product Manager · Senior & Product Analyst",
      organization: "Solutran (Optum Financial)",
      period: "Jun 2021 – Jan 2024",
      location: "Minneapolis, MN",
      summary:
        "Earned two off-cycle promotions from Product Analyst (2021) to Senior Analyst (2022) and Technical Product Manager (2023) while architecting a new restricted-spend Bill Pay platform.",
      highlights: [
        "Defined backend product architecture for Bill Pay, including API endpoints, database procedures, settlement flows, and a greenfield relational schema.",
        "Served as primary technical SME and Product Owner across web, mobile, and CRM engineering teams from initial platform architecture through launch.",
        "Partnered with clients on technical implementations across API and batch-file integrations, process documentation, and UAT.",
      ],
    },
  ],
  education: [
    {
      degree: "B.A. in Political Science, Minor in Data Science",
      institution: "Macalester College",
      notes: [
        "Statistical modeling, data pipelines, and visualization in R and Python.",
        "Coursework focused on AI law and ethics, applied machine learning, and empirical research design.",
      ],
    },
  ],
  skills: [
    {
      label: "Product & Strategy",
      items: [
        "Roadmap Strategy",
        "Technical Product Delivery",
        "Payments & FinTech",
        "Stakeholder Alignment",
        "Requirements & Process Architecture",
      ],
    },
    {
      label: "Data, AI & Analytics",
      items: [
        "SQL",
        "Python",
        "Tableau",
        "R",
        "LLM Prototyping & Code Analysis",
      ],
    },
    {
      label: "Engineering & Platforms",
      items: [
        "TypeScript",
        "Astro & React",
        "SolidJS",
        "Tailwind CSS",
        "Cloudflare Workers",
        "PostgreSQL & Drizzle",
      ],
    },
  ],
};
