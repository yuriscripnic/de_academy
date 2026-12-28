import { screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import * as api from "../api/client";
import { renderWithQuery } from "../test/utils";
import { Dashboard } from "./Dashboard";

test("renders level, streak, tracks, continue card, and concept counts", async () => {
  vi.spyOn(api, "apiGet").mockImplementation(async (path: string) => {
    if (path === "/api/dashboard") {
      return {
        profile: {
          total_xp: 250,
          level: 2,
          xp_into_level: 0,
          xp_for_next: 750,
          current_streak: 3,
          longest_streak: 5,
          solved_count: 2,
          mastered_count: 1,
        },
        tracks: [
          {
            slug: "python",
            title: "Python",
            description: "Data-heavy Python",
            order: 1,
            topics: [
              { slug: "basics", title: "Basics", description: "Basics", question_count: 2 },
            ],
            total_questions: 2,
            mastered: 1,
            solved_with_hints: 0,
            in_progress: 1,
          },
        ],
        continue_question: {
          slug: "sum-two",
          title: "Sum Two",
          track: "python",
          type: "coding",
          last_attempt_at: "2026-12-28T06:32:48Z",
        },
        recent_activity: [
          {
            id: 1,
            question_slug: "sum-two",
            question_title: "Sum Two",
            mode: "run",
            status: "failed",
            passed: 0,
            total: 2,
            created_at: "2026-12-28T06:32:48Z",
          },
        ],
        concept_reviews: { total: 2, got_it: 1, needs_review: 1 },
      };
    }
    throw new Error(`unexpected path ${path}`);
  });
  renderWithQuery(<Dashboard />);
  expect(await screen.findByText("Level 2")).toBeInTheDocument();
  expect(screen.getByText("3-day streak")).toBeInTheDocument();
  expect(screen.getByText("Python")).toBeInTheDocument();
  expect(screen.getAllByText("Sum Two").length).toBeGreaterThan(0);
  expect(screen.getByText(/1 got it/)).toBeInTheDocument();
  expect(screen.getByText(/1 needs review/)).toBeInTheDocument();
});
