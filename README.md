# LevelUp

> Track your DSA practice, follow a roadmap, and solve problems with a study group.

---

## Overview

**LevelUp** is a practice tracker for data structures and algorithms (DSA).

- **Problems**. Search and filter your tracker, save code and test cases, and record personal notes and complexity.
- **Hints and recommendations**. Get suggested topics, approaches, and progressive hints based on curated DSA patterns. Use the daily question and next-problem suggestions to choose what to practice.
- **Roadmaps**. Generate a 4-, 8-, or 12-week plan or build your own. New imports appear in **My Problems** as **Unsolved**. When an import matches an existing problem, LevelUp keeps its recorded status, notes, and submissions.
- **Study groups**. Invite members with a join code. In **Shared Problems → Add Problems**, check problems from **My Problems** and submit them together. Selections carry across searches and pages. You can also add one LeetCode link at a time. The **Solved By** column shows members who solved each problem. Each member manages their own progress, and personal notes and submissions stay private.
- **LeetCode**. Import by problem number, paste a supported export, or link your username to sync accepted submissions from the previous 24 hours.

---

## Architecture Diagram

```mermaid
flowchart TD
  subgraph Client["Frontend Layer (Next.js 16 App Router)"]
    UI_Problems["Problem Dashboard & Details (/problems)"]
    UI_Groups["Private Study Circles (/groups)"]
    UI_Roadmap["Interactive Roadmap & Syllabus (/roadmap)"]
    UI_Catalog["Curated Problem Catalog (/catalog)"]
    Widgets["Daily Question & Next Recommender Cards"]
  end

  subgraph AuthSecurity["Auth & Route Guarding"]
    NextAuth["Auth.js v5 (GitHub & Google OAuth)"]
    RBAC["Server-Side RBAC (Group & Problem Ownership)"]
    ZodValidation["Zod Validation Boundary"]
  end

  subgraph APIRoutes["API Route Handlers"]
    API_Problems["/api/problems & /api/problems/[id]"]
    API_Suggest["/api/problems/suggest (RAG)"]
    API_Groups["/api/groups & shared-problem routes"]
    API_Roadmap["/api/roadmap & items"]
    API_Daily["/api/daily-question & /api/recommendations/next"]
    API_Catalog["/api/catalog"]
  end

  subgraph CoreEngines["Core Subsystems"]
    RAG_Engine["RAG Grounding & Cosine Retrieval Engine"]
    Roadmap_Engine["Curriculum Builder (Pedagogy Rules)"]
    Spaced_Repetition["Spaced Repetition & Streak Calculator"]
    LeetCode_Engine["LeetCode Imports & 24-Hour Sync"]
  end

  subgraph DatabaseLayer["Data Persistence (PostgreSQL / Neon)"]
    PrismaORM["Prisma Client ORM"]
    DB_Problems[("Problems & Test Cases")]
    DB_Groups[("Groups, Members & Shared Problems")]
    DB_Roadmaps[("Roadmaps & Syllabus Items")]
    DB_Patterns[("Curated DSA Patterns")]
    DB_Catalog[("Seeded Problem Catalog")]
  end

  subgraph ExternalServices["External APIs"]
    LeetCode_API["LeetCode GraphQL Service"]
  end

  Client --> AuthSecurity
  AuthSecurity --> ZodValidation
  ZodValidation --> APIRoutes
  APIRoutes --> CoreEngines
  CoreEngines --> PrismaORM
  APIRoutes --> PrismaORM
  LeetCode_Engine -.-> LeetCode_API
  PrismaORM --> DatabaseLayer
```

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, Turbopack, React 19)
- **Language**: TypeScript 5
- **Styling & UI**: Tailwind CSS v4, Base UI, Lucide Icons
- **Database & ORM**: PostgreSQL (Neon) with Prisma ORM & pgvector extension
- **Authentication**: Auth.js (NextAuth v5 beta)
- **Validation**: Zod schema validation across all route boundaries
- **Testing**: Vitest with unit & integration test suites
- **CI/CD**: GitHub Actions pipeline for automated lint, typecheck, tests, and build verification

---

## Implemented Phases

- [x] **Phase 1: Domain Models & Problem CRUD**
  - Upfront Prisma schema with `cuid()` IDs, human-friendly `shortCode` slugs, and LeetCode compatibility columns.
  - Auth.js authentication and full CRUD API routes with Zod validation.
- [x] **Phase 2: Topics, Submissions & Search**
  - Multi-language solution submission viewer with copy-to-clipboard.
  - "Examples & edge cases" tracker.
  - Advanced search, difficulty filters, topic filtering, and timeframe sorting.
- [x] **Phase 3: RAG Knowledge Base & Pattern Suggestions**
  - Curated DSA pattern knowledge base (15 canonical patterns with signals, approaches, and graded hints).
  - High-performance cosine similarity retrieval and deterministic grounded synthesis.
  - Interactive suggestion review panel in the problem editor.
- [x] **Phase 4: Private Groups with Join Codes**
  - Collision-resistant 8-character invite codes (`generateJoinCode()`).
  - Server-side RBAC protecting group data.
  - Leaderboard, practice streaks, and member activity feed.
  - Bulk problem sharing with duplicate detection and per-member solve status.
- [x] **Phase 5: Problem Catalog, Roadmap Generator & Spaced Repetition**
  - Seeded catalog with topic and difficulty filters.
  - Customizable 4, 8, or 12-week roadmap generator with concept progress tracking.
  - Next-question recommendations and daily practice.
- [x] **Phase 6: Tests, CI & Deployment**
  - Automated GitHub Actions CI workflow running lint, typecheck, tests, and production build.
  - Vercel builds regenerate the Prisma client before compiling the app.
- [x] **Phase 7: LeetCode Integration**
  - Isolated client architecture with `ILeetCodeClient` interface and deterministic `MockLeetCodeClient` for offline/test environments.
  - Single and batch import by LeetCode question number.
  - 24-hour sync records accepted submissions as solved and reuses matching tracker entries.

---

## LeetCode Integration

LevelUp uses public LeetCode GraphQL queries for problem metadata and accepted submissions. It stores your solutions and examples for review. Run code and submit it for judging on LeetCode. Set `MOCK_LEETCODE=true` to use fixture data for local LeetCode development.

---

## Getting Started

### 1. Prerequisites
- Node.js 20+
- PostgreSQL with the pgvector extension

### 2. Environment Variables
Copy `.env.example` to `.env` and fill in the database, authentication, and OAuth settings.

```env
# Database (PostgreSQL with pgvector)
DATABASE_URL="postgresql://user:password@localhost:5432/levelup?schema=public"

# Auth.js / NextAuth
AUTH_SECRET="generate-with-openssl-rand-hex-32"
AUTH_URL="http://localhost:3000"
GITHUB_CLIENT_ID=""
GITHUB_CLIENT_SECRET=""
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""

# Optional keys for roadmap generation
GEMINI_API_KEY=""
OPENAI_API_KEY=""

# Optional: Disable automatic LeetCode catalog top-ups
DISABLE_LEETCODE_TOPUP="false"
```

### 3. Installation & Database Setup
```bash
# Install dependencies (runs prisma generate automatically)
npm install

# Run database migrations
npx prisma migrate dev

# Seed the curated DSA patterns knowledge base
npm run seed:patterns

# Seed the curated problem catalog
npm run seed:catalog
```

### 4. Development & Testing
```bash
# Start local development server
npm run dev

# Run unit and route tests
npm test

# Run ESLint & TypeScript verification
npm run lint
npm run typecheck
npm run build
```

---

## Deployment (Vercel)

1. Connect the GitHub repository to Vercel.
2. In Vercel, configure `DATABASE_URL`, `AUTH_SECRET` (generate it with `openssl rand -hex 32`), and `AUTH_URL` for your production domain. Set the client ID and secret for each sign-in provider you enable.
3. Apply pending schema migrations before deploying code that depends on them. For databases managed by Prisma Migrate, run `npx prisma migrate deploy` against the production database. Baseline any existing database without migration history before using that command.
4. Vercel runs `prisma generate && next build`. After deploying, check sign-in, My Problems, and Shared Problems on the production site.
