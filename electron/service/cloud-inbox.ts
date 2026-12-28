import type { IpcMainInvokeEvent, WebContents } from "electron";
import { createHash } from "node:crypto";
import { InboxContract } from "../clients/inbox-client";
import { InboxSocket } from "../clients/inbox-socket";
import { CloudInboxModel } from "../database/models/cloud-inbox";
import { accountRequest } from "../transports/account-transport";
import { ServerUrl } from "../url/server-url";
import { workspaceIdFromUrl } from "../workspaces/identity";
import { WorkspaceRuntime } from "../workspaces/runtime";
import { SessionService } from "./session-service";

interface InboxSession {
  id: string;
  accountId: string;
  token: string;
  server: string;
  abort: AbortController;
}

class CloudInbox {
  private owner?: WebContents;
  private session?: InboxSession;
  private cache?: CloudInboxModel;
  private socket?: InboxSocket;
  private timer?: ReturnType<typeof setTimeout>;
  private queue = Promise.resolve();
  private latest?: Promise<InboxPage | null>;
  private dirty = false;

  attach(owner: WebContents) {
    if (this.owner === owner) return;
    this.stop();
    this.owner = owner;
    owner.once("destroyed", () => {
      if (this.owner !== owner) return;
      this.owner = undefined;
      this.stop();
    });
  }

  assertOwner(event: IpcMainInvokeEvent) {
    if (event.sender !== this.owner || event.senderFrame !== event.sender.mainFrame)
      throw new Error("Notifications require the main window");
  }

  private current() {
    const profile = WorkspaceRuntime.profile;
    if (!profile || profile.type !== "cloud" || WorkspaceRuntime.switching || WorkspaceRuntime.migrating)
      return;
    const token = SessionService.getToken();
    const user = SessionService.getUser();
    const server = ServerUrl.instance.api.href;
    if (!token || !user || profile.accountId !== String(user.id)) return;
    const id = createHash("sha256").update(JSON.stringify([server, profile.id, profile.accountId])).digest("hex");
    return { id, token, server, accountId: profile.accountId };
  }

  reconcile() {
    const previous = this.session;
    if (!previous) return;
    const current = this.current();
    if (current?.id === previous.id && current.token === previous.token) return;
    this.stop();
    this.purge(previous);
    if (current?.id === previous.id && this.owner) {
      this.session = { ...current, abort: new AbortController() };
      this.changed(this.session);
    }
  }

  private purge(session: InboxSession) {
    try {
      this.cache?.where("id", session.id).delete();
    } catch {
      // A failing workspace database must not prevent sign-out.
      this.cache = undefined;
    }
  }

  stop() {
    this.session?.abort.abort();
    this.session = undefined;
    this.latest = undefined;
    this.dirty = false;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.socket?.close();
    this.socket = undefined;
  }

  private active() {
    this.reconcile();
    if (!this.session) {
      const current = this.current();
      if (!current) throw new Error("Cloud session unavailable");
      this.session = { ...current, abort: new AbortController() };
    }
    return this.session;
  }

  private database() {
    if (!this.cache) {
      const cache = new CloudInboxModel();
      cache.boot();
      this.cache = cache;
    }
    return this.cache;
  }

  private assertActive(session: InboxSession) {
    this.reconcile();
    if (session !== this.session) throw new Error("Cloud session changed");
  }

  private run<T>(work: (session: InboxSession) => Promise<T>) {
    const session = this.active();
    const result = this.queue.then(() => {
      this.assertActive(session);
      return work(session);
    });
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }

  private async request(session: InboxSession, path: string, method = "GET", payload?: object) {
    const result = await accountRequest(session.server, path, {
      method, signal: AbortSignal.any([session.abort.signal, AbortSignal.timeout(15000)]),
      headers: { Authorization: "Bearer " + session.token, "Content-Type": "application/json" },
      body: payload && JSON.stringify(payload),
    });
    this.assertActive(session);
    if (result.status === 401 || result.status === 403) {
      if (result.status === 401) SessionService.rejected(session.token);
      this.stop();
      this.purge(session);
      throw new Error("Cloud session unavailable");
    }
    if (!result.ok && result.status !== 404) throw new Error("Notification request failed");
    return result;
  }

  private changed(session: InboxSession) {
    if (session !== this.session || this.timer) return;
    if (this.latest) {
      this.dirty = true;
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (this.session !== session) return;
      const owner = this.owner;
      if (!owner || owner.isDestroyed()) return;
      const url = owner.getURL();
      if (url && workspaceIdFromUrl(url) === WorkspaceRuntime.profile?.id)
        owner.send("inbox:changed");
    }, 200);
  }

  private connect(session: InboxSession) {
    if (!this.owner || this.socket) return;
    this.socket = new InboxSocket(session.server, async () => {
      const result = await this.request(session, "notifications/socket-ticket", "POST");
      const ticket = (result.data as { ticket?: string })?.ticket;
      if (result.status === 404) return null;
      if (!ticket || !/^[a-f0-9]{64}$/.test(ticket)) throw new Error("Invalid inbox ticket");
      return ticket;
    }, () => this.changed(session), () => {
      if (session === this.session) this.socket = undefined;
    });
    void this.socket.connect();
  }

  page(input: InboxQuery) {
    const path = InboxContract.query(input);
    const snapshot = !input.cached && input.filter === "all" && !input.before;
    this.reconcile();
    if (snapshot && this.latest) return this.latest;
    const request = this.run(async (session) => {
      const db = this.database();
      if (input.cached) {
        this.socket?.close();
        this.socket = undefined;
        const record = db.find(session.id);
        return record ? InboxContract.page(JSON.parse(record.snapshot), session.accountId) : null;
      }
      const result = await this.request(session, path);
      if (result.status === 404) {
        this.socket?.close();
        this.socket = undefined;
        db.where("id", session.id).delete();
        return null;
      }
      const page = InboxContract.page(result.data, session.accountId);
      if (input.filter === "all" && !input.before) {
        const items = page.items.map(item => ({ ...item, title: item.title === null ? null : "" }));
        db.put({ id: session.id, snapshot: JSON.stringify({ ...page, items }) });
      }
      if (page.realtime) this.connect(session);
      else {
        this.socket?.close();
        this.socket = undefined;
      }
      return page;
    });
    if (!snapshot) return request;
    const pending = request.finally(() => {
      if (this.latest !== pending) return;
      this.latest = undefined;
      if (this.dirty && this.session) {
        this.dirty = false;
        this.changed(this.session);
      }
    });
    this.latest = pending;
    return pending;
  }

  read(id: string) {
    if (!InboxContract.id(id)) throw new Error("Invalid notification");
    return this.run(async (session) => {
      const result = await this.request(session, "notifications/" + id + "/read", "PATCH");
      this.changed(session);
      if (!result.ok) throw new Error("Notification unavailable");
      const { title, body } = result.data as { title: unknown; body: unknown };
      if (!(title === null && body === null) &&
        !(typeof title === "string" && typeof body === "string"))
        throw new Error("Invalid notification detail");
      return { title, body };
    });
  }

  readAll(through: string) {
    if (!InboxContract.cursor(through)) throw new Error("Invalid notification cursor");
    return this.run(async (session) => {
      const result = await this.request(session, "notifications/read-all", "PATCH", { through });
      if (!result.ok) throw new Error("Notification unavailable");
      this.changed(session);
    });
  }
}

export const cloudInbox = new CloudInbox();
