import type { TranslationHint } from "@/translators/TranslationError";
import { t } from "@/utils";

export type StatusName = 'dictionary' | 'translation' | 'look'
export type Status = 'failed' | 'retrying'
export type StatusHint = TranslationHint | 'restartHint'

const STATUS_EVENT = 'romajin:status';

/** Keeps track of what doesn't work, for the settings. Everything else has no status. */
export class StatusService {
  private readonly statuses = new Map<StatusName, Status>();
  private readonly hints = new Map<StatusName, StatusHint>();
  private readonly notified = new Set<StatusName>();

  public get(name: StatusName) {
    return this.statuses.get(name);
  }

  /** What the user can do about it. */
  public getHint(name: StatusName): StatusHint {
    return this.hints.get(name) ?? 'connectionHint';
  }

  /** Only visible after a failure: there is nothing to say about the first attempt. */
  public start(name: StatusName) {
    if (this.statuses.has(name)) this.set(name, 'retrying');
  }

  public clear(name: StatusName) {
    this.set(name, undefined);
  }

  /** Says so once per start of Spotify, because every song would fail again without a connection. */
  public fail(name: StatusName, hint: StatusHint = 'connectionHint') {
    this.hints.set(name, hint);
    this.set(name, 'failed');
    if (this.notified.has(name)) return;
    this.notified.add(name);
    // Not among the things that are waited for at the start.
    Spicetify.showNotification?.(`${t(`${name}Failed`)}. ${t(hint)}`, true, 5000);
  }

  /** @returns A function that stops listening. */
  public subscribe(listener: () => void) {
    window.addEventListener(STATUS_EVENT, listener);
    return () => window.removeEventListener(STATUS_EVENT, listener);
  }

  private set(name: StatusName, status: Status | undefined) {
    if (this.statuses.get(name) === status) return;
    if (status) this.statuses.set(name, status);
    else this.statuses.delete(name);
    window.dispatchEvent(new Event(STATUS_EVENT));
  }
}

export const statusService = new StatusService()
