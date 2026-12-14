const categoryRoute = "/dashboard/categories";
const cloudRoute = "/dashboard/projects/cloud";
const submissionsRoute = "/dashboard/submissions";
const loginGate = '[data-tour="login-gate"]';
const categoryCheck = '[data-tour="category-check"]';

export default {
  version: "1.10.0",
  guides: [
    {
      id: "category-catalog",
      revision: 1,
      scope: "workspace",
      name: "guide.release1100.categories.name",
      summary: "guide.release1100.categories.summary",
      steps: [
        {
          id: "category-details",
          title: "guide.release1100.categories.details.title",
          description: "guide.release1100.categories.details.description",
          selectors: ['[data-tour="category-details"]', categoryCheck],
          fallbackDescription: "guide.release1100.categories.empty",
          route: categoryRoute,
        },
        {
          id: "category-documents",
          title: "guide.release1100.categories.documents.title",
          description: "guide.release1100.categories.documents.description",
          selectors: ['[data-tour="category-documents"]', categoryCheck],
          fallbackDescription: "guide.release1100.categories.empty",
          route: categoryRoute,
        },
        {
          id: "category-check",
          title: "guide.release1100.categories.update.title",
          description: "guide.release1100.categories.update.description",
          selectors: [categoryCheck],
          route: categoryRoute,
        },
      ],
    },
    {
      id: "cloud-documents",
      revision: 1,
      scope: "workspace",
      workspaceType: "cloud",
      name: "guide.release1100.cloud.name",
      summary: "guide.release1100.cloud.summary",
      steps: [
        {
          id: "cloud-version",
          title: "guide.release1100.cloud.version.title",
          description: "guide.release1100.cloud.version.description",
          selectors: ['[data-tour="cloud-version-card"]', loginGate],
          fallbackDescription: "guide.release1100.cloud.login",
          route: cloudRoute,
        },
        {
          id: "cloud-save",
          title: "guide.release1100.cloud.save.title",
          description: "guide.release1100.cloud.save.description",
          selectors: ['[data-tour="cloud-upload-form"]', loginGate],
          fallbackDescription: "guide.release1100.cloud.login",
          route: cloudRoute,
        },
        {
          id: "cloud-submit",
          title: "guide.release1100.cloud.submit.title",
          description: "guide.release1100.cloud.submit.description",
          selectors: [
            "[data-submission-setup-open], [data-advisor-directory-open]",
            '[data-tour="submission-page"]',
            loginGate,
          ],
          fallbackDescription: "guide.release1100.cloud.unavailable",
          route: submissionsRoute,
        },
      ],
    },
    {
      id: "cloud-inbox",
      revision: 1,
      scope: "workspace",
      workspaceType: "cloud",
      name: "inbox.guide_name",
      summary: "inbox.guide_summary",
      steps: [
        {
          id: "inbox-bell",
          title: "inbox.title",
          description: "inbox.guide_open",
          selectors: ['[data-tour="inbox-bell"]', "#workspace-content"],
          fallbackDescription: "inbox.unavailable",
          route: cloudRoute,
        },
        {
          id: "inbox-filter",
          title: "inbox.history",
          description: "inbox.guide_filter",
          selectors: ['[data-tour="inbox-filters"]', "#workspace-content"],
          fallbackDescription: "inbox.unavailable",
          route: "/dashboard/notifications",
        },
      ],
    },
    {
      id: "lecturer-data",
      revision: 1,
      scope: "workspace",
      name: "guide.release1100.lecturers.name",
      summary: "guide.release1100.lecturers.summary",
      steps: [
        {
          id: "lecturer-add",
          title: "guide.release1100.lecturers.add.title",
          description: "guide.release1100.lecturers.add.description",
          selectors: ['[data-tour="lecturer-add"]'],
          route: "/dashboard/lecturers",
        },
        {
          id: "lecturer-search",
          title: "guide.release1100.lecturers.search.title",
          description: "guide.release1100.lecturers.search.description",
          selectors: ['[data-lecturer-directory-manager] input[type="search"]'],
          route: "/dashboard/lecturers",
        },
      ],
    },
    {
      id: "sharing-snapshots",
      revision: 1,
      scope: "workspace",
      name: "guide.release1100.snapshots.name",
      summary: "guide.release1100.snapshots.summary",
      steps: [
        {
          id: "snapshot-refresh",
          title: "guide.release1100.snapshots.refresh.title",
          description: "guide.release1100.snapshots.refresh.description",
          selectors: ['[data-tour="snapshot-refresh"]'],
          route: "/dashboard/snapshots",
        },
        {
          id: "snapshot-open",
          title: "guide.release1100.snapshots.open.title",
          description: "guide.release1100.snapshots.open.description",
          selectors: ['[data-tour="snapshot-open"]', '[data-tour="snapshot-refresh"]'],
          fallbackDescription: "guide.release1100.snapshots.empty",
          route: "/dashboard/snapshots",
        },
      ],
    },
    {
      id: "workspace-preferences",
      revision: 1,
      scope: "workspace",
      name: "guide.release1100.preferences.name",
      summary: "guide.release1100.preferences.summary",
      steps: [
        {
          id: "theme",
          title: "guide.release1100.preferences.theme.title",
          description: "guide.release1100.preferences.theme.description",
          selectors: ["#settings-theme"],
          route: "/settings",
        },
        {
          id: "editor-options",
          title: "guide.release1100.preferences.editor.title",
          description: "guide.release1100.preferences.editor.description",
          selectors: ["#settings-editor"],
          route: "/settings",
        },
        {
          id: "zotero-setup",
          title: "guide.release1100.preferences.zotero.title",
          description: "guide.release1100.preferences.zotero.description",
          selectors: ["[data-zotero-guide-trigger]"],
          route: "/settings",
        },
      ],
    },
    {
      id: "document-category",
      revision: 1,
      scope: "editor",
      name: "guide.release1100.format.name",
      summary: "guide.release1100.format.summary",
      steps: [
        {
          id: "category-sections",
          title: "guide.release1100.format.sections.title",
          description: "guide.release1100.format.sections.description",
          selectors: ["[data-chapter-picker-trigger]"],
        },
        {
          id: "category-change",
          title: "guide.release1100.format.change.title",
          description: "guide.release1100.format.change.description",
          selectors: ['[data-tour="editor-category"]'],
          editor: { sidebar: "setting" },
        },
      ],
    },
  ],
} satisfies GuideRelease;
