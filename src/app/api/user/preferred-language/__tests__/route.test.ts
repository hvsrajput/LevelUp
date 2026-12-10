import { beforeEach, describe, expect, it, vi } from "vitest";

const { auth, findUnique, update } = vi.hoisted(() => ({
  auth: vi.fn(),
  findUnique: vi.fn(),
  update: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth }));
vi.mock("@/lib/prisma", () => ({ prisma: { user: { findUnique, update } } }));

import { GET, PATCH } from "../route";

function request(body: unknown) {
  return new Request("http://localhost/api/user/preferred-language", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  auth.mockResolvedValue({ user: { id: "user-1" } });
});

describe("Preferred language", () => {
  it("requires authentication to read or update the preference", async () => {
    auth.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
    expect((await PATCH(request({ userId: "user-1", language: "go" }))).status).toBe(401);
    expect(findUnique).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("keeps the first-use default unset and returns the account's saved language", async () => {
    findUnique.mockResolvedValueOnce({ preferredLanguage: null });
    findUnique.mockResolvedValueOnce({ preferredLanguage: "csharp" });
    expect(await (await GET()).json()).toEqual({ language: null });
    expect(await (await GET()).json()).toEqual({ language: "csharp" });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { preferredLanguage: true },
    });
  });

  it("records a supported language on the signed-in account", async () => {
    const response = await PATCH(request({ userId: "user-1", language: "csharp" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ language: "csharp" });
    expect(update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { preferredLanguage: "csharp" },
      select: { id: true },
    });
  });

  it("rejects unsupported languages and saves queued by a different account", async () => {
    expect((await PATCH(request({ userId: "user-1", language: "invalid" }))).status).toBe(400);
    expect((await PATCH(request({ userId: "user-2", language: "go" }))).status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });
});
