import { NativeModule, requireNativeModule } from "expo";

import type { HealthApi, QueuesApi, RulesApi, SchedulesApi, SessionsApi, SettingsApi } from "./api";

/** The whole native module: every group on one object, so existing `Blocker.xxx()` calls keep working. */
type BlockerModule = NativeModule<{}> &
  RulesApi &
  SchedulesApi &
  SessionsApi &
  QueuesApi &
  HealthApi &
  SettingsApi;

const Blocker = requireNativeModule<BlockerModule>("Blocker");

export default Blocker;

/** The same module seen through one group, for code that only needs that slice (and for tests to fake). */
export const rules: RulesApi = Blocker;
export const schedules: SchedulesApi = Blocker;
export const sessions: SessionsApi = Blocker;
export const queues: QueuesApi = Blocker;
export const health: HealthApi = Blocker;
export const settings: SettingsApi = Blocker;

export type { HealthApi, QueuesApi, RulesApi, SchedulesApi, SessionsApi, SettingsApi } from "./api";
