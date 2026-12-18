// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Metrics, Period } from "./Filters";
import type { Dashboard } from "./api";
afterEach(cleanup);
const data: Dashboard = {
  total: 9,
  parsed: 8,
  rejected: 1,
  codes: [200, 404, 503],
  statuses: { 503: 1 },
  requests: 1,
  first: "2025-12-07T07:00",
  last: "2025-12-07T10:15",
  series: [],
  unit: "hour",
  issues: [],
  reasons: {},
};
const props = { data, filter: vi.fn(), filters: { id: 1, code: "5xx" } };
it("uses filtered totals and clears a selected group", () => {
  render(<Metrics {...props} />);
  const button = screen.getByTitle(/Ответы с кодами/);
  expect(button.getAttribute("aria-pressed")).toBe("true");
  expect(button.querySelector("b")?.textContent).toBe("1");
  expect(button.textContent).toContain("100%");
  fireEvent.click(button);
  expect(props.filter).toHaveBeenCalledWith("");
});
it("includes the last minute in a quick range and preserves the HTTP filter", () => {
  const change = vi.fn();
  render(<Period {...props} change={change} reset={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Быстрый период"), {
    target: { value: "60" },
  });
  expect(change).toHaveBeenCalledWith({
    id: 1,
    code: "5xx",
    start: "2025-12-07T09:16",
    end: data.last,
  });
});
it("blocks an inverted range", () => {
  render(<Period {...props} change={vi.fn()} reset={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("Начало UTC"), {
    target: { value: "2025-12-08T00:01" },
  });
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByText("Применить").hasAttribute("disabled")).toBe(true);
});
