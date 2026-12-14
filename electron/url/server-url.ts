import { ApplicationRuntime } from "../main/application-runtime";
import { ServerEndpoint } from "./server-endpoint";

export class ServerUrl extends ServerEndpoint {
  private static _instance?: ServerUrl;

  constructor(base?: string | URL) {
    super(base ?? ServerEndpoint.base(ApplicationRuntime.isDev, process.env.LOCAL_SERVER));
  }

  public static get instance(): ServerUrl {
    return (this._instance ??= new ServerUrl());
  }
}
