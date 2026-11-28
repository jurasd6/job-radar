import type { Source, SourceName } from "../types";
import { justJoinIt } from "./justjoinit";
import { noFluffJobs } from "./nofluffjobs";
import { remoteOk } from "./remoteok";
import { weWorkRemotely } from "./weworkremotely";

export const ALL_SOURCES: Record<SourceName, Source> = {
  remoteok: remoteOk,
  weworkremotely: weWorkRemotely,
  justjoinit: justJoinIt,
  nofluffjobs: noFluffJobs,
};
