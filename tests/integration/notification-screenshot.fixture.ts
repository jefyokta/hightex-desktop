import { mkdirSync } from "node:fs";
import { desktopUIFixture } from "./desktop-ui-fixture";

const artifacts = "/tmp/hightex-notification-preview/fixture-run";
mkdirSync(artifacts, { recursive: true });

const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from 'next-themes';
import { toast } from 'sonner';
import { Check, Info, OctagonX, TriangleAlert } from 'lucide-react';
import { Toaster } from '/src/components/ui/sonner.tsx';
import { Alert, AlertAction, AlertDescription, AlertTitle } from '/src/components/ui/alert.tsx';
import '/src/App.css';
import '/src/css/workspace.css';

const mode = new URLSearchParams(location.search).get('mode') === 'dark' ? 'dark' : 'light';

function NotificationFixture() {
  React.useEffect(() => {
    const options = { duration: 60000 };
    toast.info('Autosave recovery', {
      ...options,
      description: 'Previous autosave preserved; document opened from file.',
      action: { label: 'Open recovery', onClick: () => {} },
    });
    toast.success('Document saved', {
      ...options,
      description: 'Your latest edits are available offline.',
    });
    toast.warning('Category format has an update', {
      ...options,
      description: 'Review the changes before switching this document.',
    });
    toast.error('Could not sync this document', {
      ...options,
      description: 'Your local copy is safe. Check your connection and retry.',
      action: { label: 'Retry', onClick: () => {} },
    });
    toast.loading('Importing document', {
      ...options,
      description: 'Checking structure and references…',
    });
  }, []);

  return (
    <ThemeProvider attribute="class" forcedTheme={mode}>
      <div className="workspace-shell min-h-screen" style={{ background: 'var(--workspace-backdrop)', color: 'var(--foreground)' }}>
        <div className="flex min-h-screen">
          <aside className="w-56 shrink-0 border-r p-5" style={{ background: 'var(--workspace-rail)', borderColor: 'var(--border)' }}>
            <div className="mb-9 flex items-center gap-2 font-semibold">
              <span className="grid size-8 place-items-center rounded-lg" style={{ background: 'var(--workspace-brand)', color: 'var(--workspace-brand-ink)' }}>H</span>
              HighTex
            </div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">Workspace</p>
            <div className="rounded-lg px-3 py-2 text-sm font-medium" style={{ background: 'var(--workspace-brand)', color: 'var(--workspace-brand-ink)' }}>Documents</div>
            <p className="mt-7 mb-2 text-xs font-semibold text-muted-foreground">Writing tools</p>
            <div className="px-3 py-2 text-sm text-muted-foreground">References</div>
            <div className="px-3 py-2 text-sm text-muted-foreground">Presentation</div>
          </aside>
          <div className="min-w-0 flex-1">
            <header className="flex h-14 items-center border-b px-7 text-sm text-muted-foreground" style={{ borderColor: 'var(--border)', background: 'var(--workspace-rail)' }}>
              <span className="mr-2 size-2 rounded-full" style={{ background: 'var(--workspace-success)' }} />
              JepiLokal · Cloud workspace
            </header>
            <main className="workspace mx-auto max-w-6xl space-y-5 p-7">
              <section>
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Workspace / notification system</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight">Feedback that fits the work</h1>
                <p className="mt-1 text-sm text-muted-foreground">Toasts and alerts, in the document workspace.</p>
              </section>
              <section className="flex items-center justify-between rounded-xl border p-4" style={{ background: 'var(--workspace-soft)', borderColor: 'var(--border)' }}>
                <div>
                  <strong className="text-sm">Thesis draft</strong>
                  <p className="text-xs text-muted-foreground">Rancang Bangun · Updated just now</p>
                </div>
                <button className="rounded-lg px-3 py-2 text-sm font-semibold" style={{ background: 'var(--workspace-brand)', color: 'var(--workspace-brand-ink)' }}>Continue</button>
              </section>
              <div className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
                <section className="space-y-3 rounded-xl border p-4" style={{ background: 'var(--popover)', borderColor: 'var(--border)' }}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold">Inline alerts</h2>
                    <span className="text-xs text-muted-foreground">Persistent, contextual feedback</span>
                  </div>
                  <Alert variant="info">
                    <Info className="size-4" aria-hidden="true" />
                    <AlertTitle>Workspace profile is incomplete</AlertTitle>
                    <AlertDescription>Add your author name and student number before exporting.</AlertDescription>
                    <AlertAction><button className="text-xs font-semibold text-[var(--workspace-info)]">Open profile</button></AlertAction>
                  </Alert>
                  <Alert data-ui-tone="success">
                    <Check className="size-4" aria-hidden="true" />
                    <AlertTitle>Document saved locally</AlertTitle>
                    <AlertDescription>Your latest edits are available offline.</AlertDescription>
                  </Alert>
                  <Alert variant="warning">
                    <TriangleAlert className="size-4" aria-hidden="true" />
                    <AlertTitle>Category format has an update</AlertTitle>
                    <AlertDescription>Review the changes before switching this document.</AlertDescription>
                  </Alert>
                  <Alert variant="destructive">
                    <OctagonX className="size-4" aria-hidden="true" />
                    <AlertTitle>Could not sync this document</AlertTitle>
                    <AlertDescription>Your local copy is safe. Check your connection and retry.</AlertDescription>
                  </Alert>
                </section>
                <section className="rounded-xl border p-4" style={{ background: 'var(--popover)', borderColor: 'var(--border)' }}>
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-semibold">Toast variants</h2>
                    <span className="text-xs text-muted-foreground">Transient feedback</span>
                  </div>
                  <div className="grid gap-2 text-sm">
                    {['Success', 'Information', 'Warning', 'Error + recovery', 'In progress'].map((type, index) => (
                      <div key={type} className="flex items-center gap-2 rounded-lg px-3 py-2" style={{ background: 'var(--workspace-soft)' }}>
                        <span className="size-2 rounded-full" style={{ background: ['var(--workspace-success)', 'var(--workspace-info)', 'var(--workspace-warning)', 'var(--workspace-danger)', 'var(--muted-foreground)'][index] }} />
                        {type}
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </main>
          </div>
        </div>
        <Toaster position="bottom-right" theme={mode} expand visibleToasts={5} />
      </div>
    </ThemeProvider>
  );
}

createRoot(document.getElementById('root')).render(<NotificationFixture />);
`;

const fixture = await desktopUIFixture({
  artifacts,
  entry,
  entryName: "notification-screenshot",
  serve: (url) => url === "/" || url.startsWith("/?"),
});

try {
  const { page, origin } = fixture;
  await page.setViewport({ width: 1200, height: 825, deviceScaleFactor: 1 });
  for (const mode of ["light", "dark"]) {
    await page.goto(`${origin}/?mode=${mode}`);
    await page.waitForFunction(
      () => document.querySelectorAll("[data-sonner-toast]").length === 5,
    );
    await new Promise((resolve) => setTimeout(resolve, 600));
    await page.screenshot({
      path: `/tmp/hightex-notification-preview/${mode}-mode.png`,
    });
    console.log(`Captured ${mode} mode notification fixture`);
  }
} finally {
  await fixture.close();
}
