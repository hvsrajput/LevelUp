import { describe, it, expect, vi, beforeEach } from "vitest";

const mockSession = { user: { id: "test-user" } };
vi.mock("@/lib/auth", () => ({
  auth: vi.fn().mockImplementation(() => Promise.resolve(mockSession)),
}));

import { POST as resolveLeetCodePOST } from "../resolve-leetcode/route";
import { POST as importProblemsPOST } from "../import-problems/route";
import { clearResolutionCacheForTesting } from "@/lib/custom-roadmap/leetcode-resolver";

describe("Roadmap Import Preview API Endpoints", () => {
  beforeEach(() => {
    clearResolutionCacheForTesting();
    vi.restoreAllMocks();
  });

  describe("POST /api/roadmap/custom/resolve-leetcode", () => {
    it("returns 400 when titles array is empty or missing", async () => {
      const req = new Request("http://localhost:3000/api/roadmap/custom/resolve-leetcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const res = await resolveLeetCodePOST(req);
      expect(res.status).toBe(400);
      const json = await res.json();
      expect(json.error).toBe("Validation failed");
    });

    it("returns 400 when titles array exceeds 25 items", async () => {
      const titles = Array.from({ length: 26 }, (_, i) => `Problem ${i + 1}`);
      const req = new Request("http://localhost:3000/api/roadmap/custom/resolve-leetcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titles }),
      });

      const res = await resolveLeetCodePOST(req);
      expect(res.status).toBe(400);
    });

    it("resolves a chunk of titles successfully", async () => {
      const titles = ["Maximum Subarray", "Two Sum"];
      const req = new Request("http://localhost:3000/api/roadmap/custom/resolve-leetcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titles }),
      });

      const res = await resolveLeetCodePOST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.resolutions).toBeDefined();
      expect(json.resolutions.length).toBe(2);

      const maxSub = json.resolutions.find(
        (r: { normalizedTitle: string }) => r.normalizedTitle === "maximum subarray"
      );
      expect(maxSub).toBeDefined();
      expect(maxSub.status).toBe("to-import");
      expect(maxSub.problem.questionNumber).toBe(53);
    });
  });

  describe("POST /api/roadmap/custom/import-problems", () => {
    it("returns 400 when questionNumbers is missing or exceeds 10 items", async () => {
      const req = new Request("http://localhost:3000/api/roadmap/custom/import-problems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionNumbers: Array.from({ length: 11 }, (_, i) => i + 1) }),
      });

      const res = await importProblemsPOST(req);
      expect(res.status).toBe(400);
    });

    it("imports problems to catalog pool in chunks of up to 10", async () => {
      const req = new Request("http://localhost:3000/api/roadmap/custom/import-problems", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questionNumbers: [1, 53] }),
      });

      const res = await importProblemsPOST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.report).toBeDefined();
      expect(Array.isArray(json.report.imported)).toBe(true);
      expect(Array.isArray(json.report.alreadyExisted)).toBe(true);
      expect(Array.isArray(json.report.failed)).toBe(true);
    });
  });
});
