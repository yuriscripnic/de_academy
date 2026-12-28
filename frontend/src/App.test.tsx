import { screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

import * as api from "./api/client";
import { renderWithQuery } from "./test/utils";
import App from "./App";

afterEach(() => {
  vi.restoreAllMocks();
});

test("renders the app shell and the 404 route", async () => {
  renderWithQuery(<App />, "/missing");
  expect(screen.getByText("DE Academy")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Tracks" })).toHaveAttribute(
    "href",
    "/tracks",
  );
  expect(screen.getByText(/not found/i)).toBeInTheDocument();
});

test("routes render their pages", async () => {
  vi.spyOn(api, "apiGet").mockImplementation(async (path: string) => {
    if (path === "/api/dashboard") {
      return {
        profile: {
          total_xp: 0, level: 1, xp_into_level: 0, xp_for_next: 250,
          current_streak: 0, longest_streak: 0, solved_count: 0, mastered_count: 0,
        },
        tracks: [],
        continue_question: null,
        recent_activity: [],
        concept_reviews: { total: 0, got_it: 0, needs_review: 0 },
      };
    }
    throw new Error(`unexpected path ${path}`);
  });
  renderWithQuery(<App />, "/");
  expect(await screen.findByText("Dashboard")).toBeInTheDocument();
});


test("routes to the LeetCode Bank page", async () => {
  vi.spyOn(api, "apiGet").mockImplementation(async (path: string) => {
    if (path === "/api/leetcode/questions") {
      return { total: 0, items: [], attribution: "attribution" };
    }
    throw new Error(`unexpected path ${path}`);
  });
  renderWithQuery(<App />, "/leetcode");
  expect(
    await screen.findByText(/No LeetCode questions fetched yet/),
  ).toBeInTheDocument();
});
