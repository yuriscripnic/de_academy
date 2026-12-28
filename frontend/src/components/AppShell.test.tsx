import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test } from "vitest";

import { installMatchMedia } from "../test/media";
import { AppShell } from "./AppShell";

afterEach(() => {
  cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

function renderShell() {
  return render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<p>Dashboard content</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

test("desktop navigation lists DE sections and no Playground", () => {
  renderShell();
  expect(screen.getByText("DE Academy")).toBeInTheDocument();
  expect(screen.getByText("Dashboard content")).toBeInTheDocument();
  const nav = screen.getByRole("navigation", { name: "Primary" });
  for (const label of ["Dashboard", "Tracks", "Quiz", "Interview", "Bank"]) {
    expect(screen.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      expect.any(String),
    );
  }
  expect(nav).not.toHaveTextContent("Playground");
  expect(nav).not.toHaveTextContent("Patterns");
});

test("phone layout moves primary navigation to a bottom bar", () => {
  installMatchMedia((query) => query.includes("max-width: 767px"));
  renderShell();
  expect(screen.getByText("DE Academy")).toBeInTheDocument();
  const nav = screen.getByRole("navigation", { name: "Primary" });
  expect(nav.className).toContain("fixed");
  for (const label of ["Dashboard", "Tracks", "Quiz", "Interview", "Bank"]) {
    expect(screen.getByRole("link", { name: label })).toHaveAttribute(
      "href",
      expect.any(String),
    );
  }
});
