import { expect, test } from "bun:test";
import { workspaceLinks } from "../src/components/dashboard/navigation";

test("workspace navigation keeps offline pages available and hides unavailable cloud actions", () => {
  const paths = workspaceLinks(false, false, false).map(page => page.path);
  expect(paths).toContain("/dashboard/projects/local");
  expect(paths).toContain("/dashboard/citation");
  expect(paths).toContain("/settings");
  expect(paths).not.toContain("/dashboard/projects/cloud");
  expect(paths).not.toContain("/dashboard/submissions");
  expect(paths).not.toContain("/dashboard/notifications");
});

test("the advisor has one mentoring link and notifications follow inbox support", () => {
  const advisor = workspaceLinks(true, true, true);
  expect(advisor[0].label).toBe("mentoring.title");
  expect(advisor.filter(page => page.path === "/dashboard/submissions")).toHaveLength(1);
  expect(advisor.some(page => page.path === "/dashboard/notifications")).toBeTrue();
  const student = workspaceLinks(true, false, false);
  expect(student.some(page => page.label === "workspace.submissions")).toBeTrue();
  expect(student.some(page => page.path === "/dashboard/notifications")).toBeFalse();
});
