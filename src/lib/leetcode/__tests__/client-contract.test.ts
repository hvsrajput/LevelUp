import { describe, it, expect, vi, beforeEach } from "vitest";
import { GraphQLLeetCodeClient } from "../client";
import fixtureData from "../__fixtures__/problemset-response.json";

describe("LeetCode Client Contract & Validation (Step 2)", () => {
  let client: GraphQLLeetCodeClient;

  beforeEach(() => {
    vi.restoreAllMocks();
    client = new GraphQLLeetCodeClient();
  });

  describe("1. Fixture Contract Test", () => {
    it("keeps a public submission ID separate from the LeetCode question number", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
        data: { recentAcSubmissionList: [{
          id: "3412049118",
          title: "Running Sum of 1d Array",
          titleSlug: "running-sum-of-1d-array",
          timestamp: "1796702400",
        }] },
      }));
      expect(await client.getRecentSubmissions("lee215")).toEqual([{
        id: "3412049118",
        title: "Running Sum of 1d Array",
        titleSlug: "running-sum-of-1d-array",
        timestamp: 1796702400,
        statusDisplay: "Accepted",
      }]);
    });

    it("rejects upstream sync errors so they cannot look like an empty submission list", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
        errors: [{ message: "Service unavailable" }],
      }));
      await expect(client.getRecentSubmissions("lee215")).rejects.toThrow("Service unavailable");
    });

    it("parses recorded JSON fixture correctly with query variables and headers", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return new Response(JSON.stringify(fixtureData), {
          status: 200,
          statusText: "OK",
          headers: { "Content-Type": "application/json" },
        });
      });

      const problems = await client.getProblemsByDifficulty("EASY", 50, 0);

      expect(capturedUrl).toBe("https://leetcode.com/graphql");
      expect(capturedInit?.method).toBe("POST");

      const headers = capturedInit?.headers as Record<string, string>;
      expect(headers["Content-Type"]).toBe("application/json");
      expect(headers.Referer).toBe("https://leetcode.com/problemset/");
      expect(headers.Origin).toBe("https://leetcode.com");
      expect(headers["User-Agent"]).toContain("Mozilla/5.0");

      const body = JSON.parse(String(capturedInit?.body));
      expect(body.variables).toEqual({
        categorySlug: "",
        limit: 50,
        skip: 0,
        filters: { difficulty: "EASY" },
      });
      // Query uses GraphQL variables only, not interpolated strings
      expect(body.query).toContain("problemsetQuestionList: questionList");
      expect(body.query).toContain("$filters: QuestionListFilterInput");

      // Verify mapped output
      expect(problems).toHaveLength(3);
      expect(problems[0]).toEqual({
        questionId: 1,
        title: "Two Sum",
        titleSlug: "two-sum",
        difficulty: "EASY",
        paidOnly: false,
        topicTags: ["Array", "Hash Table"],
      });
      expect(problems[1]).toEqual({
        questionId: 2,
        title: "Add Two Numbers",
        titleSlug: "add-two-numbers",
        difficulty: "MEDIUM",
        paidOnly: false,
        topicTags: ["Linked List", "Math"],
      });
      expect(problems[2]).toEqual({
        questionId: 4,
        title: "Median of Two Sorted Arrays",
        titleSlug: "median-of-two-sorted-arrays",
        difficulty: "HARD",
        paidOnly: false,
        topicTags: ["Array", "Binary Search"],
      });
    });
  });

  describe("2. Response Shape Validation", () => {
    it("throws descriptive error when problemsetQuestionList or questions is missing", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify({ data: {} }), { status: 200 })
      );

      await expect(client.getProblemsByDifficulty("HARD")).rejects.toThrow(
        "Invalid LeetCode response: problemsetQuestionList.questions missing or not an array"
      );
    });

    it("throws descriptive error when frontendQuestionId is non-numeric", async () => {
      const invalidFixture = {
        data: {
          problemsetQuestionList: {
            total: 1,
            questions: [
              {
                frontendQuestionId: "not-a-number",
                title: "Invalid Question",
                titleSlug: "invalid-question",
                difficulty: "Easy",
              },
            ],
          },
        },
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify(invalidFixture), { status: 200 })
      );

      await expect(client.getProblemsByDifficulty("EASY")).rejects.toThrow(
        'Invalid LeetCode problem item: question id "not-a-number" is not numeric'
      );
    });

    it("throws descriptive error when title is missing", async () => {
      const invalidFixture = {
        data: {
          problemsetQuestionList: {
            total: 1,
            questions: [
              {
                frontendQuestionId: "10",
                title: "",
                titleSlug: "valid-slug",
                difficulty: "Medium",
              },
            ],
          },
        },
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify(invalidFixture), { status: 200 })
      );

      await expect(client.getProblemsByDifficulty("MEDIUM")).rejects.toThrow(
        "Invalid LeetCode problem item #10: missing or invalid title"
      );
    });

    it("throws descriptive error when difficulty is not EASY, MEDIUM, or HARD", async () => {
      const invalidFixture = {
        data: {
          problemsetQuestionList: {
            total: 1,
            questions: [
              {
                frontendQuestionId: "15",
                title: "Valid Title",
                titleSlug: "valid-slug",
                difficulty: "UNKNOWN_TIER",
              },
            ],
          },
        },
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify(invalidFixture), { status: 200 })
      );

      await expect(client.getProblemsByDifficulty("HARD")).rejects.toThrow(
        'Invalid LeetCode problem item #15: difficulty "UNKNOWN_TIER" must be EASY, MEDIUM, or HARD'
      );
    });
  });

  describe("3. Error-Message Path", () => {
    it("reads body and throws status + body excerpt on HTTP 400", async () => {
      const body400 = JSON.stringify({
        errors: [{ message: 'Cannot query field "problemsetQuestionList" on type "Query"' }],
      });

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(body400, { status: 400, statusText: "Bad Request" })
      );

      await expect(client.getProblemsByDifficulty("EASY")).rejects.toThrow(
        /LeetCode GraphQL 400:.*Cannot query field/
      );
    });

    it("reads body and throws status + body excerpt on HTTP 500", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response("Internal Gateway Error occurred", {
          status: 500,
          statusText: "Internal Server Error",
        })
      );

      await expect(client.getProblemsByDifficulty("HARD")).rejects.toThrow(
        "LeetCode GraphQL 500: Internal Gateway Error occurred"
      );
    });

    it("includes first error message when 200 response contains GraphQL errors", async () => {
      const graphqlErrors = {
        errors: [
          { message: "Access denied to requested schema field" },
          { message: "Secondary warning" },
        ],
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(JSON.stringify(graphqlErrors), { status: 200 })
      );

      await expect(client.getProblemsByDifficulty("MEDIUM")).rejects.toThrow(
        "LeetCode GraphQL 200: Access denied to requested schema field"
      );
    });
  });
});
