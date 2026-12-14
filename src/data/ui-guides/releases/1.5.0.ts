export default {
  version: "1.5.0",
  guides: [
    {
      id: "experimental-editor-pagination",
      revision: 3,
      name: "guide.release150.pagination.name",
      summary: "guide.release150.pagination.summary",
      scope: "editor",
      steps: [
        {
          id: "pagination-settings",
          title: "guide.release150.pagination.settings.title",
          description: "guide.release150.pagination.settings.description",
          selectors: [
            '[data-tour="editor-content"] .tiptap > p',
            '[data-tour="editor-content"] .tiptap',
          ],
          editor: { chapter: "normal" },
        },
        {
          id: "pagination-opt-in",
          title: "guide.release150.pagination.opt_in.title",
          description: "guide.release150.pagination.opt_in.description",
          selectors: ['[data-tour="editor-pdf"]'],
        },
        {
          id: "pagination-feedback",
          title: "guide.release150.pagination.feedback.title",
          description: "guide.release150.pagination.feedback.description",
          selectors: ['[data-tour="editor-settings-trigger"]'],
        },
      ],
    },
  ],
} satisfies GuideRelease;
