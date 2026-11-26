/**
 * Skill aliases: different spellings of the same skill map to one canonical
 * key, so "Postgres" on a resume satisfies "PostgreSQL" in a job posting.
 *
 * Keys and values are in normalizeSkill() form (lowercase, only a-z 0-9 + #).
 * Keep this list conservative: an over-eager alias silently inflates matches.
 * Bump ALIAS_VERSION whenever it changes.
 */
export const ALIAS_VERSION = 1;

export const SKILL_ALIASES: Record<string, string> = {
  // Languages
  js: "javascript",
  ecmascript: "javascript",
  es6: "javascript",
  ts: "typescript",
  golang: "go",
  csharp: "c#",
  cpp: "c++",
  cplusplus: "c++",
  py: "python",
  // Runtimes / frameworks
  node: "nodejs",
  reactjs: "react",
  vue: "vuejs",
  nextjs: "nextjs",
  expressjs: "express",
  dotnet: "net",
  aspnet: "aspnet",
  springboot: "springboot",
  tailwind: "tailwindcss",
  // Data
  postgres: "postgresql",
  psql: "postgresql",
  mongo: "mongodb",
  mssql: "sqlserver",
  microsoftsqlserver: "sqlserver",
  // Cloud / infra
  amazonwebservices: "aws",
  googlecloud: "gcp",
  googlecloudplatform: "gcp",
  microsoftazure: "azure",
  k8s: "kubernetes",
  cicd: "cicd",
  // Concepts
  ml: "machinelearning",
  restful: "restapi",
  restapis: "restapi",
  restfulapi: "restapi",
  restfulapis: "restapi",
  rest: "restapi",
};
