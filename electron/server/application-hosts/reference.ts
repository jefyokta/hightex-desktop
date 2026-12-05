import { Application } from "../../main/application";
import { parseExternalReferenceLink } from "../../../shared/external-reference";
import { LoggerService } from "../../service/logger-service";
import { Router } from "./contract";

export class ReferenceRouter extends Router {
  async handle(url: URL): Promise<Response> {
    if (url.pathname === "/connect" && !url.search && !url.hash) {
      await Application.instance.openReferenceConnector();
      return new Response("HighTex connector ready.");
    }
    let reference;
    try {
      reference = parseExternalReferenceLink(url);
    } catch (error) {
      return new Response(
        error instanceof Error ? error.message : "Invalid external reference",
        { status: 400 },
      );
    }
    try {
      await Application.instance.openExternalReference(reference);
      return new Response("Review the reference in HighTex before saving it.", {
        status: 202,
      });
    } catch (error) {
      LoggerService.write(error, "reference:open");
      return new Response(
        error instanceof Error
          ? error.message
          : "Could not open the external reference",
        { status: 500 },
      );
    }
  }
}
